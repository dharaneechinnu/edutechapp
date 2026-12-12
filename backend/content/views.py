from django.db.models import Count, Prefetch, Q
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import MeSerializer
from flags.service import flags_for
from messaging.service import messages_for
from i18n.lang import request_language
from i18n.models import Language
from i18n.views import LanguageOut

from .models import Course, ExerciseSet, Lesson, Module, Note, Notification, Reel, Video
from .serializers import (
    CourseSerializer,
    Ctx,
    ExerciseSerializer,
    NoteSerializer,
    NotificationSerializer,
    ReelSerializer,
    VideoSerializer,
)


def courses_qs():
    lessons = Lesson.objects.select_related("video", "note", "exercise").prefetch_related("translations__language")
    modules = Module.objects.prefetch_related("translations__language", Prefetch("lessons", queryset=lessons))
    return Course.objects.live().select_related("certificate_rule").prefetch_related(Prefetch("modules", queryset=modules), "notes", "translations__language")


def reels_qs():
    return (
        Reel.objects.live()
        .select_related("course")
        .prefetch_related("translations__language")
        .annotate(
            n_likes=Count("likes", distinct=True),
            n_shares=Count("shares", distinct=True),
            n_comments=Count("comments", filter=Q(comments__is_hidden=False), distinct=True),
        )
    )


def videos_qs():
    return Video.objects.live().select_related("course").prefetch_related("translations__language")


def notes_qs():
    return Note.objects.live().select_related("course")


def exercises_qs():
    # An Interactive activity shows up only once its files are uploaded.
    return ExerciseSet.objects.live().select_related("bundle").prefetch_related("questions").exclude(type="web", bundle__isnull=True)


class ContentMixin:
    """Content is public. Signed-in users also get their likes, saves and progress."""

    permission_classes = [AllowAny]

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "ctx": Ctx(self.request.user, request_language(self.request))}


class CourseList(ContentMixin, generics.ListAPIView):
    """GET /api/courses/ → published courses. Optional ?subject=, ?class_year= and ?board=
    narrow the list (case does not matter), e.g. ?subject=Maths&class_year=Class 10."""

    serializer_class = CourseSerializer
    queryset = courses_qs()
    FILTERS = ("subject", "class_year", "board")

    def get_queryset(self):
        qs = super().get_queryset()
        for name in self.FILTERS:
            value = self.request.query_params.get(name, "").strip()
            if value:
                qs = qs.filter(**{f"{name}__iexact": value})
        return qs


class CourseDetail(ContentMixin, generics.RetrieveAPIView):
    serializer_class = CourseSerializer
    queryset = courses_qs()
    lookup_field = "slug"


class ReelList(ContentMixin, generics.ListAPIView):
    serializer_class = ReelSerializer
    queryset = reels_qs()


class ReelDetail(ContentMixin, generics.RetrieveAPIView):
    serializer_class = ReelSerializer
    queryset = reels_qs()
    lookup_field = "slug"


class VideoList(ContentMixin, generics.ListAPIView):
    serializer_class = VideoSerializer
    queryset = videos_qs()


class NoteList(ContentMixin, generics.ListAPIView):
    serializer_class = NoteSerializer
    queryset = notes_qs()


class NoteDetail(ContentMixin, generics.RetrieveAPIView):
    serializer_class = NoteSerializer
    queryset = notes_qs()
    lookup_field = "slug"


class ExerciseList(ContentMixin, generics.ListAPIView):
    serializer_class = ExerciseSerializer
    queryset = exercises_qs()


class ExerciseDetail(ContentMixin, generics.RetrieveAPIView):
    serializer_class = ExerciseSerializer
    queryset = exercises_qs()
    lookup_field = "slug"


class Bootstrap(APIView):
    """Everything the app needs on launch, in one request."""

    permission_classes = [AllowAny]

    def get(self, request):
        lang = request_language(request)
        ctx = Ctx(request.user, lang)
        c = {"request": request, "ctx": ctx}
        data = {
            "courses": CourseSerializer(courses_qs(), many=True, context=c).data,
            "videos": VideoSerializer(videos_qs(), many=True, context=c).data,
            "notes": NoteSerializer(notes_qs(), many=True, context=c).data,
            "reels": ReelSerializer(reels_qs(), many=True, context=c).data,
            "exercises": ExerciseSerializer(exercises_qs(), many=True, context=c).data,
            "notifications": NotificationSerializer(Notification.objects.filter(is_published=True)[:30], many=True, context=c).data,
            "me": None,
            "lang": lang,
            "languages": LanguageOut(Language.objects.filter(is_active=True), many=True).data,
            "flags": flags_for(request),
            "messages": messages_for(request),
        }
        if ctx.authed:
            data["me"] = {
                **MeSerializer(request.user).data,
                "saved": sorted(ctx.saved),
                "liked": [r["id"] for r in data["reels"] if r["liked"]],
                "notesRead": sorted(ctx.read),
            }
        return Response(data)
