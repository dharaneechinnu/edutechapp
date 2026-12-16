from django.db import transaction
from django.db.models import Max
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from content.models import Activity, Course, Notification, Reel, SectionActivity
from content.serializers import ago
from content.unlock import is_open

from .models import Attempt, Comment, LessonDone, Like, NoteRead, NotificationRead, QuizAnswer, ReelView, Save, Share, VideoProgress

XP_NOTE = 10
XP_LESSON = 20
XP_QUIZ = 5


def live_reel(slug):
    return get_object_or_404(Reel.objects.live(), slug=slug)


# ---------- lesson order ----------
# A lesson counts as done only when it is open: in order, past its dates, and with what it needs finished first.

def unlocked(user, lesson: SectionActivity, course=None) -> bool:
    """Whether the learner may open (and so finish) this lesson now. The rules are in content/unlock.py.
    A lesson shared by several courses is open if it is open in the given course, or (none given) in any of them."""
    return is_open(user, lesson, course)


def complete(user, lesson: SectionActivity, course=None) -> bool:
    """Mark a lesson done if it's unlocked. Returns True when it's newly done."""
    if LessonDone.objects.filter(user=user, lesson=lesson).exists() or not unlocked(user, lesson, course):
        return False
    _, new = LessonDone.objects.get_or_create(user=user, lesson=lesson)
    return new


# ---------- reels: like, share, quick check ----------

class LikeView(APIView):
    """POST {liked: true|false}. Omit `liked` to toggle."""

    def post(self, request, slug):
        reel = live_reel(slug)
        current = Like.objects.filter(user=request.user, reel=reel).exists()
        want = request.data.get("liked", not current)
        if isinstance(want, str):
            want = want.lower() in ("1", "true", "yes")
        if want and not current:
            Like.objects.get_or_create(user=request.user, reel=reel)
        elif not want and current:
            Like.objects.filter(user=request.user, reel=reel).delete()
        return Response({"liked": bool(want), "likes": reel.likes.count()})


class ShareView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, slug):
        reel = live_reel(slug)
        Share.objects.create(reel=reel, user=request.user if request.user.is_authenticated else None)
        return Response({"shares": reel.shares.count()})


class ReelViewView(APIView):
    """POST {watched_ms, duration_ms, completed}. Records one watch; works signed in or not.

    Short watches (under ReelView.MIN_MS) are accepted but not stored.
    """

    permission_classes = [AllowAny]
    MAX_MS = 30 * 60 * 1000

    def post(self, request, slug):
        reel = live_reel(slug)

        def ms(key):
            try:
                return max(0, min(int(request.data.get(key) or 0), self.MAX_MS))
            except (TypeError, ValueError):
                return 0

        watched, duration = ms("watched_ms"), ms("duration_ms")
        if watched < ReelView.MIN_MS:
            return Response(status=status.HTTP_204_NO_CONTENT)
        completed = request.data.get("completed") in (True, "true", "1", 1) or (duration > 0 and watched >= duration * 0.9)
        ReelView.objects.create(
            reel=reel,
            user=request.user if request.user.is_authenticated else None,
            device=request.META.get("HTTP_X_DEVICE_ID", "")[:64],
            watched_ms=watched,
            duration_ms=duration,
            completed=bool(completed),
        )
        return Response(status=status.HTTP_201_CREATED)


class QuizView(APIView):
    """POST {answer: index}. Awards XP the first time a learner answers correctly."""

    def post(self, request, slug):
        reel = live_reel(slug)
        try:
            answer = int(request.data.get("answer"))
        except (TypeError, ValueError):
            return Response({"detail": "Send the chosen option index."}, status=status.HTTP_400_BAD_REQUEST)
        if not reel.quiz_question or not 0 <= answer < len(reel.quiz_options):
            return Response({"detail": "This reel has no quick check, or that answer doesn't exist."}, status=status.HTTP_400_BAD_REQUEST)
        correct = answer == reel.quiz_answer
        _, first = QuizAnswer.objects.get_or_create(user=request.user, reel=reel, defaults={"correct": correct})
        earned = XP_QUIZ if (first and correct) else 0
        request.user.mark_active(earned)
        return Response({"correct": correct, "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak})


# ---------- comments ----------

class CommentOut(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    mine = serializers.SerializerMethodField()
    time = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "text", "name", "mine", "time"]

    def get_name(self, c):
        return c.user.name or f"Learner {c.user.phone[-4:]}"

    def get_mine(self, c):
        u = self.context["request"].user
        return u.is_authenticated and u.id == c.user_id

    def get_time(self, c):
        return ago(c.created)


class CommentIn(serializers.Serializer):
    text = serializers.CharField(max_length=500, trim_whitespace=True)


class CommentPages(PageNumberPagination):
    page_size = 30


class CommentList(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticatedOrReadOnly]
    serializer_class = CommentOut
    pagination_class = CommentPages

    def get_queryset(self):
        return Comment.objects.filter(reel__slug=self.kwargs["slug"], is_hidden=False).select_related("user")

    def create(self, request, *args, **kwargs):
        reel = live_reel(kwargs["slug"])
        s = CommentIn(data=request.data)
        s.is_valid(raise_exception=True)
        comment = Comment.objects.create(user=request.user, reel=reel, text=s.validated_data["text"])
        return Response(CommentOut(comment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class CommentDelete(APIView):
    def delete(self, request, pk):
        get_object_or_404(Comment, pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------- saves (My List) ----------

# v: and n: are video and notes activities; the keys stay as the app sends them.
SAVE_KINDS = {"c": Course.objects, "v": Activity.objects.filter(type="video"), "n": Activity.objects.filter(type="notes"), "r": Reel.objects}


class SaveView(APIView):
    """GET → list of keys. POST {key: "r:r2", saved: true|false}."""

    def get(self, request):
        return Response({"saved": list(Save.objects.filter(user=request.user).values_list("key", flat=True))})

    def post(self, request):
        key = str(request.data.get("key", ""))
        kind, _, slug = key.partition(":")
        items = SAVE_KINDS.get(kind)
        if items is None or not items.filter(slug=slug).exists():
            return Response({"detail": "Unknown item."}, status=status.HTTP_400_BAD_REQUEST)
        want = request.data.get("saved", True)
        if want in (False, "false", "0", 0):
            Save.objects.filter(user=request.user, key=key).delete()
            return Response({"key": key, "saved": False})
        Save.objects.get_or_create(user=request.user, key=key)
        return Response({"key": key, "saved": True})


# ---------- learning progress ----------

class NoteReadView(APIView):
    def post(self, request, slug):
        note = get_object_or_404(Activity.objects.live(), slug=slug, type="notes")
        _, first = NoteRead.objects.get_or_create(user=request.user, activity=note)
        earned = XP_NOTE if first else 0
        if first:
            for lesson in note.placements.select_related("module"):
                complete(request.user, lesson)
        request.user.mark_active(earned)
        return Response({"read": True, "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak})


class VideoProgressView(APIView):
    """POST {percent: 0-100}. Reaching 100 completes the linked lesson."""

    def post(self, request, slug):
        video = get_object_or_404(Activity.objects.live(), slug=slug, type="video")
        try:
            percent = max(0, min(100, int(request.data.get("percent", 0))))
        except (TypeError, ValueError):
            return Response({"detail": "percent must be a number."}, status=status.HTTP_400_BAD_REQUEST)
        earned = 0
        with transaction.atomic():
            row, _ = VideoProgress.objects.select_for_update().get_or_create(user=request.user, activity=video)
            finished_now = percent == 100 and row.percent < 100
            row.percent = max(row.percent, percent)
            row.save(update_fields=["percent", "updated"])
            if finished_now:
                for lesson in video.placements.select_related("module"):
                    earned += XP_LESSON if complete(request.user, lesson) else 0
        request.user.mark_active(earned)
        return Response({"percent": row.percent, "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak})


class LessonDoneView(APIView):
    """POST: the learner finished this lesson. A lesson can sit in several courses; send {"course": "<slug>"} to say which
    one they were in (otherwise the first live course that has it is used)."""

    def post(self, request, pk):
        courses = Course.objects.live().filter(modules__items=pk).distinct()
        if "course" in request.data:
            courses = courses.filter(slug=str(request.data.get("course")))
        course = courses.first()
        if course is None:
            raise Http404
        lesson = get_object_or_404(SectionActivity, pk=pk)
        if not LessonDone.objects.filter(user=request.user, lesson=lesson).exists() and not unlocked(request.user, lesson, course):
            return Response({"detail": "Finish the lessons before this one first."}, status=status.HTTP_403_FORBIDDEN)
        earned = XP_LESSON if complete(request.user, lesson, course) else 0
        request.user.mark_active(earned)
        total = SectionActivity.objects.filter(module__courses=course).count()
        done = LessonDone.objects.filter(user=request.user, lesson__module__courses=course).count()
        # course_done lets the app show a "course finished" message set up in the CMS.
        return Response({
            "done": True, "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak,
            "course": course.slug, "course_done": total > 0 and done >= total,
        })


class AttemptIn(serializers.Serializer):
    """The learner's chosen option for each question, in order. The server grades them."""

    answers = serializers.ListField(child=serializers.IntegerField(min_value=0), max_length=200)
    seconds = serializers.IntegerField(min_value=0, required=False, default=0)


class WebAttemptIn(serializers.Serializer):
    """What a custom bundle activity reports (LMSBridge.submit, sent by the app as a score)."""

    score = serializers.IntegerField(min_value=0, max_value=1000)
    total = serializers.IntegerField(min_value=1, max_value=1000)
    seconds = serializers.IntegerField(min_value=0, required=False, default=0)
    # The game's own score for a "points" bundle (scoring.py); older apps leave it out and send only the percent.
    points = serializers.IntegerField(min_value=0, max_value=1_000_000, required=False)
    # Only a finished play ("completed") can set a best score; a timed-out or quit play still counts as tried.
    status = serializers.ChoiceField(choices=["completed", "expired", "abandoned"], required=False, default="completed")

    def validate(self, d):
        if d["score"] > d["total"]:
            raise serializers.ValidationError("score cannot be more than total.")
        return d


class AttemptView(APIView):
    def post(self, request, slug):
        ex = get_object_or_404(Activity.objects.live().filter(type__in=["quiz", "custom"]).select_related("custom__bundle").prefetch_related("questions"), slug=slug)
        if ex.type == "custom":
            # A custom bundle reports LMSBridge.submit({rawScore}); the app sends it as score out of 100.
            return self.web(request, ex)
        s = AttemptIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        questions = list(ex.questions.all())
        if not questions:
            return Response({"detail": "This activity has no questions yet."}, status=status.HTTP_400_BAD_REQUEST)
        if len(d["answers"]) != len(questions):
            return Response({"answers": [f"Send one answer for each of the {len(questions)} questions."]}, status=status.HTTP_400_BAD_REQUEST)
        total = len(questions)
        wrong = [i for i, (q, a) in enumerate(zip(questions, d["answers"])) if a != q.answer]
        score = total - len(wrong)
        wrong_topics = sorted({questions[i].topic_id for i in wrong if questions[i].topic_id})
        # XP only for beating your own best on this set, so repeating a set can't farm XP.
        best = Attempt.objects.filter(user=request.user, exercise=ex).aggregate(m=Max("xp_earned"))["m"] or 0
        earned = max(0, round(ex.xp * score / total) - best)
        Attempt.objects.create(user=request.user, exercise=ex, score=score, total=total, seconds=d["seconds"], xp_earned=earned, wrong=wrong, wrong_topics=wrong_topics)
        for lesson in ex.placements.select_related("module"):
            complete(request.user, lesson)
        request.user.mark_active(earned)
        return Response({"score": score, "total": total, "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak})

    def web(self, request, ex):
        s = WebAttemptIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        # The activity runs on the phone, so its score can't be checked here.
        # XP is for finishing it, once; the score is kept for the CMS stats only.
        done_before = Attempt.objects.filter(user=request.user, exercise=ex).exists()
        earned = 0 if done_before else ex.xp
        Attempt.objects.create(user=request.user, exercise=ex, score=d["score"], total=d["total"], seconds=d["seconds"], xp_earned=earned)
        for lesson in ex.placements.select_related("module"):
            complete(request.user, lesson)
        request.user.mark_active(earned)
        out = {"score": d["score"], "total": d["total"], "xp_earned": earned, "xp": request.user.xp, "streak": request.user.streak}
        game = self.game_score(request.user, ex, d)
        if game:
            out["game"] = game
        return Response(out)

    @staticmethod
    def game_score(user, ex, d):
        """Keep the student's best for a finished play. Points games need `points` (newer apps); percent games use
        the score out of 100. Nothing is kept for a timed-out or quit play."""
        from bundles.games import record
        from bundles.scoring import scoring_of

        c = getattr(ex, "custom", None)
        if c is None or d["status"] != "completed":
            return None
        sc = scoring_of(c.bundle)
        if sc["type"] == "points":
            if "points" not in d:
                return None
            value = d["points"]
        else:
            value = round(100 * d["score"] / d["total"])
        return record(user, ex, value)


class NotificationReadView(APIView):
    """POST {ids: [..]} or {all: true}."""

    def post(self, request):
        qs = Notification.objects.filter(is_published=True)
        if not request.data.get("all"):
            ids = [i for i in request.data.get("ids", []) if str(i).isdigit()]
            qs = qs.filter(id__in=ids)
        NotificationRead.objects.bulk_create(
            [NotificationRead(user=request.user, notification=n) for n in qs], ignore_conflicts=True
        )
        return Response({"ok": True})
