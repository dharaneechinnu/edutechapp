"""App-facing JSON. Shapes match the mobile app's types so screens read them directly."""

from django.utils import timezone
from rest_framework import serializers

from bundles.links import bundle_url

from i18n.lang import DEFAULT, pick

from .models import Course, ExerciseSet, Note, Notification, Question, Reel, Video
from .unlock import course_gates


def media_url(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


def link_url(request, url):
    """Video links may be full URLs or /media/ paths on this server; the app always gets a full URL."""
    if not url:
        return ""
    if url.startswith("/") and request is not None:
        return request.build_absolute_uri(url)
    return url


class Translated:
    """Mixin: an object's text in the requested language, falling back to English field by field."""

    def _tr(self, obj, fields):
        lang = self.context["ctx"].lang
        base = {f: getattr(obj, f) for f in fields}
        if lang == DEFAULT:
            return base
        t = next((t for t in obj.translations.all() if t.language.code == lang), None)
        return pick(base, {f: getattr(t, f) for f in fields} if t else None)


class Ctx:
    """Per-request personal data so list serializers avoid N+1 queries."""

    def __init__(self, user, lang=DEFAULT):
        from engagement.models import Attempt, Like, LessonDone, NoteRead, NotificationRead, Save, VideoProgress

        self.lang = lang
        self.authed = bool(user and user.is_authenticated)
        self.user = user if self.authed else None
        if not self.authed:
            self.done = self.liked = self.saved = self.read = self.notif_read = self.attempted = set()
            self.progress = {}
            return
        self.done = set(LessonDone.objects.filter(user=user).values_list("lesson_id", flat=True))
        self.liked = set(Like.objects.filter(user=user).values_list("reel_id", flat=True))
        self.saved = set(Save.objects.filter(user=user).values_list("key", flat=True))
        self.read = set(NoteRead.objects.filter(user=user).values_list("note__slug", flat=True))
        self.notif_read = set(NotificationRead.objects.filter(user=user).values_list("notification_id", flat=True))
        self.attempted = set(Attempt.objects.filter(user=user).values_list("exercise_id", flat=True))
        self.progress = dict(VideoProgress.objects.filter(user=user).values_list("video_id", "percent"))


class CourseSerializer(Translated, serializers.ModelSerializer):
    id = serializers.CharField(source="slug")
    cover = serializers.SerializerMethodField()
    lessons = serializers.SerializerMethodField()
    done = serializers.SerializerMethodField()
    mix = serializers.SerializerMethodField()
    modules = serializers.SerializerMethodField()
    noteIds = serializers.SerializerMethodField()
    code = serializers.SerializerMethodField()
    certificate = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = ["id", "title", "tag", "level", "hours", "cover", "lessons", "done", "mix", "modules", "outcomes", "noteIds", "ideas", "code", "certificate"]

    def get_certificate(self, c):
        """How this course's certificate is released, or None when it has none."""
        rule = getattr(c, "certificate_rule", None)
        if not rule or not rule.is_active:
            return None
        return {"mode": rule.mode, "requires_project": rule.requires_project, "project_brief": rule.project_brief}

    def _all_lessons(self, c):
        return [lesson for m in c.ordered_modules() for lesson in m.lessons.all()]

    def to_representation(self, c):
        data = super().to_representation(c)
        data.update(self._tr(c, ["title", "tag", "outcomes", "ideas"]))
        data["lang"] = self.context["ctx"].lang
        return data

    def get_cover(self, c):
        return media_url(self.context.get("request"), c.cover)

    def get_lessons(self, c):
        return len(self._all_lessons(c))

    def get_done(self, c):
        ctx = self.context["ctx"]
        return sum(1 for lesson in self._all_lessons(c) if lesson.id in ctx.done)

    def get_mix(self, c):
        ls = self._all_lessons(c)
        return [sum(1 for x in ls if x.type == t) for t in ("video", "doc", "activity")]

    def get_modules(self, c):
        ctx = self.context["ctx"]
        modules = c.ordered_modules()
        gates = course_gates(ctx.user, c, modules, ctx.done)
        out = []
        for m in modules:
            lessons = []
            for lesson in m.lessons.all():
                gate = gates[lesson.id]
                # Older apps know only done / current / locked, so an open lesson is "current".
                state = "done" if lesson.id in ctx.done else "current" if gate.open else "locked"
                text = self._tr(lesson, ["title", "meta"])
                lessons.append({
                    "id": lesson.id,
                    "title": text["title"],
                    "type": lesson.type,
                    "meta": text["meta"],
                    "state": state,
                    "video": lesson.video.slug if lesson.video_id else None,
                    "note": lesson.note.slug if lesson.note_id else None,
                    "exercise": lesson.exercise.slug if lesson.exercise_id else None,
                    # Why a lesson is closed, so every screen says the same thing (added; older apps ignore them).
                    "locked_reason": None if gate.open else gate.reason,
                    "unlock_message": None if gate.open else gate.message,
                    "opens_on": gate.opens_on.isoformat() if gate.opens_on else None,
                })
            out.append({"title": self._tr(m, ["title"])["title"], "lessons": lessons, "opens_on": m.available_from.isoformat() if m.available_from else None})
        return out

    def get_noteIds(self, c):
        return [n.slug for n in c.notes.all() if n.is_published]

    def get_code(self, c):
        return {"file": c.code_file, "lines": c.code_lines}


class VideoSerializer(Translated, serializers.ModelSerializer):
    id = serializers.CharField(source="slug")
    course = serializers.CharField(source="course.slug")
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Video
        fields = ["id", "title", "course", "duration", "progress"]

    def to_representation(self, v):
        data = super().to_representation(v)
        text = self._tr(v, ["title", "video_url"])
        data["title"] = text["title"]
        data["url"] = link_url(self.context.get("request"), text["video_url"])
        return data

    def get_progress(self, v):
        return self.context["ctx"].progress.get(v.id, 0)


class NoteSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="slug")
    read = serializers.CharField(source="read_time")
    course = serializers.SerializerMethodField()

    class Meta:
        model = Note
        fields = ["id", "title", "kind", "meta", "read", "tint", "sections", "takeaway", "ai", "course"]

    def get_course(self, n):
        return n.course.slug if n.course_id else None


class ReelSerializer(Translated, serializers.ModelSerializer):
    id = serializers.CharField(source="slug")
    course = serializers.CharField(source="course.slug")
    likes = serializers.IntegerField(source="n_likes", read_only=True, default=0)
    shares = serializers.IntegerField(source="n_shares", read_only=True, default=0)
    comments = serializers.IntegerField(source="n_comments", read_only=True, default=0)
    liked = serializers.SerializerMethodField()

    class Meta:
        model = Reel
        fields = ["id", "course", "topic", "duration", "title", "description", "likes", "shares", "comments", "liked"]

    TEXT = ["topic", "title", "description", "video_url", "quiz_question", "quiz_options", "quiz_why"]

    def to_representation(self, r):
        data = super().to_representation(r)
        text = self._tr(r, self.TEXT)
        data.update({k: text[k] for k in ("topic", "title", "description")})
        data["url"] = link_url(self.context.get("request"), text["video_url"])
        data["quiz"] = None
        if r.quiz_question:
            # A translated quiz only counts when it has as many options as the English one, so the answer index still fits.
            options = text["quiz_options"] if len(text["quiz_options"]) == len(r.quiz_options) else r.quiz_options
            data["quiz"] = {"q": text["quiz_question"], "options": options, "answer": r.quiz_answer, "why": text["quiz_why"]}
        return data

    def get_liked(self, r):
        return r.id in self.context["ctx"].liked


class QuestionSerializer(serializers.ModelSerializer):
    q = serializers.CharField(source="prompt")

    class Meta:
        model = Question
        fields = ["kind", "q", "code", "before", "after", "options", "answer", "why"]

    def to_representation(self, obj):
        data = super().to_representation(obj)
        # Keep each question shaped like the app's union type.
        if obj.kind != "mcq" or not obj.code:
            data.pop("code")
        if obj.kind != "fill":
            data.pop("before")
            data.pop("after")
        return data


class ExerciseSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="slug")
    questions = QuestionSerializer(many=True)
    status = serializers.SerializerMethodField()
    bundle_url = serializers.SerializerMethodField()
    custom = serializers.SerializerMethodField()
    # The course this activity belongs to in the CMS, so the app can list it in that course's Activities tab
    # even before it is placed as a lesson. Null for activities not tied to a course.
    course = serializers.SlugRelatedField(slug_field="slug", read_only=True)

    class Meta:
        model = ExerciseSet
        fields = ["id", "title", "type", "meta", "xp", "status", "questions", "bundle_url", "custom", "course"]

    def get_custom(self, e):
        """A custom bundle activity: where its page is and what the app hands it in lms:init.
        Text comes in every language ({lang: {key: value}}) so the app can switch language without a refetch;
        the app merges bundle text, then activity text, falling back to English."""
        c = getattr(e, "custom", None) if e.type == "custom" else None
        if c is None:
            return None
        from bundles.custom import custom_url

        b = c.bundle
        return {
            "url": custom_url(b, self.context.get("request")),
            "bundle": b.manifest_id,
            "version": b.version,
            "bundle_text": b.text,
            "text": c.text,
            "payload": c.payload,
        }

    def get_bundle_url(self, e):
        bundle = getattr(e, "bundle", None) if e.type == "web" else None
        return bundle_url(bundle, self.context.get("request")) if bundle else None

    def get_status(self, e):
        return "Done" if e.id in self.context["ctx"].attempted else "New"


def ago(dt):
    s = (timezone.now() - dt).total_seconds()
    if s < 3600:
        return f"{max(1, int(s // 60))}m"
    if s < 86400:
        return f"{int(s // 3600)}h"
    if s < 172800:
        return "Yesterday"
    return f"{int(s // 86400)}d"


class NotificationSerializer(serializers.ModelSerializer):
    id = serializers.CharField()
    group = serializers.SerializerMethodField()
    time = serializers.SerializerMethodField()
    to = serializers.CharField(source="link")
    read = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ["id", "group", "icon", "title", "sub", "time", "to", "read"]

    def get_group(self, n):
        return "Today" if timezone.localdate(n.created) == timezone.localdate() else "Earlier"

    def get_time(self, n):
        return ago(n.created)

    def get_read(self, n):
        return n.id in self.context["ctx"].notif_read
