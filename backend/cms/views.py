import uuid
from datetime import timedelta

from django.db.models import Avg, Count, ExpressionWrapper, F, FloatField, IntegerField, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce, TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import mixins, parsers, viewsets
from rest_framework.exceptions import APIException
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from flags.models import FeatureFlag
from i18n.lang import forget_codes
from i18n.models import Language
from security.models import AuthEvent, SmsSettings
from security.services import audit
from security.sms import PROVIDERS
from security.views import revoke_all
from content.models import Activity, Course, Module, Notification, Reel, SectionActivity
from engagement.models import Attempt, Comment, LessonDone, Like, NoteRead, NotificationRead, QuizAnswer, ReelView, Save, Share, VideoProgress

from config.parsers import ObjectJSONParser

from . import serializers as s
from .permissions import CmsArea


def sub_count(qs, group, distinct_field=None):
    """Correlated COUNT as a subquery (avoids join blow-ups when counting several relations)."""
    agg = Count(distinct_field, distinct=True) if distinct_field else Count("pk")
    inner = qs.order_by().values(group).annotate(c=agg).values("c")[:1]
    return Coalesce(Subquery(inner, output_field=IntegerField()), 0)


class Staff:
    """Every CMS view: signed in, has a staff role, and the role allows this area (see accounts/roles.py)."""

    permission_classes = [IsAuthenticated, CmsArea]
    cms_area = "content"


class UidLookup:
    """
    An item's address takes its number id or its permanent uid: /api/cms/exercises/12/ and
    /api/cms/exercises/<uuid>/ are the same activity. The CMS links to editors by uid.
    """

    def get_object(self):
        value = str(self.kwargs.get(self.lookup_url_kwarg or self.lookup_field, ""))
        try:
            uid = uuid.UUID(value)
        except ValueError:
            return super().get_object()
        obj = get_object_or_404(self.filter_queryset(self.get_queryset()), uid=uid)
        self.check_object_permissions(self.request, obj)
        return obj


class Pages(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 200


# ---------- content ----------

class StaleCopy(APIException):
    status_code = 409
    default_detail = "Someone else saved this while you had it open. Reload to see their changes, then make your edit again."
    default_code = "stale"


class Audited:
    """For content that staff create and edit: remember who made and last changed it, start new items as drafts,
    and refuse a save made from an out-of-date copy.

    The edit form sends back the `updated` time it was opened with. If the item was saved by someone else since,
    the save is refused (409) instead of silently overwriting their work. A course save replaces its whole list of
    sections and lessons, so a stale copy would delete lessons another editor just added, with learners' progress.
    A caller that sends no `updated` is not checked, so scripts and older screens keep working.
    """

    def _check_fresh(self, instance):
        sent = self.request.data.get("updated") if hasattr(self.request.data, "get") else None
        opened = parse_datetime(str(sent)) if sent else None
        if opened and instance.updated and abs((instance.updated - opened).total_seconds()) > 0.001:
            raise StaleCopy()

    def perform_create(self, serializer):
        has_published = any(f.name == "is_published" for f in serializer.Meta.model._meta.get_fields())
        # a new item is a draft until someone publishes it
        extra = {"is_published": False} if has_published and "is_published" not in self.request.data else {}
        serializer.save(created_by=self.request.user, updated_by=self.request.user, **extra)

    def perform_update(self, serializer):
        self._check_fresh(serializer.instance)
        serializer.save(updated_by=self.request.user)


class CourseViewSet(UidLookup, Audited, Staff, viewsets.ModelViewSet):
    serializer_class = s.CourseCms
    parser_classes = [ObjectJSONParser, parsers.MultiPartParser, parsers.FormParser]
    search_fields = ["title", "tag"]

    def get_queryset(self):
        ref = OuterRef("pk")
        qs = Course.objects.prefetch_related(
            "translations__language", "course_sections__module__translations__language",
            "course_sections__module__items__activity__translations__language", "course_sections__module__module_courses__course",
        ).annotate(
            n_lessons=sub_count(SectionActivity.objects.filter(module__courses=ref), "module__courses"),
            n_reels=sub_count(Reel.objects.filter(course=ref), "course"),
            n_likes=sub_count(Like.objects.filter(reel__course=ref), "reel__course"),
            n_shares=sub_count(Share.objects.filter(reel__course=ref), "reel__course"),
            n_comments=sub_count(Comment.objects.filter(reel__course=ref, is_hidden=False), "reel__course"),
            n_learners=sub_count(LessonDone.objects.filter(lesson__module__courses=ref), "lesson__module__courses", "user"),
        )
        q = self.request.query_params.get("q")
        return qs.filter(Q(title__icontains=q) | Q(tag__icontains=q)) if q else qs

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        """POST {slugs: [...]}: the app shows courses in this order."""
        slugs = request.data.get("slugs")
        if not isinstance(slugs, list) or not all(isinstance(x, str) for x in slugs):
            return Response({"slugs": ["Send the course slugs in their new order."]}, status=400)
        courses = {c.slug: c for c in Course.objects.filter(slug__in=slugs)}
        missing = set(Course.objects.values_list("slug", flat=True)) - set(slugs)
        if missing or len(courses) != len(slugs) or len(set(slugs)) != len(slugs):
            return Response({"slugs": ["Send every course exactly once."]}, status=400)
        for i, slug in enumerate(slugs):
            courses[slug].order = i
        Course.objects.bulk_update(courses.values(), ["order"])
        return Response({"order": slugs})


class SectionViewSet(UidLookup, Audited, Staff, viewsets.ModelViewSet):
    """The catalog of sections. A section is an ordered list of activities that any number of courses can use."""

    serializer_class = s.SectionCms
    parser_classes = [ObjectJSONParser, parsers.MultiPartParser, parsers.FormParser]

    def get_queryset(self):
        qs = Module.objects.prefetch_related(
            "translations__language", "items__activity", "module_courses__course"
        ).annotate(item_count=Count("items", distinct=True))
        params = self.request.query_params
        if params.get("q"):
            qs = qs.filter(title__icontains=params["q"])
        if params.get("course"):  # sections in this course (slug)
            qs = qs.filter(courses__slug=params["course"])
        if params.get("not_in_course"):  # sections still free to add to this course (id)
            qs = qs.exclude(courses__id=params["not_in_course"]) if params["not_in_course"].isdigit() else qs
        if params.get("unused") == "1":
            qs = qs.filter(courses__isnull=True)
        return qs.order_by("-updated", "-id")

    def destroy(self, request, *args, **kwargs):
        mod = self.get_object()
        used = [p.course.title for p in mod.module_courses.select_related("course")]
        if used:
            more = f" and {len(used) - 3} more" if len(used) > 3 else ""
            return Response({"detail": f"This section is used by {', '.join(used[:3])}{more}. Take it out of those courses first."}, status=409)
        return super().destroy(request, *args, **kwargs)


class ReelViewSet(UidLookup, Audited, Staff, viewsets.ModelViewSet):
    serializer_class = s.ReelCms
    filterset_fields = ["course__slug", "is_published"]

    def get_queryset(self):
        ref = OuterRef("pk")
        qs = Reel.objects.select_related("course").prefetch_related("translations__language").annotate(
            n_likes=sub_count(Like.objects.filter(reel=ref), "reel"),
            n_shares=sub_count(Share.objects.filter(reel=ref), "reel"),
            n_comments=sub_count(Comment.objects.filter(reel=ref, is_hidden=False), "reel"),
            n_answers=sub_count(QuizAnswer.objects.filter(reel=ref), "reel"),
            n_correct=sub_count(QuizAnswer.objects.filter(reel=ref, correct=True), "reel"),
            n_views=sub_count(ReelView.objects.filter(reel=ref), "reel"),
            n_completed=sub_count(ReelView.objects.filter(reel=ref, completed=True), "reel"),
        )
        q = self.request.query_params.get("q")
        qs = qs.filter(Q(title__icontains=q) | Q(topic__icontains=q)) if q else qs
        sort = self.request.query_params.get("sort")
        return qs.order_by({"likes": "-n_likes", "shares": "-n_shares", "comments": "-n_comments", "views": "-n_views"}.get(sort, "-created"))

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        """Reels overview: totals, a daily trend, top reels, latest activity."""
        try:
            days = max(7, min(90, int(request.query_params.get("days", 14))))
        except ValueError:
            days = 14
        today = timezone.localdate()
        start = today - timedelta(days=days - 1)
        since = timezone.make_aware(timezone.datetime.combine(start, timezone.datetime.min.time()))

        def series(qs):
            rows = qs.filter(created__gte=since).annotate(d=TruncDate("created")).values("d").annotate(c=Count("pk"))
            by_day = {r["d"]: r["c"] for r in rows}
            return [by_day.get(start + timedelta(days=i), 0) for i in range(days)]

        views = ReelView.objects.all()
        comments = Comment.objects.filter(is_hidden=False)
        recent_views = views.filter(created__gte=since)
        watch = recent_views.aggregate(avg=Avg("watched_ms"), n=Count("pk"), done=Count("pk", filter=Q(completed=True)))
        viewers = recent_views.exclude(user=None).values("user").distinct().count() + (
            recent_views.filter(user=None).exclude(device="").values("device").distinct().count()
        )
        top = sorted(
            self.get_queryset().filter(is_published=True),
            key=lambda r: (r.n_views, r.n_likes, r.n_comments),
            reverse=True,
        )[:5]

        def who(u):
            return (u.name or u.phone[-4:].rjust(len(u.phone), "•")) if u else "Someone"

        activity = sorted(
            [{"kind": "like", "reel": x.reel.title, "who": who(x.user), "at": x.created} for x in Like.objects.select_related("user", "reel").order_by("-created")[:8]]
            + [{"kind": "comment", "reel": x.reel.title, "who": who(x.user), "at": x.created, "text": x.text[:80]} for x in comments.select_related("user", "reel")[:8]]
            + [{"kind": "share", "reel": x.reel.title, "who": who(x.user), "at": x.created} for x in Share.objects.select_related("user", "reel").order_by("-created")[:8]],
            key=lambda a: a["at"],
            reverse=True,
        )[:10]
        return Response({
            "days": [(start + timedelta(days=i)).isoformat() for i in range(days)],
            "totals": {
                "reels": Reel.objects.count(),
                "live": Reel.objects.filter(is_published=True).count(),
                "views": views.count(),
                "likes": Like.objects.count(),
                "saves": Save.objects.filter(key__startswith="r:").count(),
                "shares": Share.objects.count(),
                "comments": comments.count(),
            },
            "period": {
                "views": watch["n"],
                "viewers": viewers,
                "avg_watch_ms": round(watch["avg"] or 0),
                "completion": round(100 * watch["done"] / watch["n"]) if watch["n"] else None,
            },
            "series": {"views": series(views), "likes": series(Like.objects), "shares": series(Share.objects), "comments": series(comments)},
            "top": [
                {"id": r.id, "slug": r.slug, "title": r.title, "course": r.course.title, "views": r.n_views, "likes": r.n_likes, "comments": r.n_comments,
                 "completion": round(100 * r.n_completed / r.n_views) if r.n_views else None}
                for r in top
            ],
            "activity": activity,
        })

    def list(self, request, *args, **kwargs):
        resp = super().list(request, *args, **kwargs)
        # Saves are keyed "r:<slug>", so count them in one query and attach.
        saves = dict(
            Save.objects.filter(key__startswith="r:").values("key").annotate(c=Count("pk")).values_list("key", "c")
        )
        for row in resp.data:
            row["stats"]["saves"] = saves.get(f"r:{row['slug']}", 0)
        return resp


class ActivityViewSet(UidLookup, Audited, Staff, viewsets.ModelViewSet):
    """Every activity in one list: videos, notes, quizzes and custom bundle activities.
    Filter with ?type=video|notes|quiz|custom, ?course=<slug> and ?q=<words>."""

    serializer_class = s.ActivityCms

    def get_queryset(self):
        ref = OuterRef("pk")
        pct = ExpressionWrapper(100.0 * F("score") / F("total"), output_field=FloatField())
        avg = Attempt.objects.filter(exercise=ref).order_by().values("exercise").annotate(a=Avg(pct)).values("a")[:1]
        qs = Activity.objects.select_related("course", "video", "note", "custom__bundle").prefetch_related("questions", "translations__language").annotate(
            n_attempts=sub_count(Attempt.objects.filter(exercise=ref), "exercise"),
            n_learners=sub_count(Attempt.objects.filter(exercise=ref), "exercise", "user"),
            avg_pct=Subquery(avg, output_field=FloatField()),
            n_views=sub_count(VideoProgress.objects.filter(activity=ref), "activity"),
            n_completed=sub_count(VideoProgress.objects.filter(activity=ref, percent=100), "activity"),
            n_reads=sub_count(NoteRead.objects.filter(activity=ref), "activity"),
            n_sections=sub_count(SectionActivity.objects.filter(activity=ref), "activity"),
        )
        params = self.request.query_params
        if params.get("type"):
            qs = qs.filter(type=params["type"])
        if params.get("course"):
            qs = qs.filter(course__slug=params["course"])
        if params.get("q"):
            qs = qs.filter(title__icontains=params["q"])
        return qs


class NotificationViewSet(UidLookup, Staff, viewsets.ModelViewSet):
    serializer_class = s.NotificationCms

    def get_queryset(self):
        return Notification.objects.annotate(
            n_reads=sub_count(NotificationRead.objects.filter(notification=OuterRef("pk")), "notification")
        )


# ---------- moderation & learners ----------

class CommentViewSet(Staff, mixins.ListModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """List, hide/unhide (PATCH is_hidden) and delete learner comments."""

    cms_area = "comments"

    serializer_class = s.CommentCms
    pagination_class = Pages
    filterset_fields = ["reel__slug", "is_hidden"]

    def get_queryset(self):
        qs = Comment.objects.select_related("user", "reel")
        q = self.request.query_params.get("q")
        return qs.filter(Q(text__icontains=q) | Q(user__name__icontains=q)) if q else qs


class LearnerViewSet(Staff, mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    cms_area = "learners"

    serializer_class = s.LearnerCms
    pagination_class = Pages

    def perform_update(self, serializer):
        was_active = serializer.instance.is_active
        user = serializer.save()
        if was_active and not user.is_active:
            revoke_all(user)  # turning an account off signs it out everywhere
            audit(self.request, "disabled", f"******{user.phone[-4:]}", user, f"by {self.request.user.email}")

    def get_queryset(self):
        ref = OuterRef("pk")
        qs = User.objects.filter(is_staff=False).annotate(
            n_likes=sub_count(Like.objects.filter(user=ref), "user"),
            n_comments=sub_count(Comment.objects.filter(user=ref), "user"),
            n_attempts=sub_count(Attempt.objects.filter(user=ref), "user"),
        )
        q = self.request.query_params.get("q")
        return qs.filter(Q(name__icontains=q) | Q(phone__icontains=q)) if q else qs


# ---------- dashboard ----------

class StatsView(Staff, APIView):
    """Totals, a daily series for the last N days, and top content."""

    cms_area = "dashboard"

    def get(self, request):
        try:
            days = max(7, min(90, int(request.query_params.get("days", 14))))
        except ValueError:
            days = 14
        today = timezone.localdate()
        start = today - timedelta(days=days - 1)
        since = timezone.make_aware(timezone.datetime.combine(start, timezone.datetime.min.time()))

        def series(qs, field="created"):
            rows = qs.filter(**{f"{field}__gte": since}).annotate(d=TruncDate(field)).values("d").annotate(c=Count("pk"))
            by_day = {r["d"]: r["c"] for r in rows}
            return [by_day.get(start + timedelta(days=i), 0) for i in range(days)]

        learners = User.objects.filter(is_staff=False)
        visible_comments = Comment.objects.filter(is_hidden=False)
        ref = OuterRef("pk")
        top_reels = (
            Reel.objects.select_related("course")
            .annotate(
                n_likes=sub_count(Like.objects.filter(reel=ref), "reel"),
                n_shares=sub_count(Share.objects.filter(reel=ref), "reel"),
                n_comments=sub_count(visible_comments.filter(reel=ref), "reel"),
            )
            .order_by("-n_likes", "-n_comments")[:5]
        )
        top_courses = (
            Course.objects.annotate(learners=sub_count(LessonDone.objects.filter(lesson__module__courses=ref), "lesson__module__courses", "user"))
            .order_by("-learners", "order")[:5]
        )
        return Response({
            "days": [(start + timedelta(days=i)).isoformat() for i in range(days)],
            "totals": {
                "learners": learners.count(),
                "active_today": learners.filter(last_active=today).count(),
                "courses": Course.objects.count(),
                "reels": Reel.objects.count(),
                "activities": Activity.objects.count(),
                "likes": Like.objects.count(),
                "shares": Share.objects.count(),
                "comments": visible_comments.count(),
                "attempts": Attempt.objects.count(),
            },
            "series": {
                "likes": series(Like.objects),
                "shares": series(Share.objects),
                "comments": series(visible_comments),
                "signups": series(learners, "date_joined"),
            },
            "top_reels": [
                {"id": r.id, "slug": r.slug, "title": r.title, "course": r.course.title, "likes": r.n_likes, "shares": r.n_shares, "comments": r.n_comments}
                for r in top_reels
            ],
            "top_courses": [{"id": c.id, "slug": c.slug, "title": c.title, "learners": c.learners} for c in top_courses],
            "recent_comments": s.CommentCms(visible_comments.select_related("user", "reel")[:5], many=True).data,
        })


class Options(Staff, APIView):
    """Small lists for pickers in the CMS forms."""

    def get(self, request):
        return Response({
            "courses": list(Course.objects.values("id", "slug", "title")),
            # Every activity, for the section editor's picker.
            "activities": list(Activity.objects.values("id", "slug", "title", "type", "is_published", "course__slug")),
        })


class QualityView(Staff, APIView):
    """What content still needs (cms/quality.py): every problem, and counts per kind. ?course=<slug or uid> narrows it."""

    def get(self, request):
        from . import quality

        course = None
        ref = request.query_params.get("course")
        if ref:
            course = Course.objects.filter(uid=ref).first() if _is_uuid(ref) else Course.objects.filter(slug=ref).first()
            if course is None:
                return Response({"detail": "That course no longer exists."}, status=404)
        items = quality.report(course)
        return Response({"summary": quality.summary(items), "items": items})


def _is_uuid(value):
    import uuid

    try:
        uuid.UUID(str(value))
        return True
    except ValueError:
        return False


# ---------- feature flags, languages, login settings ----------

class FlagViewSet(Staff, viewsets.ModelViewSet):
    cms_area = "settings"

    serializer_class = s.FlagCms
    queryset = FeatureFlag.objects.all()

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)


class LanguageViewSet(Staff, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Add a language here and the CMS shows it in every course; the app lists it in Settings."""

    cms_area = "settings"

    cms_read_area = "content"  # editors need the list to translate; only Admins change it
    serializer_class = s.LanguageCms
    queryset = Language.objects.all()
    pagination_class = None

    def perform_create(self, serializer):
        serializer.save()
        forget_codes()

    def perform_update(self, serializer):
        serializer.save()
        forget_codes()


class SmsView(Staff, APIView):
    """GET the SMS provider for real users; PUT {provider} to switch. Demo accounts never use SMS."""

    cms_area = "settings"

    def get(self, request):
        cur = SmsSettings.current()
        return Response({
            "provider": cur.provider,
            "updated": cur.updated,
            "options": [{"key": p.key, "label": p.label, "ready": p.configured()} for p in PROVIDERS.values()],
        })

    def put(self, request):
        from django.core.exceptions import ValidationError

        cur = SmsSettings.current()
        cur.provider = str(request.data.get("provider", ""))
        if cur.provider not in PROVIDERS:
            return Response({"detail": "Unknown provider."}, status=400)
        try:
            cur.full_clean()
        except ValidationError as e:
            return Response({"detail": " ".join(sum(e.message_dict.values(), []))}, status=400)
        cur.updated_by = request.user
        cur.save()
        return self.get(request)


class AuthEventViewSet(Staff, mixins.ListModelMixin, viewsets.GenericViewSet):
    """Read-only login audit log."""

    cms_area = "settings"

    serializer_class = s.AuthEventCms
    pagination_class = Pages
    filterset_fields = ["kind"]

    def get_queryset(self):
        return AuthEvent.objects.all()
