"""Tools that build content as drafts: video, quiz, section and course. See drafts.py for the rules they all follow."""

from django.db import transaction
from django.db.models import Max, Q

from cms import coach, quality
from cms.serializers import ActivityCms, CourseCms, SectionCms
from content.models import Activity, Course, CourseSection, Module, SectionActivity
from django.utils.dateparse import parse_datetime

from .base import ITEM, Tool, ToolError, obj, ref_arg
from .drafts import DRY_RUN, is_dry, limit_writes, need_draft, parse_uid, preview, request_of, validated

TRANSLATIONS = {"type": "object", "description": "Optional other languages: {language code: {title: ...}}. English is the main title."}
QUESTION = {
    "type": "object",
    "properties": {
        "kind": {"type": "string", "enum": ["mcq", "fill", "tf"]},
        "prompt": {"type": "string", "maxLength": 200},
        "options": {"type": "array", "items": {"type": "string"}, "minItems": 2},
        "answer": {"type": "integer", "description": "Index of the right option, starting at 0"},
        "why": {"type": "string", "maxLength": 200, "description": "Shown after a wrong answer"},
    },
    "required": ["prompt", "options", "answer"],
}


def _activity(args, key, kind=None):
    ref = ref_arg(args, key)
    if ref.kind != "activity":
        raise ToolError(f"{key}: give an activity, as activity:uid.")
    row = Activity.objects.filter(uid=ref.uid).first()
    if row is None:
        raise ToolError(f"{key}: no activity has that id.")
    if kind and row.type != kind:
        raise ToolError(f"{key}: that is a {row.type} activity, not a {kind}.")
    return row


def _course(args, key="course"):
    ref = ref_arg(args, key)
    if ref.kind != "course":
        raise ToolError(f"{key}: give a course, as course:uid.")
    row = Course.objects.filter(uid=ref.uid).first()
    if row is None:
        raise ToolError(f"{key}: no course has that id.")
    return row


def _section(args, key="section"):
    row = Module.objects.filter(uid=parse_uid(args.get(key), key)).first()
    if row is None:
        raise ToolError(f"{key}: no section has that uid.")
    return row


def _need_section_draft(section):
    """A section has no published flag of its own: it is live when a published course holds it."""
    if section.module_courses.filter(course__is_published=True).exists():
        raise ToolError("This section is in a published course, so a tool won't change it. Edit it in the CMS.")


def _out(a):
    return {"item": f"activity:{a.uid}", "id": a.id, "title": a.title, "type": a.type, "is_published": a.is_published, "edit_url": f"/activities/{a.uid}/edit"}


def _save_activity(args, user, data, advice_draft):
    """Validate through the CMS serializer, then preview or save a new draft activity."""
    s = validated(ActivityCms(data={**data, "is_published": False}, context={"request": request_of(user)}))
    advice = coach.check({"video": "video", "quiz": "quiz"}[data["type"]], advice_draft)
    if is_dry(args):
        return preview({"type": data["type"], "title": data["title"], "is_published": False}, "A draft " + data["type"], advice)
    limit_writes(user)
    a = s.save(created_by=user, updated_by=user)
    return {"created": _out(a), "advice": advice}


def video_create_draft(args, user):
    data = {"type": "video", "title": args.get("title", ""), "video": {k: args[k] for k in ("video_url", "duration") if args.get(k)}}
    if args.get("translations"):
        data["translations"] = args["translations"]
    video = data["video"]
    return _save_activity(args, user, data, {"title": data["title"], "video_url": video.get("video_url"), "duration": video.get("duration"), "translations": args.get("translations")})


def video_set_media(args, user):
    a = _activity(args, "video", "video")
    need_draft(a, "video")
    data = {k: args[k] for k in ("video_url", "duration") if args.get(k)}
    if not data:
        raise ToolError("Send video_url and/or duration.")
    s = validated(ActivityCms(a, data={"video": {"duration": a.video.duration, "video_url": a.video.video_url, **data}}, partial=True, context={"request": request_of(user)}))
    if is_dry(args):
        return {"dry_run": True, "would_change": data, "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    return {"updated": _out(s.save(updated_by=user))}


def video_check_media(args, user):
    a = _activity(args, "video", "video")
    url = getattr(getattr(a, "video", None), "video_url", "")
    missing = quality._local_file_missing(url)
    return {"item": f"activity:{a.uid}", "video_url": url, "has_video": bool(url), "file_missing": bool(missing), "duration": getattr(getattr(a, "video", None), "duration", ""), "advice": coach.check("video", {"title": a.title, "video_url": url, "duration": getattr(getattr(a, "video", None), "duration", "")}, a.uid)}


def quiz_create_draft(args, user):
    qs = args.get("questions") or []
    data = {"type": "quiz", "title": args.get("title", ""), "questions": qs}
    if args.get("translations"):
        data["translations"] = args["translations"]
    return _save_activity(args, user, data, {"title": data["title"], "questions": qs, "translations": args.get("translations")})


def quiz_add_questions(args, user):
    a = _activity(args, "quiz", "quiz")
    need_draft(a, "quiz")
    old = [{"kind": q.kind, "prompt": q.prompt, "options": q.options, "answer": q.answer, "why": q.why, "code": q.code, "before": q.before, "after": q.after, "topic": q.topic_id} for q in a.questions.all()]
    new = list(args.get("questions") or [])
    s = validated(ActivityCms(a, data={"questions": old + new}, partial=True, context={"request": request_of(user)}))
    if is_dry(args):
        return {"dry_run": True, "would_add": len(new), "total_after": len(old) + len(new), "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    return {"updated": _out(s.save(updated_by=user)), "questions": len(old) + len(new)}


def quiz_lint(args, user):
    a = _activity(args, "quiz", "quiz")
    qs = [{"prompt": q.prompt, "options": q.options, "answer": q.answer, "why": q.why} for q in a.questions.all()]
    return {"item": f"activity:{a.uid}", **coach.check("quiz", {"title": a.title, "questions": qs}, a.uid)}


def section_create(args, user):
    course = _course(args) if args.get("course") else None
    if course:
        need_draft(course, "course")
    data = {"title": args.get("title", "")}
    if args.get("translations"):
        data["translations"] = args["translations"]
    if course:
        data["course_ids"] = [course.pk]
    s = validated(SectionCms(data=data, context={"request": request_of(user)}))
    advice = coach.check("section", {"title": data["title"], "translations": args.get("translations")})
    if is_dry(args):
        return preview({"title": data["title"], "course": f"course:{course.uid}" if course else None}, "A section", advice)
    limit_writes(user)
    m = s.save()
    return {"created": {"section": str(m.uid), "id": m.id, "title": m.title, "edit_url": f"/sections/{m.uid}/edit"}, "advice": advice}


def section_attach_activity(args, user):
    section, a = _section(args), _activity(args, "activity")
    _need_section_draft(section)
    if SectionActivity.objects.filter(module=section, activity=a).exists():
        raise ToolError("That activity is already in this section.")
    if is_dry(args):
        return {"dry_run": True, "would_attach": f"activity:{a.uid}", "to_section": str(section.uid), "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    last = section.items.aggregate(m=Max("order"))["m"]
    p = SectionActivity.objects.create(module=section, activity=a, order=0 if last is None else last + 1)
    return {"attached": {"placement": str(p.uid), "activity": f"activity:{a.uid}", "section": str(section.uid), "position": p.order}}


def section_set_unlock_rule(args, user):
    section, a = _section(args), _activity(args, "activity")
    _need_section_draft(section)
    p = SectionActivity.objects.filter(module=section, activity=a).first()
    if p is None:
        raise ToolError("That activity isn't in this section. Attach it first.")
    change = {}
    if "available_from" in args:
        when = args["available_from"]
        if when is not None and parse_datetime(str(when)) is None:
            raise ToolError("available_from: use a date and time like 2026-12-31T09:00:00+05:30, or null to open it now.")
        change["available_from"] = parse_datetime(when) if when else None
    if "required_activity" in args:
        need = args["required_activity"]
        if need is None:
            change["required_item"] = None
        else:
            other = _activity({"x": need}, "x")
            # Same rule as the CMS: a lesson in this section, or in any section that shares a course with it.
            courses = section.module_courses.values_list("course_id", flat=True)
            req = SectionActivity.objects.filter(activity=other).filter(Q(module=section) | Q(module__module_courses__course__in=courses)).distinct().first()
            if req is None or req.pk == p.pk:
                raise ToolError("required_activity must be a different activity in this section or in a section of the same course.")
            link, hops = req, 0
            while link is not None and hops < 50:  # a lesson can't need one that needs it back
                if link.required_item_id == p.pk:
                    raise ToolError("That would be a loop: that activity already needs this one.")
                link, hops = link.required_item, hops + 1
            change["required_item"] = req
            change["_quiz"] = other.type == "quiz"
    if "required_min_score" in args:
        score = args["required_min_score"]
        if score is not None and not (isinstance(score, int) and not isinstance(score, bool) and 0 <= score <= 100):
            raise ToolError("required_min_score: a whole number from 0 to 100.")
        change["required_min_score"] = score
    quiz_ok = change.pop("_quiz", None)
    needed = change.get("required_item", p.required_item)
    if change.get("required_min_score") is not None and needed is None:
        raise ToolError("required_min_score needs required_activity: say which activity to score.")
    if change.get("required_min_score") is not None and (quiz_ok is False or (quiz_ok is None and needed is not None and needed.activity.type != "quiz")):
        raise ToolError("A minimum score only works on a quiz.")
    if not change:
        raise ToolError("Send available_from, required_activity and/or required_min_score.")
    if is_dry(args):
        return {"dry_run": True, "would_change": {k: str(v) if v is not None else None for k, v in change.items()}, "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    for k, v in change.items():
        setattr(p, k, v)
    p.save()
    return {"updated": {"placement": str(p.uid), "activity": f"activity:{a.uid}", "section": str(section.uid)}}


def course_get_tree(args, user):
    c = _course(args)
    sections = []
    for link in c.course_sections.select_related("module").prefetch_related("module__items__activity").order_by("order", "id"):
        m = link.module
        sections.append({"section": str(m.uid), "title": m.title, "activities": [{"item": f"activity:{p.activity.uid}", "title": p.activity.title, "type": p.activity.type, "is_published": p.activity.is_published} for p in m.items.all()]})
    return {"course": f"course:{c.uid}", "title": c.title, "is_published": c.is_published, "sections": sections}


def course_create_draft(args, user):
    data = {k: args[k] for k in ("title", "tag", "level", "hours", "outcomes", "unlock_mode", "translations") if k in args}
    s = validated(CourseCms(data={**data, "is_published": False}, context={"request": request_of(user)}))
    advice = coach.check("course", {"title": data.get("title"), "outcomes": data.get("outcomes"), "translations": data.get("translations")})
    if is_dry(args):
        return preview({"title": data.get("title"), "tag": data.get("tag"), "is_published": False}, "A draft course", advice)
    limit_writes(user)
    c = s.save(created_by=user, updated_by=user)
    return {"created": {"course": f"course:{c.uid}", "id": c.id, "title": c.title, "is_published": False, "edit_url": f"/courses/{c.uid}/edit"}, "advice": advice}


def course_update(args, user):
    c = _course(args)
    need_draft(c, "course")
    data = {k: args[k] for k in ("title", "tag", "level", "hours", "outcomes", "unlock_mode", "translations") if k in args}
    if not data:
        raise ToolError("Send at least one field to change.")
    s = validated(CourseCms(c, data=data, partial=True, context={"request": request_of(user)}))
    if is_dry(args):
        return {"dry_run": True, "would_change": data, "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    c = s.save(updated_by=user)
    return {"updated": {"course": f"course:{c.uid}", "title": c.title}}


def course_reorder_sections(args, user):
    c = _course(args)
    need_draft(c, "course")
    wanted = [parse_uid(u, "sections") for u in args.get("sections") or []]
    have = {m.uid: link for link in c.course_sections.select_related("module") for m in [link.module]}
    if set(wanted) != set(have) or len(wanted) != len(have):
        raise ToolError("sections must list every section of the course exactly once. Read course_get_tree first.")
    if is_dry(args):
        return {"dry_run": True, "new_order": [str(u) for u in wanted], "next": "Nothing was saved. Send dry_run false to save."}
    limit_writes(user)
    with transaction.atomic():
        for i, u in enumerate(wanted):
            CourseSection.objects.filter(pk=have[u].pk).update(order=i)
    return {"reordered": [str(u) for u in wanted]}


SECTION = {"type": "string", "description": "The section's uid"}
TOOLS = {
    "video_create_draft": Tool(True, "Create a video as a draft (never published).", obj({"title": {"type": "string", "maxLength": 80}, "video_url": {"type": "string", "description": "https:// link or a /media/ path"}, "duration": {"type": "string", "description": "m:ss"}, "translations": TRANSLATIONS, "dry_run": DRY_RUN}, ["title"]), video_create_draft),
    "video_set_media": Tool(True, "Set the link and length of a draft video.", obj({"video": ITEM, "video_url": {"type": "string"}, "duration": {"type": "string"}, "dry_run": DRY_RUN}, ["video"]), video_set_media),
    "video_check_media": Tool(False, "Does a video have a file, is it on this server, and what advice applies.", obj({"video": ITEM}, ["video"]), video_check_media),
    "quiz_create_draft": Tool(True, "Create a quiz with its questions as a draft.", obj({"title": {"type": "string", "maxLength": 80}, "questions": {"type": "array", "items": QUESTION, "minItems": 1, "maxItems": 100}, "translations": TRANSLATIONS, "dry_run": DRY_RUN}, ["title", "questions"]), quiz_create_draft),
    "quiz_add_questions": Tool(True, "Add questions to a draft quiz.", obj({"quiz": ITEM, "questions": {"type": "array", "items": QUESTION, "minItems": 1, "maxItems": 50}, "dry_run": DRY_RUN}, ["quiz", "questions"]), quiz_add_questions),
    "quiz_lint": Tool(False, "Check a quiz: right answer inside the options, a why on each question, duplicate or blank options, a pattern in the answers.", obj({"quiz": ITEM}, ["quiz"]), quiz_lint),
    "section_create": Tool(True, "Create a section, optionally at the end of a draft course.", obj({"title": {"type": "string", "maxLength": 80}, "course": {**ITEM, "description": "course:uid of a draft course"}, "translations": TRANSLATIONS, "dry_run": DRY_RUN}, ["title"]), section_create),
    "section_attach_activity": Tool(True, "Put an activity at the end of a section that no published course uses.", obj({"section": SECTION, "activity": ITEM, "dry_run": DRY_RUN}, ["section", "activity"]), section_attach_activity),
    "section_set_unlock_rule": Tool(True, "Keep an activity closed until a date, until another activity in the section is finished, or until a quiz score is reached.", obj({"section": SECTION, "activity": ITEM, "available_from": {"type": ["string", "null"]}, "required_activity": {**ITEM, "type": ["string", "null"]}, "required_min_score": {"type": ["integer", "null"], "minimum": 0, "maximum": 100}, "dry_run": DRY_RUN}, ["section", "activity"]), section_set_unlock_rule),
    "course_get_tree": Tool(False, "A course with its sections and the activities in each.", obj({"course": {**ITEM, "description": "course:uid"}}, ["course"]), course_get_tree),
    "course_create_draft": Tool(True, "Create a course as a draft (never published; the cover picture is uploaded in the CMS).", obj({"title": {"type": "string", "maxLength": 80}, "tag": {"type": "string", "maxLength": 40, "description": "Track shown on cards"}, "level": {"type": "string", "enum": [v for v, _ in Course.LEVELS]}, "hours": {"type": "string"}, "outcomes": {"type": "array", "items": {"type": "string"}}, "unlock_mode": {"type": "string", "enum": [v for v, _ in Course.UNLOCK_MODES]}, "translations": TRANSLATIONS, "dry_run": DRY_RUN}, ["title", "tag"]), course_create_draft),
    "course_update": Tool(True, "Change the details of a draft course.", obj({"course": {**ITEM, "description": "course:uid"}, "title": {"type": "string"}, "tag": {"type": "string"}, "level": {"type": "string"}, "hours": {"type": "string"}, "outcomes": {"type": "array", "items": {"type": "string"}}, "unlock_mode": {"type": "string"}, "translations": TRANSLATIONS, "dry_run": DRY_RUN}, ["course"]), course_update),
    "course_reorder_sections": Tool(True, "Set the order of a draft course's sections.", obj({"course": {**ITEM, "description": "course:uid"}, "sections": {"type": "array", "items": SECTION}, "dry_run": DRY_RUN}, ["course", "sections"]), course_reorder_sections),
}
