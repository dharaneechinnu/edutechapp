"""CMS (staff) serializers: full editing plus engagement numbers per item."""

import json
from django.db import transaction
from django.db.models import Max, Q
from rest_framework import serializers

from accounts.models import User
from flags.models import FeatureFlag
from security.models import AuthEvent
from content.models import (
    Activity,
    ActivityNote,
    ActivityTranslation,
    ActivityVideo,
    Course,
    CourseSection,
    CourseTranslation,
    Module,
    ModuleTranslation,
    Notification,
    Question,
    Reel,
    ReelTranslation,
    SectionActivity,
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

def _problem(where: str, activity) -> str | None:
    if activity is None:
        return f"{where} has no activity yet."
    if not activity.is_published:
        return f"{where}, “{activity.title}”, is still a draft."
    return None


def _saved_section_problems(module, index: int) -> list[str]:
    out = []
    for li, item in enumerate(module.items.select_related("activity")):
        found = _problem(f"Section {index + 1}, activity {li + 1}", item.activity)
        if found:
            out.append(found)
    return out


def publish_problems(sections) -> list[str]:
    """What stops this list of sections (as the editor sent them) from going live. A section sent with its
    items is checked as sent; one sent as just an id is checked as saved."""
    out = []
    for mi, m in enumerate(sections):
        if "items" in m:
            for li, item in enumerate(m["items"]):
                found = _problem(f"Section {mi + 1}, activity {li + 1}", item.get("activity"))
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


class SectionItemCms(serializers.ModelSerializer):
    """One activity placed in a section, with its unlock rules. `activity` is the activity's id."""

    id = serializers.IntegerField(required=False)
    activity = serializers.PrimaryKeyRelatedField(queryset=Activity.objects.all())
    # The placement to finish first. Checked once the section is saved (see save_prerequisites).
    required_item = serializers.PrimaryKeyRelatedField(queryset=SectionActivity.objects.all(), required=False, allow_null=True)

    class Meta:
        model = SectionActivity
        fields = ["id", "uid", "activity", "available_from", "required_item", "required_min_score"]
        read_only_fields = ["uid"]
        extra_kwargs = {"required_min_score": {"min_value": 0, "max_value": 100}}

    def to_representation(self, obj):
        a = obj.activity
        # What the editor shows for the row, so it needs no second request.
        return {**super().to_representation(obj), "title": a.title, "type": a.type, "slug": a.slug, "is_published": a.is_published}


class ModuleCms(serializers.ModelSerializer):
    """A section as the course editor sends and receives it. Sent with just an `id` it means "use this existing
    section"; sent with `items` too it also updates that section's activities; sent without an `id` it makes a new one."""

    id = serializers.IntegerField(required=False)
    items = SectionItemCms(many=True, required=False)
    translations = Translations(["title"])
    courses = serializers.SerializerMethodField()

    class Meta:
        model = Module
        fields = ["id", "uid", "title", "available_from", "items", "translations", "courses"]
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


def _sync_items(mod, items, wants, scored):
    """Update a section's activity list in place (keeps learner progress), add new ones, drop the ones not sent."""
    keep = []
    for li, data in enumerate(items):
        data = dict(data)
        iid = data.pop("id", None)
        needs = data.pop("required_item", "keep")
        item = None
        if iid:
            item = SectionActivity.objects.filter(id=iid, module=mod).first()
            if item is None:
                raise serializers.ValidationError({"modules": "An activity in this section was removed by someone else. Reload and try again."})
        if item:
            for k, v in data.items():
                setattr(item, k, v)
            item.order = li
            item.save()
        else:
            item = SectionActivity.objects.create(module=mod, order=li, **data)
        keep.append(item.id)
        if needs != "keep":
            wants[item.id] = needs
        if item.required_min_score is not None and "required_min_score" in data:
            scored.add(item.id)
    mod.items.exclude(id__in=keep).delete()


def sync_section(mod, data, user, wants, scored, removed):
    """Create (mod is None) or update one section from the editor's data. Returns the section."""
    data = dict(data)
    items = data.pop("items", None)
    translations = data.pop("translations", None)
    data.pop("id", None)
    if mod is None:
        mod = Module.objects.create(title=data.get("title", ""), available_from=data.get("available_from"), created_by=user, updated_by=user)
    else:
        if data.get("title"):
            mod.title = data["title"]
        if "available_from" in data:
            mod.available_from = data["available_from"]
        mod.updated_by = user
        mod.save()
    if translations is not None:
        write_translations(ModuleTranslation, "module", mod, translations, ["title"])
    if items is not None:
        before = set(mod.items.values_list("id", flat=True))
        _sync_items(mod, items, wants, scored)
        removed |= before - set(mod.items.values_list("id", flat=True))
    return mod


def save_prerequisites(module_ids, wants, scored, removed):
    """Apply "finish this activity first" once every placement is saved, then check the rules make sense.

    An activity may need another one in its own section, or in a section that shares a course with it."""
    shared_courses = CourseSection.objects.filter(module_id__in=module_ids).values("course_id")
    neighbours = CourseSection.objects.filter(course_id__in=shared_courses).values("module_id")
    items = {i.id: i for i in SectionActivity.objects.select_related("activity").filter(Q(module_id__in=module_ids) | Q(module_id__in=neighbours))}
    for item_id, needed in wants.items():
        item = items.get(item_id)
        if item is None:
            continue
        name = item.activity.title
        if needed is not None and needed.id in removed:
            needed = None  # it was taken out in this same save, so the rule goes with it
        if needed is not None and needed.id == item.id:
            raise serializers.ValidationError({"modules": f"“{name}” can't need itself."})
        if needed is not None and needed.id not in items:
            raise serializers.ValidationError({"modules": f"“{name}” needs an activity that isn't in this course. Pick one from this section or from a section that shares a course with it."})
        item.required_item = needed
        item.save(update_fields=["required_item"])
    for item in items.values():
        name = item.activity.title
        if item.required_min_score is not None and item.required_item_id is None:
            if item.id in scored:
                raise serializers.ValidationError({"modules": f"“{name}” has a minimum score but no quiz to score on. Pick the activity it needs first."})
            # Left over from an activity that was taken out: the score no longer means anything.
            item.required_min_score = None
            item.save(update_fields=["required_min_score"])
        seen, step = {item.id}, item.required_item_id
        while step:
            if step in seen:
                raise serializers.ValidationError({"modules": f"“{name}” is part of a loop: these activities wait for each other, so none could open."})
            seen.add(step)
            step = items[step].required_item_id if step in items else None


class SectionCms(WhoChanged, ModuleCms):
    """A section on its own (the Sections page): its activities, and which courses use it.

    `course_ids` (write only) is the full list of courses the section should be in: it is added at the end of a new
    course and taken out of a course left off the list. Its activities and learner progress stay either way."""

    id = serializers.IntegerField(read_only=True)
    item_count = serializers.SerializerMethodField()
    course_ids = serializers.PrimaryKeyRelatedField(queryset=Course.objects.all(), many=True, write_only=True, required=False)

    def get_item_count(self, m):
        return getattr(m, "item_count", None) if hasattr(m, "item_count") else m.items.count()

    def validate(self, data):
        if self.instance is None and not str(data.get("title", "")).strip():
            raise serializers.ValidationError({"title": "Add the English title."})
        return data

    class Meta(ModuleCms.Meta):
        fields = ["id", "uid", "title", "available_from", "items", "translations", "courses", "course_ids", "item_count", "updated", "created_by_name", "updated_by_name"]
        read_only_fields = ["uid", "updated"]

    def _user(self):
        request = self.context.get("request")
        return getattr(request, "user", None)

    @staticmethod
    def _place(mod, courses):
        """Put the section in exactly these courses: at the end of each new one, out of each one not listed."""
        wanted = {c.id for c in courses}
        CourseSection.objects.filter(module=mod).exclude(course_id__in=wanted).delete()
        have = set(CourseSection.objects.filter(module=mod).values_list("course_id", flat=True))
        for cid in wanted - have:
            last = CourseSection.objects.filter(course_id=cid).aggregate(m=Max("order"))["m"]
            CourseSection.objects.create(course_id=cid, module=mod, order=0 if last is None else last + 1)

    @transaction.atomic
    def create(self, validated):
        courses = validated.pop("course_ids", None)
        wants, scored, removed = {}, set(), set()
        mod = sync_section(None, validated, self._user(), wants, scored, removed)
        if courses is not None:
            self._place(mod, courses)
        save_prerequisites({mod.id}, wants, scored, removed)
        return mod

    @transaction.atomic
    def update(self, mod, validated):
        courses = validated.pop("course_ids", None)
        wants, scored, removed = {}, set(), set()
        mod = sync_section(mod, validated, self._user(), wants, scored, removed)
        if courses is not None:
            self._place(mod, courses)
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
        extra_kwargs = {"slug": {"required": False, "allow_blank": True}, "title": {"error_messages": ENGLISH_REQUIRED}, "tag": {"error_messages": ENGLISH_REQUIRED}}

    def to_representation(self, obj):
        return {**super().to_representation(obj), "translations": read_translations(obj, ["title", "tag", "outcomes", "ideas"])}

    def get_languages(self, c):
        """How much of the course each language covers: course title + every section and activity title."""
        mods = c.ordered_modules()
        texts = [c] + mods + [item.activity for m in mods for item in m.items.all()]
        out = {}
        for lang in Language.objects.filter(is_active=True).exclude(code=DEFAULT):
            done = sum(1 for o in texts if any(t.language_id == lang.id and t.title for t in o.translations.all()))
            out[lang.code] = {"done": done, "total": len(texts)}
        return out

    def get_stats(self, c):
        return {
            "activities": getattr(c, "n_lessons", None),
            "reels": getattr(c, "n_reels", None),
            "likes": getattr(c, "n_likes", None),
            "shares": getattr(c, "n_shares", None),
            "comments": getattr(c, "n_comments", None),
            "learners": getattr(c, "n_learners", None),
        }

    def validate(self, data):
        """Going live needs every activity in the course to be live itself."""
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
        without an id is created, and one sent with `items` has its activity list updated too (for every course that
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
ACTIVITY_TEXT = ["title", "video_url"]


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
        extra_kwargs = {"slug": {"required": False, "allow_blank": True}}  # made from the title when left empty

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
        fields = ["kind", "prompt", "code", "before", "after", "options", "answer", "why", "topic"]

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


class VideoPart(serializers.ModelSerializer):
    class Meta:
        model = ActivityVideo
        fields = ["duration", "video_url"]


class NotePart(serializers.ModelSerializer):
    class Meta:
        model = ActivityNote
        fields = ["kind", "read_time", "tint", "sections", "takeaway", "ai"]


class ActivityCms(WhoChanged, TranslatedCms, serializers.ModelSerializer):
    """Any activity: video, notes, quiz or custom bundle. What only one kind needs comes in its own part:
    `video` {duration, video_url}, `note` {kind, read_time, tint, sections, takeaway, ai}, `questions` (quiz) and
    `custom` {bundle, text, payload}. The kind can't change after the activity is made."""

    tr_model, tr_owner, tr_fields = ActivityTranslation, "activity", ACTIVITY_TEXT
    translations = Translations(ACTIVITY_TEXT)
    course = SlugRef(Course, required=False, allow_null=True)
    course_title = serializers.CharField(source="course.title", read_only=True, default=None)
    questions = QuestionCms(many=True, required=False)
    video = VideoPart(required=False, allow_null=True)
    note = NotePart(required=False, allow_null=True)
    # Custom bundle activities: {"bundle": <catalog id>, "text": {lang: {key: value}}, "payload": {...}}
    custom = serializers.JSONField(required=False, allow_null=True)
    stats = serializers.SerializerMethodField()
    sections = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            "id", "slug", "title", "type", "meta", "xp", "course", "course_title", "is_published", "order",
            "video", "note", "questions", "custom", "translations", "stats", "sections", *AUDIT_FIELDS,
        ]
        read_only_fields = ["updated"]
        extra_kwargs = {"slug": {"required": False, "allow_blank": True}, "title": {"error_messages": ENGLISH_REQUIRED}}  # slug: made from the title

    def to_representation(self, a):
        data = super().to_representation(a)
        data["video"] = VideoPart(a.video).data if a.type == "video" and hasattr(a, "video") else None
        data["note"] = NotePart(a.note).data if a.type == "notes" and hasattr(a, "note") else None
        c = getattr(a, "custom", None) if a.type == "custom" else None
        if c is None:
            data["custom"] = None
        else:
            from bundles.custom import info

            data["custom"] = {"bundle": c.bundle_id, "text": c.text, "payload": c.payload, "game": c.is_game, "leaderboard": c.leaderboard, "bundle_info": info(c.bundle, self.context.get("request"), full=True)}
        return data

    def get_sections(self, a):
        """How many sections use this activity (the list shows it; deleting needs it to be 0)."""
        n = getattr(a, "n_sections", None)
        return n if n is not None else a.placements.count()

    def get_stats(self, a):
        avg = getattr(a, "avg_pct", None)
        return {
            "attempts": getattr(a, "n_attempts", 0),
            "learners": getattr(a, "n_learners", 0),
            "avg_score": round(avg) if avg is not None else None,
            "views": getattr(a, "n_views", 0),
            "completed": getattr(a, "n_completed", 0),
            "reads": getattr(a, "n_reads", 0),
        }

    def validate_custom(self, value):
        from bundles.custom import clean_text
        from bundles.models import CustomBundle

        if value in (None, ""):
            return None
        if not isinstance(value, dict):
            raise serializers.ValidationError("Send {bundle, text, payload, game}.")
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
        out = {"bundle": bundle, "text": clean_text(value.get("text"), "custom"), "payload": payload}
        # "Show in Games". Left out (an older CMS), the saved choice stays as it is.
        if "game" in value:
            if not isinstance(value["game"], bool):
                raise serializers.ValidationError("`game` must be true or false.")
            out["is_game"] = value["game"]
        # "Leaderboard" for this game, the same way.
        if "leaderboard" in value:
            if not isinstance(value["leaderboard"], bool):
                raise serializers.ValidationError("`leaderboard` must be true or false.")
            out["leaderboard"] = value["leaderboard"]
        return out

    def validate(self, data):
        inst = self.instance
        if inst is not None and "type" in data and data["type"] != inst.type:
            raise serializers.ValidationError({"type": "An activity's kind can't change. Make a new activity instead."})
        kind = data.get("type", getattr(inst, "type", None))
        if kind is None:
            raise serializers.ValidationError({"type": "Pick what kind of activity this is."})
        # Keep only the part this kind uses.
        for part, owner in (("video", "video"), ("note", "notes"), ("custom", "custom")):
            if kind != owner:
                data.pop(part, None)
        if kind != "quiz":
            data.pop("questions", None)
        if kind == "video" and inst is None and data.get("video") is None:
            data["video"] = {}
        if kind == "notes" and inst is None and data.get("note") is None:
            data["note"] = {}
        if kind == "custom" and not data.get("custom") and (inst is None or not hasattr(inst, "custom")):
            raise serializers.ValidationError({"custom": "Pick a bundle from the catalog."})
        if kind == "quiz" and ("questions" in data or inst is None) and not data.get("questions"):
            raise serializers.ValidationError({"questions": "Add at least one question."})
        return data

    @staticmethod
    def save_parts(a, video, note, custom, questions):
        from bundles.models import CustomActivity

        if video is not None:
            ActivityVideo.objects.update_or_create(activity=a, defaults=video)
        if note is not None:
            ActivityNote.objects.update_or_create(activity=a, defaults=note)
        if custom:
            CustomActivity.objects.update_or_create(exercise=a, defaults=custom)
        if questions is not None:
            a.questions.all().delete()
            Question.objects.bulk_create([Question(exercise=a, order=i, **q) for i, q in enumerate(questions)])

    @transaction.atomic
    def create(self, validated):
        parts = [validated.pop(k, None) for k in ("video", "note", "custom", "questions")]
        a = super().create(validated)
        self.save_parts(a, *parts)
        return a

    @transaction.atomic
    def update(self, a, validated):
        parts = [validated.pop(k, None) for k in ("video", "note", "custom", "questions")]
        a = super().update(a, validated)
        self.save_parts(a, *parts)
        return a


class NotificationCms(serializers.ModelSerializer):
    reads = serializers.IntegerField(source="n_reads", read_only=True, default=0)

    class Meta:
        model = Notification
        fields = ["id", "uid", "title", "sub", "icon", "link", "is_published", "created", "reads"]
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
