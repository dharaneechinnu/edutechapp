"""CMS (staff) serializers: full editing plus engagement numbers per item."""

from django.db import transaction
from rest_framework import serializers

from accounts.models import User
from flags.models import FeatureFlag
from security.models import AuthEvent
from content.models import (
    Course,
    CourseTranslation,
    ExerciseSet,
    Lesson,
    LessonTranslation,
    Module,
    ModuleTranslation,
    Note,
    Notification,
    Question,
    Reel,
    ReelTranslation,
    Video,
    VideoTranslation,
)
from i18n.lang import DEFAULT
from i18n.models import Language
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
# English is the main text (required). Other languages come as {"ta": {...}} and are optional.

ENGLISH_REQUIRED = {"required": "English is required.", "blank": "English is required."}


class Translations(serializers.DictField):
    """{"ta": {"title": "..."}}: only known, non-English languages; values are cleaned to the allowed fields."""

    def __init__(self, fields, **kw):
        self.allowed = fields
        super().__init__(child=serializers.DictField(), required=False, write_only=True, **kw)

    def to_internal_value(self, data):
        data = super().to_internal_value(data)
        codes = set(Language.objects.values_list("code", flat=True)) - {DEFAULT}
        out = {}
        for code, values in data.items():
            if code not in codes:
                raise serializers.ValidationError(f"Unknown language: {code}")
            out[code] = {k: values[k] for k in self.allowed if k in values}
        return out


def read_translations(obj, fields):
    return {t.language.code: {f: getattr(t, f) for f in fields} for t in obj.translations.all()}


LIST_FIELDS = {"outcomes", "ideas", "quiz_options"}


def write_translations(model, owner_field, owner, data, fields):
    langs = {lang.code: lang for lang in Language.objects.exclude(code=DEFAULT)}
    for code, values in (data or {}).items():
        empty = all(v in ("", None, []) for v in values.values())
        if empty:
            model.objects.filter(**{owner_field: owner, "language": langs[code]}).delete()
        else:
            model.objects.update_or_create(**{owner_field: owner, "language": langs[code]}, defaults={f: values.get(f, [] if f in LIST_FIELDS else "") for f in fields})


class LessonCms(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    translations = Translations(["title", "meta"])
    video = SlugRef(Video, required=False, allow_null=True)
    note = SlugRef(Note, required=False, allow_null=True)
    exercise = SlugRef(ExerciseSet, required=False, allow_null=True)
    # The lesson to finish first. Checked against the whole course once it is saved (see _save_modules).
    required_lesson = serializers.PrimaryKeyRelatedField(queryset=Lesson.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Lesson
        fields = ["id", "title", "type", "meta", "video", "note", "exercise", "available_from", "required_lesson", "required_min_score", "translations"]
        extra_kwargs = {"title": {"error_messages": ENGLISH_REQUIRED}, "required_min_score": {"min_value": 0, "max_value": 100}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title", "meta"])}


class ModuleCms(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    lessons = LessonCms(many=True, required=False)
    translations = Translations(["title"])

    class Meta:
        model = Module
        fields = ["id", "title", "available_from", "lessons", "translations"]
        extra_kwargs = {"title": {"error_messages": ENGLISH_REQUIRED}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title"])}


class CourseCms(serializers.ModelSerializer):
    modules = ModuleCms(many=True, required=False)
    stats = serializers.SerializerMethodField()
    remove_cover = serializers.BooleanField(write_only=True, required=False)
    translations = Translations(["title", "tag", "outcomes", "ideas"])
    languages = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = [
            "id", "slug", "title", "tag", "level", "hours", "cover", "remove_cover", "outcomes", "ideas",
            "code_file", "code_lines", "unlock_mode", "is_published", "order", "modules", "stats", "updated", "translations", "languages",
        ]
        read_only_fields = ["updated"]
        extra_kwargs = {"title": {"error_messages": ENGLISH_REQUIRED}, "tag": {"error_messages": ENGLISH_REQUIRED}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title", "tag", "outcomes", "ideas"])}

    def get_languages(self, c):
        """How much of the course each language covers: course title + every section and lesson title."""
        texts = [c] + [m for m in c.modules.all()] + [lesson for m in c.modules.all() for lesson in m.lessons.all()]
        out = {}
        for lang in Language.objects.filter(is_active=True).exclude(code=DEFAULT):
            done = sum(1 for o in texts if any(t.language_id == lang.id and t.title for t in o.translations.all()))
            out[lang.code] = {"done": done, "total": len(texts)}
        return out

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
            for k in ("modules", "outcomes", "ideas", "code_lines", "translations"):
                if isinstance(data.get(k), str):
                    data[k] = json.loads(data[k] or "[]")
            for k in ("is_published", "remove_cover"):
                if isinstance(data.get(k), str):
                    data[k] = data[k].lower() in ("1", "true", "on")
        return super().to_internal_value(data)

    @transaction.atomic
    def create(self, validated):
        modules = validated.pop("modules", [])
        translations = validated.pop("translations", {})
        validated.pop("remove_cover", None)
        course = super().create(validated)
        write_translations(CourseTranslation, "course", course, translations, ["title", "tag", "outcomes", "ideas"])
        self._save_modules(course, modules)
        return course

    @transaction.atomic
    def update(self, course, validated):
        modules = validated.pop("modules", None)
        translations = validated.pop("translations", None)
        if validated.pop("remove_cover", False):
            course.cover.delete(save=False)
            course.cover = ""
        course = super().update(course, validated)
        if translations is not None:
            write_translations(CourseTranslation, "course", course, translations, ["title", "tag", "outcomes", "ideas"])
        if modules is not None:
            self._save_modules(course, modules)
        return course

    def _save_modules(self, course, modules):
        """Update modules/lessons in place (keeps learner progress), add new ones, drop missing ones."""
        before = set(Lesson.objects.filter(module__course=course).values_list("id", flat=True))
        keep_modules = []
        wants: dict[int, Lesson | None] = {}  # lesson id -> the lesson it needs first, applied once every lesson exists
        scored: set[int] = set()  # lessons this save gave a minimum score
        for mi, m in enumerate(modules):
            lessons = m.pop("lessons", [])
            m_tr = m.pop("translations", None)
            mod = course.modules.filter(id=m.get("id")).first() if m.get("id") else None
            if mod:
                mod.title, mod.order = m["title"], mi
                if "available_from" in m:
                    mod.available_from = m["available_from"]
                mod.save()
            else:
                mod = Module.objects.create(course=course, title=m["title"], order=mi, available_from=m.get("available_from"))
            keep_modules.append(mod.id)
            if m_tr is not None:
                write_translations(ModuleTranslation, "module", mod, m_tr, ["title"])
            keep_lessons = []
            for li, l in enumerate(lessons):
                lid = l.pop("id", None)
                l_tr = l.pop("translations", None)
                needs = l.pop("required_lesson", "keep")
                les = Lesson.objects.filter(id=lid, module__course=course).first() if lid else None
                if les:
                    for k, v in l.items():
                        setattr(les, k, v)
                    les.module, les.order = mod, li
                    les.save()
                else:
                    les = Lesson.objects.create(module=mod, order=li, **l)
                keep_lessons.append(les.id)
                if needs != "keep":
                    wants[les.id] = needs
                if les.required_min_score is not None and "required_min_score" in l:
                    scored.add(les.id)
                if l_tr is not None:
                    write_translations(LessonTranslation, "lesson", les, l_tr, ["title", "meta"])
            mod.lessons.exclude(id__in=keep_lessons).delete()
        course.modules.exclude(id__in=keep_modules).delete()
        removed = before - set(Lesson.objects.filter(module__course=course).values_list("id", flat=True))
        self._save_prerequisites(course, wants, scored, removed)

    @staticmethod
    def _save_prerequisites(course, wants, scored, removed):
        """Apply "finish this lesson first" once every lesson is saved, then check the rules make sense."""
        lessons = {l.id: l for l in Lesson.objects.filter(module__course=course)}
        for lesson_id, needed in wants.items():
            lesson = lessons.get(lesson_id)
            if lesson is None:
                continue
            if needed is not None and needed.id in removed:
                needed = None  # it was deleted in this same save, so the rule goes with it
            if needed is not None and needed.id == lesson.id:
                raise serializers.ValidationError({"modules": f"“{lesson.title}” can't need itself."})
            if needed is not None and needed.id not in lessons:
                raise serializers.ValidationError({"modules": f"“{lesson.title}” needs a lesson that isn't in this course. Pick one from this course."})
            lesson.required_lesson = needed
            lesson.save(update_fields=["required_lesson"])
        for lesson in lessons.values():
            if lesson.required_min_score is not None and lesson.required_lesson_id is None:
                if lesson.id in scored:
                    raise serializers.ValidationError({"modules": f"“{lesson.title}” has a minimum score but no lesson to score on. Pick the lesson it needs first."})
                # Left over from a lesson that was deleted: the score no longer means anything.
                lesson.required_min_score = None
                lesson.save(update_fields=["required_min_score"])
            seen, step = {lesson.id}, lesson.required_lesson_id
            while step:
                if step in seen:
                    raise serializers.ValidationError({"modules": f"“{lesson.title}” is part of a loop: these lessons wait for each other, so none could open."})
                seen.add(step)
                step = lessons[step].required_lesson_id if step in lessons else None


# ---------- reels ----------

REEL_TEXT = ["topic", "title", "description", "video_url", "quiz_question", "quiz_options", "quiz_why"]
VIDEO_TEXT = ["title", "video_url"]


class TranslatedCms:
    """Read and write {"ta": {...}} translation rows next to the English fields."""

    tr_model = None
    tr_owner = ""
    tr_fields: list = []

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, self.tr_fields)}

    def create(self, validated):
        translations = validated.pop("translations", {})
        obj = super().create(validated)
        write_translations(self.tr_model, self.tr_owner, obj, translations, self.tr_fields)
        return obj

    def update(self, obj, validated):
        translations = validated.pop("translations", None)
        obj = super().update(obj, validated)
        if translations is not None:
            write_translations(self.tr_model, self.tr_owner, obj, translations, self.tr_fields)
        return obj


class ReelCms(TranslatedCms, serializers.ModelSerializer):
    tr_model, tr_owner, tr_fields = ReelTranslation, "reel", REEL_TEXT
    translations = Translations(REEL_TEXT)
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    cover = serializers.SerializerMethodField()
    stats = serializers.SerializerMethodField()

    class Meta:
        model = Reel
        fields = [
            "id", "slug", "course", "course_title", "cover", "topic", "title", "description", "duration", "video_url",
            "quiz_question", "quiz_options", "quiz_answer", "quiz_why", "is_published", "stats", "created", "translations",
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
            "views": getattr(r, "n_views", 0),
            "completed": getattr(r, "n_completed", 0),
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
    questions = QuestionCms(many=True, required=False)
    stats = serializers.SerializerMethodField()
    bundle = serializers.SerializerMethodField()

    class Meta:
        model = ExerciseSet
        fields = ["id", "slug", "title", "type", "meta", "xp", "course", "is_published", "order", "questions", "stats", "bundle", "updated"]
        read_only_fields = ["updated"]

    def get_bundle(self, e):
        from bundles.links import bundle_info

        return bundle_info(getattr(e, "bundle", None), self.context.get("request")) if e.type == "web" else None

    def get_stats(self, e):
        avg = getattr(e, "avg_pct", None)
        return {
            "attempts": getattr(e, "n_attempts", 0),
            "learners": getattr(e, "n_learners", 0),
            "avg_score": round(avg) if avg is not None else None,
        }

    def validate(self, data):
        kind = data.get("type", getattr(self.instance, "type", "quiz"))
        if kind == "web":
            data["questions"] = []  # an Interactive activity is its own files, no questions
        elif "questions" in data or not self.instance:
            if not data.get("questions"):
                raise serializers.ValidationError({"questions": "Add at least one question."})
        return data

    @transaction.atomic
    def create(self, validated):
        qs = validated.pop("questions", [])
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

class VideoCms(TranslatedCms, serializers.ModelSerializer):
    tr_model, tr_owner, tr_fields = VideoTranslation, "video", VIDEO_TEXT
    translations = Translations(VIDEO_TEXT)
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    views = serializers.IntegerField(source="n_views", read_only=True, default=0)
    completed = serializers.IntegerField(source="n_completed", read_only=True, default=0)

    class Meta:
        model = Video
        fields = ["id", "slug", "course", "course_title", "title", "duration", "video_url", "is_published", "order", "views", "completed", "translations"]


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
    user_phone = serializers.SerializerMethodField()
    reel_slug = serializers.CharField(source="reel.slug", read_only=True)
    reel_title = serializers.CharField(source="reel.title", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "text", "is_hidden", "created", "user_name", "user_phone", "reel_slug", "reel_title"]
        read_only_fields = ["text", "created"]

    def get_user_name(self, c):
        return c.user.name or f"Learner {c.user.phone[-4:]}"

    def get_user_phone(self, c):
        return f"******{c.user.phone[-4:]}"


class LearnerCms(serializers.ModelSerializer):
    likes = serializers.IntegerField(source="n_likes", read_only=True, default=0)
    comments = serializers.IntegerField(source="n_comments", read_only=True, default=0)
    attempts = serializers.IntegerField(source="n_attempts", read_only=True, default=0)

    class Meta:
        model = User
        fields = ["id", "phone", "name", "stage", "interests", "xp", "streak", "last_active", "date_joined", "is_active", "is_demo", "likes", "comments", "attempts"]
        read_only_fields = [f for f in fields if f != "is_active"]


# ---------- flags, languages, audit ----------

class FlagCms(serializers.ModelSerializer):
    class Meta:
        model = FeatureFlag
        fields = ["id", "key", "name", "description", "enabled", "audience", "rollout", "platforms", "min_app_version", "testers", "updated"]
        read_only_fields = ["updated"]

    def validate_rollout(self, v):
        if not 0 <= v <= 100:
            raise serializers.ValidationError("Use 0 to 100.")
        return v

    def validate_platforms(self, v):
        bad = [p for p in v if p not in FeatureFlag.PLATFORMS]
        if bad:
            raise serializers.ValidationError(f"Unknown platform: {', '.join(bad)}")
        return v

    def validate_testers(self, v):
        import re

        clean = []
        for p in v:
            digits = re.sub(r"\D", "", str(p))[-10:]
            if not re.fullmatch(r"[6-9]\d{9}", digits):
                raise serializers.ValidationError(f"Not a valid mobile number: {p}")
            clean.append(digits)
        return clean


class LanguageCms(serializers.ModelSerializer):
    default = serializers.BooleanField(source="is_default", read_only=True)

    class Meta:
        model = Language
        fields = ["id", "code", "name", "native_name", "is_active", "order", "default"]

    def validate(self, data):
        code = data.get("code", getattr(self.instance, "code", ""))
        if code == DEFAULT and data.get("is_active") is False:
            raise serializers.ValidationError("English is required and can't be turned off.")
        if self.instance and "code" in data and data["code"] != self.instance.code:
            raise serializers.ValidationError("A language code can't change once created.")
        return data


class AuthEventCms(serializers.ModelSerializer):
    label = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = AuthEvent
        fields = ["id", "kind", "label", "who", "ip", "user_agent", "detail", "created"]
