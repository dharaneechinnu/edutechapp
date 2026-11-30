"""CMS (staff) serializers: full editing plus engagement numbers per item."""

from django.db import transaction
from rest_framework import serializers

from accounts.models import User
from content.models import Course, ExerciseSet, Lesson, Module, Note, Notification, Question, Reel, Video
from engagement.models import Comment


class SlugRef(serializers.SlugRelatedField):
    """Refer to related content by slug; empty string means none."""

    def __init__(self, model, **kw):
        super().__init__(slug_field="slug", queryset=model.objects.all(), **kw)

    def to_internal_value(self, data):
        if data in ("", None):
            return None
        return super().to_internal_value(data)


# ---------- courses ----------

class LessonCms(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    video = SlugRef(Video, required=False, allow_null=True)
    note = SlugRef(Note, required=False, allow_null=True)
    exercise = SlugRef(ExerciseSet, required=False, allow_null=True)

    class Meta:
        model = Lesson
        fields = ["id", "title", "type", "meta", "video", "note", "exercise"]


class ModuleCms(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    lessons = LessonCms(many=True, required=False)

    class Meta:
        model = Module
        fields = ["id", "title", "lessons"]


class CourseCms(serializers.ModelSerializer):
    modules = ModuleCms(many=True, required=False)
    stats = serializers.SerializerMethodField()
    remove_cover = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = Course
        fields = [
            "id", "slug", "title", "tag", "level", "hours", "cover", "remove_cover", "outcomes", "ideas",
            "code_file", "code_lines", "is_published", "order", "modules", "stats", "updated",
        ]
        read_only_fields = ["updated"]

    def get_stats(self, c):
        return {
            "lessons": getattr(c, "n_lessons", None),
            "reels": getattr(c, "n_reels", None),
            "likes": getattr(c, "n_likes", None),
            "shares": getattr(c, "n_shares", None),
            "comments": getattr(c, "n_comments", None),
            "learners": getattr(c, "n_learners", None),
        }

    def to_internal_value(self, data):
        # Multipart forms send JSON fields as strings.
        if hasattr(data, "getlist"):
            import json

            data = {k: data.get(k) for k in data.keys()}
            for k in ("modules", "outcomes", "ideas", "code_lines"):
                if isinstance(data.get(k), str):
                    data[k] = json.loads(data[k] or "[]")
            for k in ("is_published", "remove_cover"):
                if isinstance(data.get(k), str):
                    data[k] = data[k].lower() in ("1", "true", "on")
        return super().to_internal_value(data)

    @transaction.atomic
    def create(self, validated):
        modules = validated.pop("modules", [])
        validated.pop("remove_cover", None)
        course = super().create(validated)
        self._save_modules(course, modules)
        return course

    @transaction.atomic
    def update(self, course, validated):
        modules = validated.pop("modules", None)
        if validated.pop("remove_cover", False):
            course.cover.delete(save=False)
            course.cover = ""
        course = super().update(course, validated)
        if modules is not None:
            self._save_modules(course, modules)
        return course

    def _save_modules(self, course, modules):
        """Update modules/lessons in place (keeps learner progress), add new ones, drop missing ones."""
        keep_modules = []
        for mi, m in enumerate(modules):
            lessons = m.pop("lessons", [])
            mod = course.modules.filter(id=m.get("id")).first() if m.get("id") else None
            if mod:
                mod.title, mod.order = m["title"], mi
                mod.save()
            else:
                mod = Module.objects.create(course=course, title=m["title"], order=mi)
            keep_modules.append(mod.id)
            keep_lessons = []
            for li, l in enumerate(lessons):
                lid = l.pop("id", None)
                les = Lesson.objects.filter(id=lid, module__course=course).first() if lid else None
                if les:
                    for k, v in l.items():
                        setattr(les, k, v)
                    les.module, les.order = mod, li
                    les.save()
                else:
                    les = Lesson.objects.create(module=mod, order=li, **l)
                keep_lessons.append(les.id)
            mod.lessons.exclude(id__in=keep_lessons).delete()
        course.modules.exclude(id__in=keep_modules).delete()


# ---------- reels ----------

class ReelCms(serializers.ModelSerializer):
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    cover = serializers.SerializerMethodField()
    stats = serializers.SerializerMethodField()

    class Meta:
        model = Reel
        fields = [
            "id", "slug", "course", "course_title", "cover", "topic", "title", "description", "duration", "video_url",
            "quiz_question", "quiz_options", "quiz_answer", "quiz_why", "is_published", "stats", "created",
        ]
        read_only_fields = ["created"]

    def get_cover(self, r):
        req = self.context.get("request")
        return req.build_absolute_uri(r.course.cover.url) if (req and r.course.cover) else None

    def get_stats(self, r):
        return {
            "likes": getattr(r, "n_likes", 0),
            "shares": getattr(r, "n_shares", 0),
            "comments": getattr(r, "n_comments", 0),
            "saves": getattr(r, "n_saves", 0),
            "answers": getattr(r, "n_answers", 0),
            "correct": getattr(r, "n_correct", 0),
        }

    def validate(self, data):
        options = data.get("quiz_options", getattr(self.instance, "quiz_options", []))
        answer = data.get("quiz_answer", getattr(self.instance, "quiz_answer", 0))
        question = data.get("quiz_question", getattr(self.instance, "quiz_question", ""))
        if question and (len(options) < 2 or answer >= len(options)):
            raise serializers.ValidationError({"quiz_options": "Add at least 2 options and pick the right one."})
        return data


# ---------- activities ----------

class QuestionCms(serializers.ModelSerializer):
    class Meta:
        model = Question
        fields = ["kind", "prompt", "code", "before", "after", "options", "answer", "why"]

    def validate(self, q):
        opts = q.get("options") or []
        if q.get("kind") == "tf":
            q["options"] = ["True", "False"]
            opts = q["options"]
        if len(opts) < 2:
            raise serializers.ValidationError("Each question needs at least 2 options.")
        if q.get("answer", 0) >= len(opts):
            raise serializers.ValidationError("Pick the right answer.")
        return q


class ExerciseCms(serializers.ModelSerializer):
    course = SlugRef(Course, required=False, allow_null=True)
    questions = QuestionCms(many=True)
    stats = serializers.SerializerMethodField()

    class Meta:
        model = ExerciseSet
        fields = ["id", "slug", "title", "type", "meta", "xp", "course", "is_published", "order", "questions", "stats", "updated"]
        read_only_fields = ["updated"]

    def get_stats(self, e):
        avg = getattr(e, "avg_pct", None)
        return {
            "attempts": getattr(e, "n_attempts", 0),
            "learners": getattr(e, "n_learners", 0),
            "avg_score": round(avg) if avg is not None else None,
        }

    def validate_questions(self, qs):
        if not qs:
            raise serializers.ValidationError("Add at least one question.")
        return qs

    @transaction.atomic
    def create(self, validated):
        qs = validated.pop("questions")
        ex = super().create(validated)
        Question.objects.bulk_create([Question(exercise=ex, order=i, **q) for i, q in enumerate(qs)])
        return ex

    @transaction.atomic
    def update(self, ex, validated):
        qs = validated.pop("questions", None)
        ex = super().update(ex, validated)
        if qs is not None:
            ex.questions.all().delete()
            Question.objects.bulk_create([Question(exercise=ex, order=i, **q) for i, q in enumerate(qs)])
        return ex


# ---------- videos, notes, notifications ----------

class VideoCms(serializers.ModelSerializer):
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    views = serializers.IntegerField(source="n_views", read_only=True, default=0)
    completed = serializers.IntegerField(source="n_completed", read_only=True, default=0)

    class Meta:
        model = Video
        fields = ["id", "slug", "course", "course_title", "title", "duration", "video_url", "is_published", "order", "views", "completed"]


class NoteCms(serializers.ModelSerializer):
    course = SlugRef(Course, required=False, allow_null=True)
    reads = serializers.IntegerField(source="n_reads", read_only=True, default=0)

    class Meta:
        model = Note
        fields = ["id", "slug", "course", "title", "kind", "meta", "read_time", "tint", "sections", "takeaway", "ai", "is_published", "order", "reads"]


class NotificationCms(serializers.ModelSerializer):
    reads = serializers.IntegerField(source="n_reads", read_only=True, default=0)

    class Meta:
        model = Notification
        fields = ["id", "title", "sub", "icon", "link", "is_published", "created", "reads"]
        read_only_fields = ["created"]


# ---------- moderation & learners ----------

class CommentCms(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    user_phone = serializers.CharField(source="user.phone", read_only=True)
    reel_slug = serializers.CharField(source="reel.slug", read_only=True)
    reel_title = serializers.CharField(source="reel.title", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "text", "is_hidden", "created", "user_name", "user_phone", "reel_slug", "reel_title"]
        read_only_fields = ["text", "created"]

    def get_user_name(self, c):
        return c.user.name or f"Learner {c.user.phone[-4:]}"


class LearnerCms(serializers.ModelSerializer):
    likes = serializers.IntegerField(source="n_likes", read_only=True, default=0)
    comments = serializers.IntegerField(source="n_comments", read_only=True, default=0)
    attempts = serializers.IntegerField(source="n_attempts", read_only=True, default=0)

    class Meta:
        model = User
        fields = ["id", "phone", "name", "stage", "interests", "xp", "streak", "last_active", "date_joined", "is_active", "likes", "comments", "attempts"]
        read_only_fields = [f for f in fields if f != "is_active"]
