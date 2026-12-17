"""
Content quality: what a course, section, activity or reel still needs before learners get a good experience.

One table of checks (`CHECKS`). Every problem found is one item with a `check` key from that table, so the CMS
lists, editors and dashboard all read the same words. Severity:

- ``must``: learners see something empty or broken, or can't open it (no video, a quiz they can't get right).
- ``should``: polish that is missing (no length, no "why", a title not translated).

Only published, staff-made content is checked; drafts are listed too (marked) so editors can finish them before
publishing. The report reads the database and the media folder; it never writes. The number of queries does not
grow with the number of items.
"""

from collections import defaultdict
from dataclasses import dataclass

from django.conf import settings
from django.core.files.storage import default_storage
from django.db.models import Prefetch

from content.models import Activity, Course, CourseSection, Module, Question, Reel, SectionActivity
from i18n.models import Language

MUST = "must"
SHOULD = "should"


@dataclass(frozen=True)
class Check:
    severity: str
    message: str


# A key, once released, is never renamed (the CMS filters on it): add a new one instead.
CHECKS: dict[str, Check] = {
    # Course
    "course_cover_missing": Check(MUST, "No cover picture. The app shows an empty box where the course picture goes."),
    "course_no_sections": Check(MUST, "No section learners can see. The course opens empty."),
    "course_outcomes_missing": Check(SHOULD, "No “What you’ll learn” points on the course page."),
    # Section
    "section_empty": Check(MUST, "No published activity in this section. It opens empty."),
    # Activity
    "video_missing": Check(MUST, "No video. Learners open an empty player."),
    "video_file_missing": Check(MUST, "The uploaded video file is missing from the server. Upload it again."),
    "duration_missing": Check(SHOULD, "No length, so learners don’t see how long it takes."),
    "questions_missing": Check(MUST, "No questions. Learners open an empty quiz."),
    "answer_broken": Check(MUST, "A question’s right answer is not one of its options, so nobody can get it right."),
    "why_missing": Check(SHOULD, "A question has no “why”, so a wrong answer gets no explanation."),
    "notes_empty": Check(MUST, "No section with text. Learners open empty notes."),
    "takeaway_missing": Check(SHOULD, "No takeaway line at the end of the notes."),
    "bundle_missing": Check(MUST, "No bundle is chosen, so there is nothing to play."),
    # Connected learning (only while the `connected_learning` flag is switched on)
    "no_next_step": Check(SHOULD, "No next step is linked, so learners get no suggestion after it. Add one under Next steps."),
    # Any
    "not_translated": Check(SHOULD, "The title isn’t translated, so learners in that language see English."),
}


def _item(kind, obj, check, detail="", parent=None):
    c = CHECKS[check]
    return {
        "kind": kind,
        "id": obj.id,
        "uid": str(obj.uid),
        "title": obj.title,
        "is_published": getattr(obj, "is_published", True),
        "check": check,
        "severity": c.severity,
        "message": f"{c.message} {detail}".strip(),
        "parent": parent,
    }


def _local_file_missing(url):
    """True when `url` points at our own media folder and the file isn't there. Outside links can't be checked here."""
    if not url or not url.startswith(settings.MEDIA_URL):
        return False
    return not default_storage.exists(url[len(settings.MEDIA_URL):])


def _missing_languages(obj, languages):
    have = {t.language_id for t in obj.translations.all() if (t.title or "").strip()}
    return [lang.name for lang in languages if lang.id not in have]


def _translation_item(kind, obj, languages, parent=None):
    missing = _missing_languages(obj, languages)
    if missing:
        item = _item(kind, obj, "not_translated", f"Missing: {', '.join(missing)}.", parent)
        item["languages"] = missing  # additive: the staff nudges count gaps per language
        return [item]
    return []


def activity_issues(a, languages):
    out = []
    if a.type == "video":
        video = getattr(a, "video", None)
        url = video.video_url if video else ""
        if not url:
            out.append(_item("activity", a, "video_missing"))
        elif _local_file_missing(url):
            out.append(_item("activity", a, "video_file_missing"))
        if not video or not (video.duration or "").strip() or video.duration == "0:00":
            out.append(_item("activity", a, "duration_missing"))
    elif a.type == "quiz":
        questions = list(a.questions.all())
        if not questions:
            out.append(_item("activity", a, "questions_missing"))
        broken = [i + 1 for i, q in enumerate(questions) if not (0 <= q.answer < len(q.options) and str(q.options[q.answer]).strip())]
        if broken:
            out.append(_item("activity", a, "answer_broken", f"Question {', '.join(map(str, broken))}."))
        no_why = [i + 1 for i, q in enumerate(questions) if not (q.why or "").strip()]
        if no_why:
            out.append(_item("activity", a, "why_missing", f"Question {', '.join(map(str, no_why))}."))
    elif a.type == "notes":
        note = getattr(a, "note", None)
        sections = note.sections if note else []
        if not any(str(s.get("text") or s.get("highlight") or "").strip() for s in sections if isinstance(s, dict)):
            out.append(_item("activity", a, "notes_empty"))
        if not note or not (note.takeaway or "").strip():
            out.append(_item("activity", a, "takeaway_missing"))
    elif a.type == "custom":
        if getattr(a, "custom", None) is None:
            out.append(_item("activity", a, "bundle_missing"))
    return out + _translation_item("activity", a, languages)


def reel_issues(r, languages):
    out = []
    if not r.video_url:
        out.append(_item("reel", r, "video_missing"))
    elif _local_file_missing(r.video_url):
        out.append(_item("reel", r, "video_file_missing"))
    if not (r.duration or "").strip():
        out.append(_item("reel", r, "duration_missing"))
    return out + _translation_item("reel", r, languages)


def _other_languages():
    return list(Language.objects.filter(is_active=True).exclude(code=settings.DEFAULT_CONTENT_LANGUAGE))


def report(course=None):
    """Every problem, grouped by item. `course` (a Course) narrows it to that course, its sections and activities."""
    languages = _other_languages()
    activities = Activity.objects.select_related("video", "note", "custom").prefetch_related(
        Prefetch("questions", queryset=Question.objects.order_by("order", "id")),
        "translations",
    )
    sections = Module.objects.prefetch_related("translations", Prefetch("items", queryset=SectionActivity.objects.select_related("activity")))
    courses = Course.objects.prefetch_related("translations")
    reels = Reel.objects.prefetch_related("translations")
    links = CourseSection.objects.all()
    if course is not None:
        links = links.filter(course=course)
        sections = sections.filter(module_courses__course=course).distinct()
        activities = activities.filter(placements__module__module_courses__course=course).distinct()
        courses = courses.filter(pk=course.pk)
        reels = reels.filter(course=course)

    sections_of = defaultdict(list)
    for link in links:
        sections_of[link.course_id].append(link.module_id)
    section_rows = {m.id: m for m in sections}

    items = []
    for c in courses:
        if not c.cover:
            items.append(_item("course", c, "course_cover_missing"))
        visible = [m for mid in sections_of[c.id] if (m := section_rows.get(mid)) and any(p.activity.is_published for p in m.items.all())]
        if not visible:
            items.append(_item("course", c, "course_no_sections"))
        if not [o for o in (c.outcomes or []) if str(o).strip()]:
            items.append(_item("course", c, "course_outcomes_missing"))
        items += _translation_item("course", c, languages)
    for m in section_rows.values():
        if not any(p.activity.is_published for p in m.items.all()):
            items.append(_item("section", m, "section_empty"))
        items += _translation_item("section", m, languages)
    for a in activities:
        items += activity_issues(a, languages)
    for r in reels:
        items += reel_issues(r, languages)
    items += _next_step_items(courses, activities, reels)
    return items


def _next_step_items(courses, activities, reels):
    """Published items with no outgoing link, while connected learning is switched on (otherwise it is only noise)."""
    from flags.models import FeatureFlag
    from learning.models import ContentLink

    if not FeatureFlag.objects.filter(key="connected_learning", enabled=True).exists():
        return []
    linked = set(ContentLink.objects.values_list("source_kind", "source_uid").distinct())
    out = []
    for kind, rows in (("course", courses), ("activity", activities), ("reel", reels)):
        out += [_item(kind, row, "no_next_step") for row in rows if row.is_published and (kind, row.uid) not in linked]
    return out


def summary(items):
    """Counts the CMS shows on the dashboard and in list tiles: per kind, items with a must / should problem."""
    by_item = defaultdict(set)
    for i in items:
        by_item[(i["kind"], i["id"])].add(i["severity"])
    out = {k: {"must": 0, "should": 0} for k in ("course", "section", "activity", "reel")}
    for (kind, _), severities in by_item.items():
        out[kind]["must" if MUST in severities else "should"] += 1
    return out
