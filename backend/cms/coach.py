"""The form coach: what a content form is missing, what looks like noise, and what it should connect to.

Staff (and an AI client) send the form as it is *now*, before saving, and get plain advice back. It never blocks a
save and never writes. Checks are plain rules (no AI call), so they are instant and free.

Four groups, in the order staff should read them:
  must     learners would see something empty or broken
  should   polish that is missing
  noise    data that looks like a mistake: test text, duplicates, a default nobody changed, learner data in content
  connect  a dead end: nothing leads to this item, or nothing follows it (needs a saved item, so it has a uid)

A released check key is never renamed (the CMS may filter on it): add a new one instead. `cms/quality.py` stays the
report over saved content; this file looks at one form, saved or not.
"""

import re

from content.models import Activity, Course, Module, Question, Reel, SectionActivity

FORMS = ("course", "section", "video", "notes", "quiz", "game", "reel", "notification")
GROUPS = ("must", "should", "noise", "connect")
WEIGHT = {"must": 25, "should": 8, "noise": 4, "connect": 3}  # points taken off the score of 100 for each finding
MAX_QUESTIONS = 100
MAX_TEXT = 2000

CHECKS = {
    # must
    "title_missing": ("must", "There is no title."),
    "video_missing": ("must", "No video. Learners would open an empty player."),
    "questions_missing": ("must", "No questions. Learners would open an empty quiz."),
    "answer_broken": ("must", "The right answer is not one of the options, so nobody can get it right."),
    "notes_empty": ("must", "No section has any text. Learners would open empty notes."),
    "bundle_missing": ("must", "No game bundle is chosen, so there is nothing to play."),
    "cover_missing": ("must", "No cover picture. The app shows an empty box."),
    "link_not_route": ("must", "The link must be an app route that starts with /, for example /reels."),
    "learner_data": ("must", "This looks like a phone number or email address. Never put learners' details in content."),
    # should
    "outcomes_missing": ("should", "No “What you’ll learn” points."),
    "duration_missing": ("should", "No length, so learners can't see how long it takes."),
    "why_missing": ("should", "No “why”, so a wrong answer gets no explanation."),
    "takeaway_missing": ("should", "No takeaway line at the end."),
    "description_missing": ("should", "No description."),
    # noise
    "title_placeholder": ("noise", "The title looks like test text. Learners would see it."),
    "title_too_short": ("noise", "The title is very short."),
    "title_duplicate": ("noise", "Another item already has this title."),
    "duration_default": ("noise", "The length is still the default 5:00. Check it against the real file."),
    "description_short": ("noise", "The description is very short."),
    "options_blank": ("noise", "An answer option is empty."),
    "options_duplicate": ("noise", "Two answer options are the same."),
    "prompt_numeric": ("noise", "The question is only a number or symbols."),
    "answer_always_first": ("noise", "Every right answer is the first option, so students can guess the pattern."),
    "translation_same": ("noise", "This translation is identical to the English text."),
    "tags_near_duplicate": ("noise", "Two tags look like the same word."),
    "tags_too_many": ("noise", "More than 10 tags. Keep the ones that help someone find this."),
    # connect
    "not_in_section": ("connect", "Not in any section, so learners can't reach it from a course."),
    "no_next_step": ("connect", "No next step is linked, so learners get no suggestion after it."),
    "questions_no_topic": ("connect", "Some questions have no topic, so a wrong answer can't point to revision."),
}

PLACEHOLDER = re.compile(r"^(test(ing)?|asdf\w*|qwerty\w*|untitled|sample|demo|dummy|foo|bar|abc\w*|xxx+|new (course|section|activity|video|quiz|game|reel|notification))[\s_-]*\d*$", re.I)
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"(?<![\d:.])(?:\+?\d[\s-]?){10,13}(?![\d:.])")
NUMERIC = re.compile(r"^[\d\s.,:;+\-*/=()%$#@!?]*$")


def _s(value, limit=MAX_TEXT) -> str:
    return value.strip()[:limit] if isinstance(value, str) else ""


def _list(value, limit):
    return value[:limit] if isinstance(value, list) else []


def _finding(check, field="", detail=""):
    group, message = CHECKS[check]
    return {"check": check, "group": group, "field": field, "message": f"{message} {detail}".strip()}


def _is_placeholder(title: str) -> bool:
    low = title.lower()
    return bool(PLACEHOLDER.match(low) or "lorem ipsum" in low or re.fullmatch(r"(.)\1{3,}", low) or not any(ch.isalpha() for ch in low))


def _model_for(form):
    return {"course": Course, "section": Module, "reel": Reel}.get(form, Activity)


def _title(form, draft, uid):
    out, title = [], _s(draft.get("title"), 200)
    if not title:
        return [_finding("title_missing", "title")]
    if _is_placeholder(title):
        out.append(_finding("title_placeholder", "title"))
    elif len(title) < 3:
        out.append(_finding("title_too_short", "title"))
    model = _model_for(form)
    same = model.objects.filter(title__iexact=title)
    if uid:
        same = same.exclude(uid=uid)
    if form in ("video", "notes", "quiz", "game"):
        same = same.filter(type="custom" if form == "game" else form)
    if same.exists():
        out.append(_finding("title_duplicate", "title"))
    return out


def _duration(draft):
    duration = _s(draft.get("duration"), 20)
    if not duration or duration == "0:00":
        return [_finding("duration_missing", "duration")]
    if duration == "5:00" and _s(draft.get("video_url")):
        return [_finding("duration_default", "duration")]
    return []


def _questions(draft):
    out, rows = [], [q for q in _list(draft.get("questions"), MAX_QUESTIONS) if isinstance(q, dict)]
    if not rows:
        return [_finding("questions_missing", "questions")]
    broken, no_why, blank, dupes, numeric = [], [], [], [], []
    for n, q in enumerate(rows, 1):
        options = [_s(o, 200) for o in _list(q.get("options"), 12)]
        answer = q.get("answer")
        if not (isinstance(answer, int) and not isinstance(answer, bool) and 0 <= answer < len(options) and options[answer]):
            broken.append(n)
        if not _s(q.get("why")):
            no_why.append(n)
        if any(not o for o in options):
            blank.append(n)
        filled = [o.lower() for o in options if o]
        if len(set(filled)) != len(filled):
            dupes.append(n)
        if NUMERIC.match(_s(q.get("prompt"), 200)):
            numeric.append(n)
    for check, found, field in (("answer_broken", broken, "questions"), ("why_missing", no_why, "questions"), ("options_blank", blank, "questions"), ("options_duplicate", dupes, "questions"), ("prompt_numeric", numeric, "questions")):
        if found:
            out.append(_finding(check, field, f"Question {', '.join(map(str, found))}."))
    answers = [q.get("answer") for q in rows]
    if len(rows) >= 3 and len(set(answers)) == 1 and answers[0] == 0:
        out.append(_finding("answer_always_first", "questions"))
    return out


def _notes(draft):
    sections = [s for s in _list(draft.get("sections"), 50) if isinstance(s, dict)]
    out = []
    if not any(_s(s.get("text")) or _s(s.get("highlight")) for s in sections):
        out.append(_finding("notes_empty", "sections"))
    if not _s(draft.get("takeaway")):
        out.append(_finding("takeaway_missing", "takeaway"))
    return out


def _tags(draft):
    tags = [_s(t, 40) for t in _list(draft.get("tags"), 50) if _s(t, 40)]
    out, seen = [], {}
    for t in tags:
        key = re.sub(r"\d+$", "", re.sub(r"[^\w]", "", t.lower()))
        if key in seen and seen[key].lower() != t.lower():
            out.append(_finding("tags_near_duplicate", "tags", f"“{seen[key]}” and “{t}”."))
        seen.setdefault(key, t)
    if len(tags) > 10:
        out.append(_finding("tags_too_many", "tags"))
    return out


def _translations(draft):
    english = _s(draft.get("title")).lower()
    langs = draft.get("translations")
    if not (english and isinstance(langs, dict)):
        return []
    return [_finding("translation_same", f"translations.{code}", f"({code}).") for code, row in langs.items() if isinstance(row, dict) and _s(row.get("title")).lower() == english]


def _learner_data(draft):
    texts = [_s(draft.get(k)) for k in ("title", "description", "takeaway", "sub", "topic", "meta")]
    texts += [_s(s.get("text")) + " " + _s(s.get("heading")) for s in _list(draft.get("sections"), 50) if isinstance(s, dict)]
    texts += [_s(q.get("prompt")) + " " + _s(q.get("why")) for q in _list(draft.get("questions"), MAX_QUESTIONS) if isinstance(q, dict)]
    return [_finding("learner_data")] if any(EMAIL.search(t) or PHONE.search(t) for t in texts) else []


def _connections(form, uid):
    """Dead ends of a saved item. Off while connected learning is off, like the quality report: otherwise it is noise."""
    from flags.models import FeatureFlag
    from learning.models import ContentLink

    if not uid:
        return []
    kind = {"course": "course", "reel": "reel", "section": None}.get(form, "activity")
    out = []
    if kind == "activity" and not SectionActivity.objects.filter(activity__uid=uid).exists():
        out.append(_finding("not_in_section"))
    if kind and FeatureFlag.objects.filter(key="connected_learning", enabled=True).exists():
        if not ContentLink.objects.filter(source_kind=kind, source_uid=uid).exists():
            out.append(_finding("no_next_step"))
        if form == "quiz" and Question.objects.filter(exercise__uid=uid, topic__isnull=True).exists():
            out.append(_finding("questions_no_topic"))
    return out


def check(form: str, draft, uid=None) -> dict:
    """Advice for one form. `draft` is the form's values as a dict; unknown or malformed values are ignored."""
    if form not in FORMS:
        raise ValueError(f"Unknown form “{form}”. Use one of: {', '.join(FORMS)}.")
    draft = draft if isinstance(draft, dict) else {}
    found = _title(form, draft, uid) + _learner_data(draft) + _translations(draft) + _tags(draft)
    if form == "course":
        if not draft.get("has_cover"):
            found.append(_finding("cover_missing", "cover"))
        if not [o for o in _list(draft.get("outcomes"), 50) if _s(o)]:
            found.append(_finding("outcomes_missing", "outcomes"))
    elif form == "video":
        if not _s(draft.get("video_url")):
            found.append(_finding("video_missing", "video_url"))
        found += _duration(draft)
    elif form == "notes":
        found += _notes(draft)
    elif form == "quiz":
        found += _questions(draft)
    elif form == "game":
        if not draft.get("bundle"):
            found.append(_finding("bundle_missing", "bundle"))
    elif form == "reel":
        if not _s(draft.get("video_url")):
            found.append(_finding("video_missing", "video_url"))
        found += _duration(draft)
        desc = _s(draft.get("description"))
        if not desc:
            found.append(_finding("description_missing", "description"))
        elif len(desc) < 20:
            found.append(_finding("description_short", "description"))
    elif form == "notification":
        link = _s(draft.get("link"), 80)
        if link and not link.startswith("/"):
            found.append(_finding("link_not_route", "link"))
    found += _connections(form, uid)
    out = {g: [f for f in found if f["group"] == g] for g in GROUPS}
    out["score"] = max(0, 100 - sum(WEIGHT[f["group"]] for f in found))
    return out
