"""Learning paths: the CMS API (area `content`) and what students get.

CMS
GET/POST          paths/                         list; create {title, description?, completion?, completion_percent?}
GET/PATCH/DELETE  paths/<id>/                    one path with its steps; PATCH {steps: [...]} replaces the steps
POST              paths/<id>/assign/             {cohort} or {user}; assigning one learner needs Learners access
DELETE            paths/<id>/assign/<aid>/
Students
GET               paths/                          the paths assigned to me, with my progress
GET               paths/<slug>/                   one of them, step by step

A path is published with the editor's publish switch; it cannot be published while it is empty, has a step
whose item is a draft or deleted, or contains itself.
"""

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.roles import can
from cms.views import Staff
from cohorts.models import Cohort
from i18n.lang import DEFAULT
from i18n.models import Language

from . import refs
from .models import LearningPath, LearningPathTranslation, PathAssignment, PathStep
from .progress import MAX_DEPTH, Progress
from .taxonomy import plain

MAX_STEPS = 60


# ---------- CMS ----------


class StepIn(serializers.Serializer):
    item = serializers.CharField()  # "kind:uid"
    required = serializers.BooleanField(default=True)
    requires = serializers.IntegerField(required=False, allow_null=True, min_value=0, help_text="Index of the step it waits for")
    min_score = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=100)


class PathIn(serializers.Serializer):
    title = serializers.CharField(max_length=80, required=False)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)
    completion = serializers.ChoiceField(choices=[c for c, _ in LearningPath.COMPLETION], required=False)
    completion_percent = serializers.IntegerField(min_value=1, max_value=100, required=False)
    is_published = serializers.BooleanField(required=False)
    steps = StepIn(many=True, required=False)
    translations = serializers.ListField(child=serializers.DictField(), required=False, max_length=20)

    def validate_title(self, v):
        v = plain(v, "title")
        if not v:
            raise ValidationError("Give the path a title.")
        return v

    def validate_description(self, v):
        return plain(v, "description")

    def validate_steps(self, steps):
        if len(steps) > MAX_STEPS:
            raise ValidationError(f"A path can have up to {MAX_STEPS} steps.")
        seen = set()
        for i, s in enumerate(steps):
            ref = refs.parse(s["item"])
            if ref.key in seen:
                raise ValidationError(f"Step {i + 1} is already in the path.")
            seen.add(ref.key)
            if refs.resolve(ref) is None:
                raise ValidationError(f"Step {i + 1}: that item no longer exists.")
            if s.get("requires") is not None and s["requires"] >= i:
                raise ValidationError(f"Step {i + 1} can only wait for a step above it.")
            s["ref"] = ref
        return steps


def _contains(path_uid, start_uids, depth=0) -> bool:
    """True when following nested paths from start_uids comes back to path_uid."""
    if path_uid in start_uids:
        return True
    if depth >= MAX_DEPTH or not start_uids:
        return False
    nested = set(PathStep.objects.filter(path__uid__in=start_uids, kind="path").values_list("uid", flat=True))
    return _contains(path_uid, nested, depth + 1)


def _problems(path) -> list[str]:
    """Why a path can't be published yet (empty list = fine)."""
    steps = list(path.steps.all())
    if not steps:
        return ["Add at least one step."]
    rows = refs.load([(s.kind, s.uid) for s in steps])
    out = []
    for i, s in enumerate(steps, 1):
        row = rows.get((s.kind, s.uid))
        if row is None:
            out.append(f"Step {i}: the item was deleted. Remove the step.")
        elif not row.is_published:
            out.append(f"Step {i}: “{row.title}” is a draft. Publish it first.")
    if _contains(path.uid, {s.uid for s in steps if s.kind == "path"}):
        out.append("The path contains itself through a nested path.")
    return out


def _assignment_out(a) -> dict:
    if a.cohort_id:
        return {"id": a.id, "cohort": {"id": a.cohort_id, "name": a.cohort.name}, "user": None}
    return {"id": a.id, "cohort": None, "user": {"id": a.user_id, "name": a.user.name or "Learner"}}


def path_out(path, full=False) -> dict:
    data = {
        "id": path.id,
        "uid": str(path.uid),
        "slug": path.slug,
        "title": path.title,
        "description": path.description,
        "completion": path.completion,
        "completion_percent": path.completion_percent,
        "is_published": path.is_published,
        "updated": path.updated,
        "steps_count": getattr(path, "n_steps", None),
        "assigned_count": getattr(path, "n_assigned", None),
    }
    if full:
        steps = list(path.steps.all())
        rows = refs.load([(s.kind, s.uid) for s in steps])
        index = {s.id: i for i, s in enumerate(steps)}
        data["steps"] = [
            {
                "id": s.id,
                "item": refs.describe(s.kind, rows[(s.kind, s.uid)]) if (s.kind, s.uid) in rows else {"kind": s.kind, "uid": str(s.uid), "title": "Deleted item", "published": False},
                "required": s.required,
                "requires": index.get(s.requires_step_id),
                "min_score": s.min_score,
            }
            for s in steps
        ]
        data["steps_count"] = len(steps)
        data["assignments"] = [_assignment_out(a) for a in path.assignments.select_related("cohort", "user")]
        data["translations"] = [{"language": t.language.code, "title": t.title, "description": t.description} for t in path.translations.select_related("language")]
        data["problems"] = _problems(path)
    return data


def _save_steps(path, steps):
    path.steps.all().delete()
    made = []
    for i, s in enumerate(steps):
        made.append(PathStep.objects.create(path=path, kind=s["ref"].kind, uid=s["ref"].uid, order=i, required=s.get("required", True), min_score=s.get("min_score")))
    for s, row in zip(steps, made):
        if s.get("requires") is not None:
            row.requires_step = made[s["requires"]]
            row.save(update_fields=["requires_step"])


def _save_translations(path, items):
    langs = {lang.code: lang for lang in Language.objects.filter(is_active=True)}
    for t in items:
        code = t.get("language")
        if code == DEFAULT:
            continue
        if code not in langs:
            raise ValidationError({"translations": f"Unknown language “{code}”."})
        title = plain(str(t.get("title", ""))[:120], "title")
        desc = plain(str(t.get("description", ""))[:300], "description")
        if title or desc:
            LearningPathTranslation.objects.update_or_create(path=path, language=langs[code], defaults={"title": title, "description": desc})
        else:
            LearningPathTranslation.objects.filter(path=path, language=langs[code]).delete()


def _detail(pk):
    return get_object_or_404(LearningPath.objects.prefetch_related("steps"), pk=pk)


class PathList(Staff, APIView):
    def get(self, request):
        qs = LearningPath.objects.annotate(n_steps=Count("steps", distinct=True), n_assigned=Count("assignments", distinct=True)).order_by("-updated")
        return Response([path_out(p) for p in qs[:300]])

    def post(self, request):
        d = PathIn(data=request.data)
        d.is_valid(raise_exception=True)
        v = d.validated_data
        if "title" not in v:
            raise ValidationError({"title": "Give the path a title."})
        with transaction.atomic():
            path = LearningPath.objects.create(
                title=v["title"], description=v.get("description", ""), completion=v.get("completion", "all_required"),
                completion_percent=v.get("completion_percent", 100), is_published=False, created_by=request.user, updated_by=request.user,
            )
            if v.get("steps"):
                _save_steps(path, v["steps"])
        return Response(path_out(_detail(path.pk), full=True), status=201)


class PathDetail(Staff, APIView):
    def get(self, request, pk):
        return Response(path_out(_detail(pk), full=True))

    def patch(self, request, pk):
        path = _detail(pk)
        d = PathIn(data=request.data, partial=True)
        d.is_valid(raise_exception=True)
        v = d.validated_data
        with transaction.atomic():
            for f in ("title", "description", "completion", "completion_percent"):
                if f in v:
                    setattr(path, f, v[f])
            if "steps" in v:
                if any(s["ref"].kind == "path" and s["ref"].uid == path.uid for s in v["steps"]):
                    raise ValidationError({"steps": "A path can't be a step of itself."})
                _save_steps(path, v["steps"])
            if "translations" in v:
                _save_translations(path, v["translations"])
            path.updated_by = request.user
            path.save()
            path = _detail(pk)
            wants = v.get("is_published", path.is_published)
            if wants:
                problems = _problems(path)
                if problems:
                    raise ValidationError({"is_published": problems})
            if wants != path.is_published:
                path.is_published = wants
                path.save(update_fields=["is_published", "updated"])
        return Response(path_out(_detail(pk), full=True))

    def delete(self, request, pk):
        get_object_or_404(LearningPath, pk=pk).delete()  # signals.py drops it from other paths
        return Response(status=204)


class AssignIn(serializers.Serializer):
    cohort = serializers.IntegerField(required=False)
    user = serializers.IntegerField(required=False)

    def validate(self, d):
        if ("cohort" in d) == ("user" in d):
            raise ValidationError("Choose a cohort or one learner.")
        return d


class PathAssign(Staff, APIView):
    def post(self, request, pk):
        path = get_object_or_404(LearningPath, pk=pk)
        d = AssignIn(data=request.data)
        d.is_valid(raise_exception=True)
        v = d.validated_data
        if "cohort" in v:
            cohort = get_object_or_404(Cohort, pk=v["cohort"])
            a, _ = PathAssignment.objects.get_or_create(path=path, cohort=cohort, defaults={"assigned_by": request.user})
        else:
            if not can(request.user, "learners"):
                raise PermissionDenied("Assigning one learner needs access to Learners. Assign a cohort instead.")
            user = get_object_or_404(get_user_model(), pk=v["user"], role="")  # learners have no staff role
            a, _ = PathAssignment.objects.get_or_create(path=path, user=user, defaults={"assigned_by": request.user})
        return Response(_assignment_out(PathAssignment.objects.select_related("cohort", "user").get(pk=a.pk)), status=201)


class PathUnassign(Staff, APIView):
    def delete(self, request, pk, aid):
        get_object_or_404(PathAssignment, pk=aid, path_id=pk).delete()
        return Response(status=204)


# ---------- students ----------


def assigned_paths(user):
    """Published paths assigned to this student directly or through an active cohort they are in."""
    if not (user and user.is_authenticated):
        return LearningPath.objects.none()
    cohorts = user.cohort_memberships.filter(cohort__is_active=True).values_list("cohort_id", flat=True)
    ids = PathAssignment.objects.filter(Q(user=user) | Q(cohort_id__in=cohorts)).values_list("path_id", flat=True)
    return LearningPath.objects.live().filter(id__in=ids).prefetch_related("steps", "translations__language")


def _text(path, lang):
    t = next((t for t in path.translations.all() if t.language.code == lang), None) if lang != DEFAULT else None
    return (t.title if t and t.title else path.title), (t.description if t and t.description else path.description)


def student_path(path, prog, lang, full=False) -> dict:
    s = prog.state(path)
    title, description = _text(path, lang)
    nxt = s["next"]
    data = {
        "id": path.slug,
        "title": title,
        "description": description,
        "done": s["done"],
        "total": s["total"],
        "percent": s["percent"],
        "complete": s["complete"],
        "next": _step_out(prog, nxt) if nxt else None,
    }
    if full:
        data["steps"] = [_step_out(prog, x) for x in s["steps"]]
    return data


def _step_out(prog, x) -> dict:
    st = x["step"]
    row = prog.rows[(st.kind, st.uid)]
    return {
        "kind": st.kind,
        "id": row.slug,
        "type": getattr(row, "type", None),
        "title": row.title,
        "route": refs.app_route(st.kind, row),
        "required": st.required,
        "minScore": st.min_score,
        "state": "done" if x["done"] else "open" if x["open"] else "locked",
        "reason": x["reason"],
    }


def paths_for_app(user, lang) -> list[dict]:
    paths = list(assigned_paths(user))
    if not paths:
        return []
    prog = Progress(user).load(paths)
    return [student_path(p, prog, lang, full=True) for p in paths]


class MyPaths(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from i18n.lang import request_language

        return Response(paths_for_app(request.user, request_language(request)))


class MyPath(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        from i18n.lang import request_language

        path = get_object_or_404(assigned_paths(request.user), slug=slug)
        prog = Progress(request.user).load([path])
        return Response(student_path(path, prog, request_language(request), full=True))
