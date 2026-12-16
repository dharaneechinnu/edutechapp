"""CMS API for what content is about: subjects, topics (two levels), tags, and each item's metadata.

GET  taxonomy/                     every subject with its topics and subtopics, plus all tags (one call for the editors)
POST subjects/          PATCH/DELETE subjects/<id>/
POST topics/            PATCH/DELETE topics/<id>/        {subject, parent?, name}
GET  tags/?q=   POST tags/   PATCH/DELETE tags/<id>/     a rename onto an existing tag merges the two
GET/PUT meta/<kind>/<uid>/          one item's metadata (made on the first save)

Area `content`: viewers read, content admins and up write (CmsArea). Everything is plain text.
"""

import re

from django.db import transaction
from django.db.models import Count, Prefetch
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff
from i18n.lang import DEFAULT
from i18n.models import Language

from . import refs
from .models import ContentMeta, ContentMetaTranslation, Subject, Tag, Topic


def plain(value: str, field: str = "This") -> str:
    """Shown as text everywhere; keep markup characters out so nobody expects them to work."""
    if "<" in value or ">" in value:
        raise ValidationError({field: "Use plain text, without < or >."})
    return value.strip()


def tag_name(raw) -> str:
    """One spelling per tag: lower-case, single spaces."""
    if not isinstance(raw, str):
        raise ValidationError({"tags": "Tags are short words."})
    name = re.sub(r"\s+", " ", raw).strip().lower().lstrip("#")
    if not name or len(name) > 40:
        raise ValidationError({"tags": "Each tag needs 1 to 40 characters."})
    return plain(name, "tags")


def _unique_slug(model, name, **scope):
    base = slugify(name)[:50] or "item"
    slug, n = base, 2
    while model.objects.filter(slug=slug, **scope).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


# ---------- taxonomy ----------


def topic_out(t, children=None):
    out = {"id": t.id, "uid": str(t.uid), "name": t.name, "slug": t.slug, "order": t.order, "subject": t.subject_id, "parent": t.parent_id}
    if children is not None:
        out["children"] = [topic_out(c) for c in children]
    return out


def subject_out(s):
    tops = [t for t in s.topics.all() if t.parent_id is None]
    kids = {}
    for t in s.topics.all():
        if t.parent_id:
            kids.setdefault(t.parent_id, []).append(t)
    return {"id": s.id, "uid": str(s.uid), "name": s.name, "slug": s.slug, "order": s.order, "topics": [topic_out(t, kids.get(t.id, [])) for t in tops]}


class TaxonomyView(Staff, APIView):
    def get(self, request):
        subjects = Subject.objects.prefetch_related(Prefetch("topics", queryset=Topic.objects.order_by("order", "name")))
        tags = Tag.objects.annotate(n=Count("items")).order_by("name")
        return Response({"subjects": [subject_out(s) for s in subjects], "tags": [{"id": t.id, "name": t.name, "used": t.n} for t in tags]})


class SubjectIn(serializers.Serializer):
    name = serializers.CharField(max_length=60)
    order = serializers.IntegerField(min_value=0, max_value=10000, required=False)

    def validate_name(self, v):
        return plain(v, "name")


class SubjectList(Staff, APIView):
    def post(self, request):
        data = SubjectIn(data=request.data)
        data.is_valid(raise_exception=True)
        name = data.validated_data["name"]
        if Subject.objects.filter(name__iexact=name).exists():
            raise ValidationError({"name": "There is already a subject with that name."})
        last = Subject.objects.order_by("-order").values_list("order", flat=True).first() or 0
        s = Subject.objects.create(name=name, slug=_unique_slug(Subject, name), order=data.validated_data.get("order", last + 1), created_by=request.user, updated_by=request.user)
        return Response(subject_out(s), status=201)


class SubjectDetail(Staff, APIView):
    def patch(self, request, pk):
        s = get_object_or_404(Subject, pk=pk)
        data = SubjectIn(data={"name": s.name, **request.data})
        data.is_valid(raise_exception=True)
        name = data.validated_data["name"]
        if Subject.objects.filter(name__iexact=name).exclude(pk=s.pk).exists():
            raise ValidationError({"name": "There is already a subject with that name."})
        s.name, s.updated_by = name, request.user
        if "order" in data.validated_data:
            s.order = data.validated_data["order"]
        s.save()
        return Response(subject_out(s))

    def delete(self, request, pk):
        # Topics go with it; items that used it simply lose the subject (SET_NULL).
        get_object_or_404(Subject, pk=pk).delete()
        return Response(status=204)


class TopicIn(serializers.Serializer):
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all())
    parent = serializers.PrimaryKeyRelatedField(queryset=Topic.objects.all(), required=False, allow_null=True)
    name = serializers.CharField(max_length=80)
    order = serializers.IntegerField(min_value=0, max_value=10000, required=False)

    def validate_name(self, v):
        return plain(v, "name")

    def validate(self, data):
        parent = data.get("parent")
        if parent is not None:
            if parent.parent_id is not None:
                raise ValidationError({"parent": "Topics go two levels deep: a subtopic can't have its own subtopics."})
            if parent.subject_id != data["subject"].id:
                raise ValidationError({"parent": "The parent topic belongs to another subject."})
        return data


class TopicList(Staff, APIView):
    def post(self, request):
        data = TopicIn(data=request.data)
        data.is_valid(raise_exception=True)
        d = data.validated_data
        scope = {"subject": d["subject"], "parent": d.get("parent")}
        if Topic.objects.filter(name__iexact=d["name"], **scope).exists():
            raise ValidationError({"name": "That topic is already there."})
        last = Topic.objects.filter(**scope).order_by("-order").values_list("order", flat=True).first() or 0
        t = Topic.objects.create(name=d["name"], slug=_unique_slug(Topic, d["name"], **scope), order=d.get("order", last + 1), created_by=request.user, updated_by=request.user, **scope)
        return Response(topic_out(t), status=201)


class TopicDetail(Staff, APIView):
    def patch(self, request, pk):
        t = get_object_or_404(Topic, pk=pk)
        if "subject" in request.data and int(request.data["subject"] or 0) != t.subject_id:
            raise ValidationError({"subject": "A topic can't move to another subject. Make a new one there."})
        data = TopicIn(data={"subject": t.subject_id, "parent": t.parent_id, "name": t.name, **request.data})
        data.is_valid(raise_exception=True)
        d = data.validated_data
        if d.get("parent") and (d["parent"].id == t.id or t.children.exists()):
            raise ValidationError({"parent": "A topic with subtopics can't become a subtopic."})
        t.name, t.parent, t.updated_by = d["name"], d.get("parent"), request.user
        if "order" in d:
            t.order = d["order"]
        t.save()
        return Response(topic_out(t))

    def delete(self, request, pk):
        get_object_or_404(Topic, pk=pk).delete()
        return Response(status=204)


class TagList(Staff, APIView):
    def get(self, request):
        q = (request.query_params.get("q") or "").strip().lower()[:40]
        tags = Tag.objects.annotate(n=Count("items"))
        if q:
            tags = tags.filter(name__contains=q)
        return Response([{"id": t.id, "name": t.name, "used": t.n} for t in tags.order_by("name")[:100]])

    def post(self, request):
        tag, made = Tag.objects.get_or_create(name=tag_name(request.data.get("name")))
        return Response({"id": tag.id, "name": tag.name, "used": tag.items.count()}, status=201 if made else 200)


class TagDetail(Staff, APIView):
    def patch(self, request, pk):
        tag = get_object_or_404(Tag, pk=pk)
        name = tag_name(request.data.get("name"))
        other = Tag.objects.filter(name=name).exclude(pk=tag.pk).first()
        with transaction.atomic():
            if other:  # renaming onto an existing tag merges them
                for meta in tag.items.all():
                    meta.tags.add(other)
                tag.delete()
                tag = other
            else:
                tag.name = name
                tag.save()
        return Response({"id": tag.id, "name": tag.name, "used": tag.items.count()})

    def delete(self, request, pk):
        get_object_or_404(Tag, pk=pk).delete()
        return Response(status=204)


# ---------- one item's metadata ----------


def _objectives(value, field="objectives"):
    if value in (None, ""):
        return []
    if not isinstance(value, list) or len(value) > 8:
        raise ValidationError({field: "Up to 8 short lines."})
    out = []
    for line in value:
        if not isinstance(line, str) or len(line) > 120:
            raise ValidationError({field: "Each line is plain text, up to 120 characters."})
        if line.strip():
            out.append(plain(line, field))
    return out


class MetaIn(serializers.Serializer):
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all(), required=False, allow_null=True)
    topic = serializers.PrimaryKeyRelatedField(queryset=Topic.objects.all(), required=False, allow_null=True)
    subtopic = serializers.PrimaryKeyRelatedField(queryset=Topic.objects.all(), required=False, allow_null=True)
    tags = serializers.ListField(child=serializers.CharField(max_length=60), required=False, max_length=15)
    objectives = serializers.JSONField(required=False)
    difficulty = serializers.ChoiceField(choices=[""] + [d for d, _ in ContentMeta.DIFFICULTY], required=False, allow_blank=True)
    audience = serializers.ChoiceField(choices=[a for a, _ in ContentMeta.AUDIENCE], required=False)
    class_from = serializers.IntegerField(min_value=1, max_value=12, required=False, allow_null=True)
    class_to = serializers.IntegerField(min_value=1, max_value=12, required=False, allow_null=True)
    minutes = serializers.IntegerField(min_value=1, max_value=600, required=False, allow_null=True)
    reviewed = serializers.BooleanField(required=False)
    translations = serializers.ListField(child=serializers.DictField(), required=False, max_length=20)

    def validate_description(self, v):
        return plain(v, "description")

    def validate(self, d):
        subject, topic, sub = d.get("subject"), d.get("topic"), d.get("subtopic")
        if topic and (topic.parent_id is not None or (subject and topic.subject_id != subject.id)):
            raise ValidationError({"topic": "Pick a topic from the chosen subject."})
        if topic and not subject:
            d["subject"] = topic.subject
        if sub and (not topic or sub.parent_id != topic.id):
            raise ValidationError({"subtopic": "Pick a subtopic of the chosen topic."})
        if d.get("class_from") and d.get("class_to") and d["class_from"] > d["class_to"]:
            raise ValidationError({"class_to": "The last class can't be before the first."})
        d["objectives"] = _objectives(d.get("objectives"))
        d["tags"] = sorted({tag_name(t) for t in d.get("tags", [])})
        return d


def meta_out(meta: ContentMeta | None, kind: str, uid) -> dict:
    if meta is None:
        return {"kind": kind, "uid": str(uid), "description": "", "subject": None, "topic": None, "subtopic": None, "tags": [], "objectives": [],
                "difficulty": "", "audience": "any", "class_from": None, "class_to": None, "minutes": None, "origin": {}, "reviewed": True, "translations": [], "saved": False}
    return {
        "kind": kind, "uid": str(uid), "description": meta.description,
        "subject": meta.subject_id, "topic": meta.topic_id, "subtopic": meta.subtopic_id,
        "tags": sorted(t.name for t in meta.tags.all()), "objectives": meta.objectives or [],
        "difficulty": meta.difficulty, "audience": meta.audience, "class_from": meta.class_from, "class_to": meta.class_to,
        "minutes": meta.minutes, "origin": meta.origin or {}, "reviewed": meta.reviewed,
        "translations": [{"language": t.language.code, "description": t.description, "objectives": t.objectives or []} for t in meta.translations.all()],
        "saved": True,
    }


FIELDS = ("description", "subject", "topic", "subtopic", "objectives", "difficulty", "audience", "class_from", "class_to", "minutes")


def save_meta(ref: refs.ContentRef, d: dict, user, origin: str = "staff") -> ContentMeta:
    """Write the fields in `d`. `origin` marks who filled them (staff, or ai from an accepted suggestion)."""
    with transaction.atomic():
        meta, _ = ContentMeta.objects.select_for_update().get_or_create(kind=ref.kind, uid=ref.uid, defaults={"created_by": user})
        marks = dict(meta.origin or {})
        for f in FIELDS:
            if f in d:
                setattr(meta, f, d[f])
                if origin == "ai":
                    marks[f] = "ai"
                else:
                    marks.pop(f, None)
        if "tags" in d:
            meta.tags.set([Tag.objects.get_or_create(name=n)[0] for n in d["tags"]])
            if origin == "ai":
                marks["tags"] = "ai"
            else:
                marks.pop("tags", None)
        meta.origin = marks
        if "reviewed" in d:
            meta.reviewed = d["reviewed"]
        elif origin == "ai":
            meta.reviewed = False  # a person checks AI-filled fields before they count as reviewed
        elif not marks:
            meta.reviewed = True
        meta.updated_by = user
        meta.save()
        for t in d.get("translations", []):
            code = t.get("language")
            lang = Language.objects.filter(code=code).exclude(code=DEFAULT).first() if isinstance(code, str) else None
            if not lang:
                raise ValidationError({"translations": f"Unknown language “{code}”."})
            desc = plain(str(t.get("description") or "")[:300], "translations")
            ContentMetaTranslation.objects.update_or_create(meta=meta, language=lang, defaults={"description": desc, "objectives": _objectives(t.get("objectives"), "translations")})
    return meta


def _meta(kind, uid):
    return ContentMeta.objects.filter(kind=kind, uid=uid).prefetch_related("tags", "translations__language").first()


class MetaView(Staff, APIView):
    def _ref(self, kind, uid):
        if kind not in refs.MODELS:
            raise ValidationError(f"kind must be one of: {', '.join(refs.KINDS)}.")
        ref = refs.ContentRef(kind, uid)
        refs.resolve(ref)
        return ref

    def get(self, request, kind, uid):
        ref = self._ref(kind, uid)
        return Response(meta_out(_meta(ref.kind, ref.uid), kind, uid))

    def put(self, request, kind, uid):
        ref = self._ref(kind, uid)
        data = MetaIn(data=request.data)
        data.is_valid(raise_exception=True)
        save_meta(ref, data.validated_data, request.user)
        return Response(meta_out(_meta(ref.kind, ref.uid), kind, uid))


# ---------- for the app (bootstrap) ----------


def meta_for_app(lang: str) -> dict:
    """{"activity:<slug>": {...}} for published items that have metadata. A fixed number of queries."""
    metas = list(ContentMeta.objects.select_related("subject", "topic", "subtopic").prefetch_related("tags", "translations__language").filter(kind__in=refs.KINDS))
    rows = refs.load([(m.kind, m.uid) for m in metas])
    out = {}
    for m in metas:
        row = rows.get((m.kind, m.uid))
        if not row or not row.is_published:
            continue
        t = next((t for t in m.translations.all() if t.language.code == lang), None) if lang != DEFAULT else None
        out[f"{m.kind}:{row.slug}"] = {
            "subject": m.subject.name if m.subject else None,
            "topic": m.topic.name if m.topic else None,
            "subtopic": m.subtopic.name if m.subtopic else None,
            "tags": sorted(x.name for x in m.tags.all()),
            "difficulty": m.difficulty or None,
            "minutes": m.minutes,
            "description": (t.description if t and t.description else m.description) or None,
        }
    return out
