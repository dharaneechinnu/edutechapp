"""Tools for the content team's next steps: what is worth doing now, and a notification proposed for a published item.

`notification_suggest` only proposes: the suggestion waits in the review queue, accepting it makes an **unpublished**
notification, and a person turns it on in the CMS. No learner data goes in, and the link is the item's own app route.
"""

from cms import nudges

from .. import schemas, service
from .base import ITEM, Tool, ToolError, obj, ref_arg
from .coach_tools import OFF


def staff_nudges(args, user):
    from cms.coach_views import enabled

    if not enabled():
        raise ToolError(OFF)
    return {"nudges": nudges.staff_nudges()}


def notification_suggest(args, user):
    ref = ref_arg(args)
    try:
        s = service.propose("notify", ref, {k: args.get(k) for k in ("title", "sub", "icon")}, user)
    except schemas.Invalid as e:
        raise ToolError(str(e)) from None
    return {"suggestion": service.suggestion_out(s), "next": "A person accepts it in the review queue; it is then saved unpublished in Notifications."}


TOOLS = {
    "staff_nudges": Tool(False, "What the content team could do next: stale drafts, languages with missing titles, activities in no section, items with no next step, suggestions waiting. Needs the form_coach flag.", obj({}), staff_nudges),
    "notification_suggest": Tool(
        True,
        "Propose a learner notification about one published item. Title up to 80 characters, sub up to 120; leave them out for “New: <title>”. Never include a phone number or email.",
        obj({"item": ITEM, "title": {"type": "string", "maxLength": 80}, "sub": {"type": "string", "maxLength": 120}, "icon": schemas.JSON_SCHEMAS["notify"]["properties"]["icon"]}, ["item"]),
        notification_suggest,
    ),
}
