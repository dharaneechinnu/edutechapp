from django.db.models import Count, Prefetch, Q
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import MeSerializer
from flags.service import flags_for
from learning.paths import paths_for_app
from learning.taxonomy import meta_for_app
from learning.views import links_for_app
from learning.weak import weak_topics_for_app
from bundles.games import best_scores, overall_rank
from messaging.service import messages_for
from i18n.lang import request_language
from i18n.models import Language
from i18n.views import LanguageOut

from .models import Activity, Course, CourseSection, Module, Notification, Reel, SectionActivity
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
    items = SectionActivity.objects.select_related("activity").prefetch_related("activity__translations__language")
    modules = Module.objects.prefetch_related("translations__language", Prefetch("items", queryset=items))
    placements = CourseSection.objects.prefetch_related(Prefetch("module", queryset=modules))
    return Course.objects.live().prefetch_related(Prefetch("course_sections", queryset=placements), "activities", "translations__language")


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
    # A video shows up once it has its video details (every video saved from the CMS does).
    return Activity.objects.live().filter(type="video", video__isnull=False).select_related("course", "video").prefetch_related("translations__language")


def notes_qs():
    return Activity.objects.live().filter(type="notes", note__isnull=False).select_related("course", "note")


def exercises_qs():
    # A custom activity shows up only once it has a bundle.
    return (
        Activity.objects.live()
        .filter(type__in=["quiz", "custom"])
        .select_related("custom__bundle", "course")
        .prefetch_related("questions__topic")
        .exclude(type="custom", custom__isnull=True)
    )


class ContentMixin:
    """Content is public. Signed-in users also get their likes, saves and progress."""

    permission_classes = [AllowAny]

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "ctx": Ctx(self.request.user, request_language(self.request))}


class CourseList(ContentMixin, generics.ListAPIView):
    serializer_class = CourseSerializer
    queryset = courses_qs()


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
            # Connections between items, for next-step suggestions (learning/). Old apps ignore the key.
            "links": links_for_app(lang),
            "meta": meta_for_app(lang),
        }
        if ctx.authed:
            data["me"] = {
                **MeSerializer(request.user).data,
                "saved": sorted(ctx.saved),
                "liked": [r["id"] for r in data["reels"] if r["liked"]],
                "notesRead": sorted(ctx.read),
                # Learning paths assigned to me, with my progress (learning/paths.py). Old apps ignore the key.
                "paths": paths_for_app(request.user, lang),
                # Topics worth another look, with one refresher each (learning/weak.py). Old apps ignore the key.
                "weakTopics": weak_topics_for_app(request.user),
                # My best score in each game ({slug: best}), for the Games tab. Old apps ignore the key.
                "gameScores": best_scores(request.user),
                # My place by total score across all games (top bar chip); only with the game_leaderboards flag on.
                "gameRank": overall_rank(request.user) if data["flags"].get("game_leaderboards") else None,
            }
        return Response(data)
