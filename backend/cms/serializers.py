"""CMS (staff) serializers: full editing plus engagement numbers per item."""

import json
from django.db import transaction
from django.db.models import Q
from rest_framework import serializers

from accounts.models import User
from flags.models import FeatureFlag
from security.models import AuthEvent
from content.models import (
    Course,
    CourseSection,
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


AUDIT_FIELDS = ["uid", "updated", "created_by_name", "updated_by_name"]

_POINTER = {"video": "video", "doc": "note", "activity": "exercise"}


def _problem(where: str, title: str, kind: str, target) -> str | None:
    if target is None:
        return f"{where} “{title or 'Untitled'}” doesn't open any {'video' if kind == 'video' else 'note' if kind == 'doc' else 'activity'} yet."
    if not target.is_published:
        return f"{where} “{title or 'Untitled'}” opens “{target.title}”, which is still a draft."
    return None


def _saved_section_problems(module, index: int) -> list[str]:
    out = []
    for li, l in enumerate(module.lessons.select_related("video", "note", "exercise")):
        found = _problem(f"Section {index + 1}, lesson {li + 1}", l.title, l.type, getattr(l, _POINTER.get(l.type, "video")))
        if found:
            out.append(found)
    return out


def publish_problems(sections) -> list[str]:
    """What stops this list of sections (as the editor sent them) from going live. A section sent with its
    lessons is checked as sent; one sent as just an id is checked as saved."""
    out = []
    for mi, m in enumerate(sections):
        if "lessons" in m:
            for li, l in enumerate(m["lessons"]):
                found = _problem(f"Section {mi + 1}, lesson {li + 1}", l.get("title"), l.get("type", "video"), l.get(_POINTER.get(l.get("type", "video"), "video")))
                if found:
                    out.append(found)
        elif m.get("id"):
            saved = Module.objects.filter(id=m["id"]).first()
            if saved:
                out += _saved_section_problems(saved, mi)
    return out


def publish_problems_saved(course) -> list[str]:
    """The same check on a course already in the database (when only the Live switch was flipped)."""
    out = []
    if course is not None:
        for mi, m in enumerate(course.ordered_modules()):
            out += _saved_section_problems(m, mi)
    return out


class WhoChanged(serializers.Serializer):
    """Read-only names of who created and last changed an item, for the editor's details panel."""

    created_by_name = serializers.CharField(source="created_by.name", read_only=True, default=None)
    updated_by_name = serializers.CharField(source="updated_by.name", read_only=True, default=None)


class LessonCms(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    translations = Translations(["title", "meta"])
    video = SlugRef(Video, required=False, allow_null=True)
    note = SlugRef(Note, required=False, allow_null=True)
    exercise = SlugRef(ExerciseSet, required=False, allow_null=True)
    # The lesson to finish first. Checked once the section is saved (see save_prerequisites).
    required_lesson = serializers.PrimaryKeyRelatedField(queryset=Lesson.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Lesson
        fields = ["id", "uid", "title", "type", "meta", "video", "note", "exercise", "available_from", "required_lesson", "required_min_score", "translations"]
        read_only_fields = ["uid"]
        extra_kwargs = {"title": {"error_messages": ENGLISH_REQUIRED}, "required_min_score": {"min_value": 0, "max_value": 100}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title", "meta"])}


class ModuleCms(serializers.ModelSerializer):
    """A section as the course editor sends and receives it. Sent with just an `id` it means "use this existing
    section"; sent with `lessons` too it also updates that section's lessons; sent without an `id` it makes a new one."""

    id = serializers.IntegerField(required=False)
    lessons = LessonCms(many=True, required=False)
    translations = Translations(["title"])
    courses = serializers.SerializerMethodField()

    class Meta:
        model = Module
        fields = ["id", "uid", "title", "available_from", "lessons", "translations", "courses"]
        read_only_fields = ["uid"]
        extra_kwargs = {"title": {"required": False, "error_messages": ENGLISH_REQUIRED}}

    def get_courses(self, m):
        """Every course this section is in, so the editor can warn that a change reaches all of them."""
        return [{"id": p.course_id, "slug": p.course.slug, "title": p.course.title} for p in m.module_courses.all()]

    def validate(self, data):
        if not data.get("id") and not str(data.get("title", "")).strip():
            raise serializers.ValidationError({"title": "Add the English title."})
        return data

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title"])}


def _sync_lessons(mod, lessons, wants, scored):
    """Update a section's lessons in place (keeps learner progress), add new ones, drop the ones not sent."""
    keep = []
    for li, l in enumerate(lessons):
        lid = l.pop("id", None)
        l_tr = l.pop("translations", None)
        needs = l.pop("required_lesson", "keep")
        les = None
        if lid:
            les = Lesson.objects.filter(id=lid, module=mod).first()
            if les is None:
                raise serializers.ValidationError({"modules": "A lesson in this section was removed by someone else. Reload and try again."})
        if les:
            for k, v in l.items():
                setattr(les, k, v)
            les.order = li
            les.save()
        else:
            les = Lesson.objects.create(module=mod, order=li, **l)
        keep.append(les.id)
        if needs != "keep":
            wants[les.id] = needs
        if les.required_min_score is not None and "required_min_score" in l:
            scored.add(les.id)
        if l_tr is not None:
            write_translations(LessonTranslation, "lesson", les, l_tr, ["title", "meta"])
    mod.lessons.exclude(id__in=keep).delete()


def sync_section(mod, item, user, wants, scored, removed):
    """Create (mod is None) or update one section from the editor's data. Returns the section."""
    item = dict(item)
    lessons = item.pop("lessons", None)
    translations = item.pop("translations", None)
    item.pop("id", None)
    if mod is None:
        mod = Module.objects.create(title=item.get("title", ""), available_from=item.get("available_from"), created_by=user, updated_by=user)
    else:
        if item.get("title"):
            mod.title = item["title"]
        if "available_from" in item:
            mod.available_from = item["available_from"]
        mod.updated_by = user
        mod.save()
    if translations is not None:
        write_translations(ModuleTranslation, "module", mod, translations, ["title"])
    if lessons is not None:
        before = set(mod.lessons.values_list("id", flat=True))
        _sync_lessons(mod, lessons, wants, scored)
        removed |= before - set(mod.lessons.values_list("id", flat=True))
    return mod


def save_prerequisites(module_ids, wants, scored, removed):
    """Apply "finish this lesson first" once every lesson is saved, then check the rules make sense.

    A lesson may need another lesson in its own section, or in a section that shares a course with it."""
    shared_courses = CourseSection.objects.filter(module_id__in=module_ids).values("course_id")
    neighbours = CourseSection.objects.filter(course_id__in=shared_courses).values("module_id")
    lessons = {l.id: l for l in Lesson.objects.filter(Q(module_id__in=module_ids) | Q(module_id__in=neighbours))}
    for lesson_id, needed in wants.items():
        lesson = lessons.get(lesson_id)
        if lesson is None:
            continue
        if needed is not None and needed.id in removed:
            needed = None  # it was deleted in this same save, so the rule goes with it
        if needed is not None and needed.id == lesson.id:
            raise serializers.ValidationError({"modules": f"“{lesson.title}” can't need itself."})
        if needed is not None and needed.id not in lessons:
            raise serializers.ValidationError({"modules": f"“{lesson.title}” needs a lesson that isn't in this course. Pick one from this section or from a section that shares a course with it."})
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


class SectionCms(WhoChanged, ModuleCms):
    """A section on its own (the Sections page): its lessons, and which courses use it."""

    id = serializers.IntegerField(read_only=True)
    lesson_count = serializers.SerializerMethodField()

    def get_lesson_count(self, m):
        return getattr(m, "lesson_count", None) if hasattr(m, "lesson_count") else m.lessons.count()

    def validate(self, data):
        if self.instance is None and not str(data.get("title", "")).strip():
            raise serializers.ValidationError({"title": "Add the English title."})
        return data

    class Meta(ModuleCms.Meta):
        fields = ["id", "uid", "title", "available_from", "lessons", "translations", "courses", "lesson_count", "updated", "created_by_name", "updated_by_name"]
        read_only_fields = ["uid", "updated"]

    def _user(self):
        request = self.context.get("request")
        return getattr(request, "user", None)

    @transaction.atomic
    def create(self, validated):
        wants, scored, removed = {}, set(), set()
        mod = sync_section(None, validated, self._user(), wants, scored, removed)
        save_prerequisites({mod.id}, wants, scored, removed)
        return mod

    @transaction.atomic
    def update(self, mod, validated):
        wants, scored, removed = {}, set(), set()
        mod = sync_section(mod, validated, self._user(), wants, scored, removed)
        save_prerequisites({mod.id}, wants, scored, removed)
        return mod


class CourseCms(WhoChanged, serializers.ModelSerializer):
    # The course's sections in order. `modules` is what clients send and read; the model calls it ordered_modules.
    modules = ModuleCms(many=True, required=False, source="ordered_modules")
    stats = serializers.SerializerMethodField()
    remove_cover = serializers.BooleanField(write_only=True, required=False)
    translations = Translations(["title", "tag", "outcomes", "ideas"])
    languages = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = [
            "id", "slug", "title", "tag", "level", "hours", "cover", "remove_cover", "outcomes", "ideas",
            "code_file", "code_lines", "unlock_mode", "is_published", "order", "modules", "stats", "translations", "languages", *AUDIT_FIELDS,
        ]
        read_only_fields = ["updated"]
        extra_kwargs = {"title": {"error_messages": ENGLISH_REQUIRED}, "tag": {"error_messages": ENGLISH_REQUIRED}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title", "tag", "outcomes", "ideas"])}

    def get_languages(self, c):
        """How much of the course each language covers: course title + every section and lesson title."""
        mods = c.ordered_modules()
        texts = [c] + mods + [lesson for m in mods for lesson in m.lessons.all()]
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

    def validate(self, data):
        """Going live needs every lesson to open something that learners can see."""
        was_live = bool(self.instance and self.instance.is_published)
        if data.get("is_published") and not was_live:
            problems = publish_problems(data["ordered_modules"]) if "ordered_modules" in data else publish_problems_saved(self.instance)
            if problems:
                more = f" (and {len(problems) - 3} more)" if len(problems) > 3 else ""
                raise serializers.ValidationError({"is_published": "This course can't go live yet. " + " ".join(problems[:3]) + more})
        return data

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
        modules = validated.pop("ordered_modules", [])
        translations = validated.pop("translations", {})
        validated.pop("remove_cover", None)
        course = super().create(validated)
        write_translations(CourseTranslation, "course", course, translations, ["title", "tag", "outcomes", "ideas"])
        self._save_modules(course, modules)
        return course

    @transaction.atomic
    def update(self, course, validated):
        modules = validated.pop("ordered_modules", None)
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

    def _save_modules(self, course, items):
        """Set which sections this course has and their order. A section sent by id is attached as it is, one sent
        without an id is created, and one sent with `lessons` has those lessons updated too (for every course that
        uses it). A section left out is taken out of this course, never deleted."""
        user = getattr(self.context.get("request"), "user", None)
        wants, scored, removed = {}, set(), set()
        attached = []
        for index, item in enumerate(items):
            mod = None
            if item.get("id"):
                mod = Module.objects.filter(id=item["id"]).first()
                if mod is None:
                    raise serializers.ValidationError({"modules": f"Section {index + 1} no longer exists. Reload and try again."})
            mod = sync_section(mod, item, user, wants, scored, removed)
            CourseSection.objects.update_or_create(course=course, module=mod, defaults={"order": index})
            attached.append(mod.id)
        CourseSection.objects.filter(course=course).exclude(module_id__in=attached).delete()
        save_prerequisites(set(attached), wants, scored, removed)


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


class ReelCms(WhoChanged, TranslatedCms, serializers.ModelSerializer):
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
            "quiz_question", "quiz_options", "quiz_answer", "quiz_why", "is_published", "stats", "created", "translations", *AUDIT_FIELDS,
        ]
        read_only_fields = ["created", "updated"]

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


class ExerciseCms(WhoChanged, serializers.ModelSerializer):
    course = SlugRef(Course, required=False, allow_null=True)
    questions = QuestionCms(many=True, required=False)
    stats = serializers.SerializerMethodField()
    bundle = serializers.SerializerMethodField()
    # Custom bundle activities: {"bundle": <catalog id>, "text": {lang: {key: value}}, "payload": {...}}
    custom = serializers.JSONField(required=False, allow_null=True)

    class Meta:
        model = ExerciseSet
        fields = ["id", "slug", "title", "type", "meta", "xp", "course", "is_published", "order", "questions", "stats", "bundle", "custom", *AUDIT_FIELDS]
        read_only_fields = ["updated"]

    def to_representation(self, e):
        data = super().to_representation(e)
        c = getattr(e, "custom", None) if e.type == "custom" else None
        if c is None:
            data["custom"] = None
        else:
            from bundles.custom import info

            data["custom"] = {"bundle": c.bundle_id, "text": c.text, "payload": c.payload, "bundle_info": info(c.bundle, self.context.get("request"), full=True)}
        return data

    def validate_custom(self, value):
        from bundles.custom import clean_text
        from bundles.models import CustomBundle

        if value in (None, ""):
            return None
        if not isinstance(value, dict):
            raise serializers.ValidationError("Send {bundle, text, payload}.")
        bundle = CustomBundle.objects.filter(pk=value.get("bundle")).first() if str(value.get("bundle") or "").isdigit() else None
        if not bundle:
            raise serializers.ValidationError("Pick a bundle from the catalog.")
        payload = value.get("payload") or {}
        if not isinstance(payload, dict):
            raise serializers.ValidationError("The payload must be a JSON object.")
        if len(json.dumps(payload)) > 200_000:
            raise serializers.ValidationError("The payload is too big (over 200 KB). Upload pictures as files in the bundle instead.")
        schema = (bundle.manifest or {}).get("payloadSchema") or {}
        missing = [k for k in schema.get("required") or [] if isinstance(k, str) and k not in payload]
        if missing:
            raise serializers.ValidationError(f"The payload needs: {', '.join(missing)}.")
        return {"bundle": bundle, "text": clean_text(value.get("text"), "custom"), "payload": payload}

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
        inst = self.instance
        # An existing interactive activity can't be shown to learners until its files are uploaded.
        if kind == "web" and inst is not None and data.get("is_published", inst.is_published) and not hasattr(inst, "bundle"):
            raise serializers.ValidationError({"is_published": "Add this activity's files before showing it to learners."})
        if kind == "custom":
            data["questions"] = []  # a custom activity is a catalog bundle plus its text and payload
            if not data.get("custom") and (inst is None or not hasattr(inst, "custom")):
                raise serializers.ValidationError({"custom": "Pick a bundle from the catalog."})
        else:
            data.pop("custom", None)
        if kind == "web":
            data["questions"] = []  # an Interactive activity is its own files, no questions
        elif kind == "custom":
            pass
        elif "questions" in data or not self.instance:
            if not data.get("questions"):
                raise serializers.ValidationError({"questions": "Add at least one question."})
        return data

    @staticmethod
    def save_custom(ex, custom):
        from bundles.models import CustomActivity

        if custom:
            CustomActivity.objects.update_or_create(exercise=ex, defaults=custom)

    @transaction.atomic
    def create(self, validated):
        qs = validated.pop("questions", [])
        custom = validated.pop("custom", None)
        ex = super().create(validated)
        Question.objects.bulk_create([Question(exercise=ex, order=i, **q) for i, q in enumerate(qs)])
        self.save_custom(ex, custom)
        return ex

    @transaction.atomic
    def update(self, ex, validated):
        qs = validated.pop("questions", None)
        custom = validated.pop("custom", None)
        ex = super().update(ex, validated)
        if qs is not None:
            ex.questions.all().delete()
            Question.objects.bulk_create([Question(exercise=ex, order=i, **q) for i, q in enumerate(qs)])
        self.save_custom(ex, custom)
        return ex


# ---------- videos, notes, notifications ----------

class VideoCms(WhoChanged, TranslatedCms, serializers.ModelSerializer):
    tr_model, tr_owner, tr_fields = VideoTranslation, "video", VIDEO_TEXT
    translations = Translations(VIDEO_TEXT)
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    views = serializers.IntegerField(source="n_views", read_only=True, default=0)
    completed = serializers.IntegerField(source="n_completed", read_only=True, default=0)

    class Meta:
        model = Video
        fields = ["id", "slug", "course", "course_title", "title", "duration", "video_url", "is_published", "order", "views", "completed", "translations", *AUDIT_FIELDS]
        read_only_fields = ["updated"]


class NoteCms(WhoChanged, serializers.ModelSerializer):
    course = SlugRef(Course, required=False, allow_null=True)
    reads = serializers.IntegerField(source="n_reads", read_only=True, default=0)

    class Meta:
        model = Note
        fields = ["id", "slug", "course", "title", "kind", "meta", "read_time", "tint", "sections", "takeaway", "ai", "is_published", "order", "reads", *AUDIT_FIELDS]
        read_only_fields = ["updated"]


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
