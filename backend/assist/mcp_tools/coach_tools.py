"""Form-coach tools: advice on a form before it is saved, and everything a course still needs.

Both only read. They run the same rules as the CMS editor box (cms/coach.py, cms/quality.py), so an AI client and a
teacher see the same advice. Off until the `form_coach` flag is on.
"""

import uuid

from cms import coach, quality
from content.models import Course

from .base import ITEM, Tool, ToolError, obj, ref_arg

OFF = "The form coach is switched off. An admin can turn on the “form_coach” flag under Feature flags."
EDITOR = {"course": "/courses", "section": "/sections", "activity": "/activities", "reel": "/reels"}


def _on():
    from cms.coach_views import enabled

    if not enabled():
        raise ToolError(OFF)


def coach_check_form(args, user):
    _on()
    form, uid = args.get("type"), args.get("uid")
    if uid:
        try:
            uid = uuid.UUID(str(uid))
        except ValueError:
            raise ToolError("uid isn't a valid uid.") from None
    try:
        return coach.check(form, args.get("draft"), uid)
    except ValueError as e:
        raise ToolError(str(e)) from None


def coach_pending_course(args, user):
    _on()
    ref = ref_arg(args, "course")
    if ref.kind != "course":
        raise ToolError("course: give a course, as course:uid.")
    course = Course.objects.filter(uid=ref.uid).first()
    if course is None:
        raise ToolError("No course has that id.")
    items = quality.report(course)
    for i in items:
        i["fix_url"] = f"{EDITOR[i['kind']]}/{i['uid']}/edit"
    return {"summary": quality.summary(items), "must": [i for i in items if i["severity"] == "must"][:100], "should": [i for i in items if i["severity"] == "should"][:100]}


TOOLS = {
    "coach_check_form": Tool(
        False,
        "Advice on one form before it is saved: what is missing (must, should), what looks like noise (test text, duplicates, learner data) and what to connect it to. Send the form's values as draft; add uid for a saved item to also get its dead ends.",
        obj({"type": {"type": "string", "enum": list(coach.FORMS)}, "draft": {"type": "object"}, "uid": {"type": "string"}}, ["type", "draft"]),
        coach_check_form,
    ),
    "coach_pending_course": Tool(False, "Everything a course still needs, with the CMS page that fixes each: the course, its sections and activities, and its reels.", obj({"course": {**ITEM, "description": "course:uid"}}, ["course"]), coach_pending_course),
}
