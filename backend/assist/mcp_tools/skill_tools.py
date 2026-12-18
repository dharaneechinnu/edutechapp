"""Skill-pack tools: describe a house recipe, turn a topic into an empty course plan, and check a draft lesson against it.

Everything here is read-only and deterministic (no AI call, nothing saved). The AI client fills the plan in with the
draft tools, a section at a time. See `assist/skill_packs.py` for the recipes.
"""

import re

from content.models import Activity

from .. import skill_packs
from .base import ITEM, Tool, ToolError, obj, ref_arg

PACK = {"type": "string", "enum": sorted(skill_packs.PACKS), "description": "software-developer or soft-skills"}
MAX_VIDEO_MINUTES = 10


def _pack(args):
    p = skill_packs.get(args.get("pack"))
    if not p:
        raise ToolError(f"Unknown pack “{args.get('pack')}”. Use one of: {', '.join(sorted(skill_packs.PACKS))}.")
    return p


def skill_pack_list(args, user):
    return {"packs": [{"pack": k, "title": p["title"], "audience": p["audience"], "tracks": len(p["tracks"]), "missing_tracks": [t["name"] for t in p["tracks"] if not t["in_catalogue"]]} for k, p in skill_packs.PACKS.items()]}


def skill_pack_get(args, user):
    return {"pack": args.get("pack"), **_pack(args)}


def course_plan_from_pack(args, user):
    p = _pack(args)
    topic = (args.get("topic") or "").strip()
    if not topic or len(topic) > 80:
        raise ToolError("topic: give a course title of 1 to 80 characters.")
    level = args.get("level") or p["levels"][0]
    if level not in p["levels"]:
        raise ToolError(f"level: use one of {', '.join(p['levels'])}.")
    count = args.get("sections", 4)
    if not isinstance(count, int) or not 1 <= count <= 8:
        raise ToolError("sections: use a whole number from 1 to 8.")
    end = p["section_end"]
    minutes = 0
    sections = []
    for n in range(1, count + 1):
        lessons = [{"slot": f"{n}.{i}", **step, "title": None} for i, step in enumerate(p["lesson_recipe"], 1)]
        lessons.append({"slot": f"{n}.checkpoint", "type": end["type"], "minutes": end["minutes"], "purpose": end["purpose"], "title": None})
        minutes += sum(x["minutes"] for x in lessons)
        # The gate sits on the first lesson of the next section and needs the previous checkpoint quiz (a score rule needs a quiz).
        rule = {"on_lesson": f"{n}.1", "required_activity": f"{n - 1}.checkpoint", "required_min_score": end["unlock_min_score"]} if n > 1 and end.get("unlock_min_score") else None
        sections.append({"section": n, "title": None, "lessons": lessons, "unlock_rule": rule})
    hours = f"{minutes // 60}h {minutes % 60}m"
    return {
        "course": {"title": topic, "tag": p["tag"], "level": level, "hours": hours, "outcomes": None},
        "sections": sections,
        "course_end": p["course_end"],
        "rules": p["quality_rules"] + p["safety"],
        "limits": p.get("limits", []),
        "next": "Nothing was saved. Fill each title in, then call course_create_draft, section_create, and the video, notes and quiz draft tools with dry_run first. Run lesson_lint on each lesson.",
    }


def _minutes(text):
    m = re.fullmatch(r"(\d+):(\d{2})", text or "")
    return int(m.group(1)) + int(m.group(2)) / 60 if m else None


def lesson_lint(args, user):
    ref = ref_arg(args)
    p = _pack(args)
    if ref.kind != "activity":
        raise ToolError("item: use an activity reference (activity:uid).")
    a = Activity.objects.filter(uid=ref.uid).select_related("video", "note").prefetch_related("questions").first()
    if not a:
        raise ToolError("No such activity.")
    coding = args["pack"] == "software-developer"
    must, should = [], []
    if a.type == "video":
        v = getattr(a, "video", None)
        if not v or not v.video_url:
            must.append("The video has no link yet.")
        elif (_minutes(v.duration) or 0) > MAX_VIDEO_MINUTES:
            should.append(f"The video is over {MAX_VIDEO_MINUTES} minutes. Split it: one idea per lesson.")
    elif a.type == "notes":
        n = getattr(a, "note", None)
        sections = (n.sections if n else None) or []
        if not n or not n.takeaway:
            must.append("The notes have no one-line takeaway.")
        if coding and not any(s.get("code") for s in sections):
            should.append("No code sample in the notes. Add a few lines of code for the idea.")
        if not coding and len(sections) < 2:
            should.append("Add a checklist section and a 'try this today' section.")
    elif a.type == "quiz":
        qs = list(a.questions.all())
        if not qs:
            must.append("The quiz has no questions.")
        for i, q in enumerate(qs, 1):
            if not q.why:
                must.append(f"Question {i} has no reason ('why') for the answer.")
            if not coding and len(q.options) < 3:
                should.append(f"Question {i}: a scenario question needs 3 or more options.")
            if not coding and len(q.prompt) < 40:
                should.append(f"Question {i}: describe the scene in the question, so it is a scenario.")
        if coding and qs and not any(q.code for q in qs):
            should.append("No question shows code. Ask the learner to predict an output or spot a bug.")
    return {"item": f"activity:{a.uid}", "pack": args["pack"], "ok": not must, "must_fix": must, "should_improve": should}


TOOLS = {
    "skill_pack_list": Tool(False, "The content skill packs (software-developer, soft-skills): who each is for and which tracks the catalogue is still missing.", obj({}), skill_pack_list),
    "skill_pack_get": Tool(False, "One skill pack in full: tracks, lesson recipe, quality rules and safety rules.", obj({"pack": PACK}, ["pack"]), skill_pack_get),
    "course_plan_from_pack": Tool(
        False,
        "An empty course plan from a pack: sections, the lesson slots in each, checkpoints, unlock rules and the rules to follow. Saves nothing; fill it with the draft tools.",
        obj({"pack": PACK, "topic": {"type": "string", "maxLength": 80}, "level": {"type": "string", "enum": ["Beginner", "Intermediate", "Advanced"]}, "sections": {"type": "integer", "minimum": 1, "maximum": 8}}, ["pack", "topic"]),
        course_plan_from_pack,
    ),
    "lesson_lint": Tool(False, "Check one draft lesson (video, notes or quiz) against a pack's recipe. Returns must-fix and should-improve lists.", obj({"item": ITEM, "pack": PACK}, ["item", "pack"]), lesson_lint),
}
