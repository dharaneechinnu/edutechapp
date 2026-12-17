"""What each kind of suggestion may contain, and the checks every proposal goes through before it is stored.

Proposals come from an AI model (assist/service.py) or an MCP client (assist/mcp.py), so nothing in them is trusted:
unknown items, relations and taxonomy names are dropped, text is plain and cut to length, and the result is the only
thing that is saved. `JSON_SCHEMAS` describes the same shapes for MCP clients and for the model's instructions.
"""

from content.models import Notification
from learning import refs
from learning.models import ContentLink, ContentMeta, Subject, Topic
from learning.taxonomy import tag_name

MAX_LINKS = 5
MAX_PATH_STEPS = 20
MAX_DUPLICATES = 5


class Invalid(ValueError):
    """The proposal can't be used at all (not an object, or nothing usable left)."""


def text(value, limit: int) -> str:
    """Plain text, one line of spaces, at most `limit` characters. Markup characters are removed, not escaped."""
    if not isinstance(value, str):
        return ""
    return " ".join(value.replace("<", "").replace(">", "").split())[:limit]


def _ref(value, kinds=refs.KINDS):
    try:
        ref = refs.parse(str(value))
    except Exception:  # noqa: BLE001 - any bad reference is simply dropped
        return None
    return ref if ref.kind in kinds else None


def metadata(p: dict, target=None) -> dict:
    out: dict = {}
    if p.get("description"):
        out["description"] = text(p["description"], 300)
    subject = Subject.objects.filter(name__iexact=text(p.get("subject"), 60)).first() if p.get("subject") else None
    if subject:
        out["subject"] = subject.name
        topic = Topic.objects.filter(subject=subject, parent=None, name__iexact=text(p.get("topic"), 60)).first() if p.get("topic") else None
        if topic:
            out["topic"] = topic.name
            sub = Topic.objects.filter(parent=topic, name__iexact=text(p.get("subtopic"), 60)).first() if p.get("subtopic") else None
            if sub:
                out["subtopic"] = sub.name
    tags = []
    for t in p.get("tags") or []:
        name = tag_name(text(t, 40)) if isinstance(t, str) else ""
        if name and name not in tags:
            tags.append(name)
    if tags:
        out["tags"] = tags[:10]
    objectives = [text(o, 120) for o in (p.get("objectives") or []) if isinstance(o, str) and text(o, 120)]
    if objectives:
        out["objectives"] = objectives[:8]
    if p.get("difficulty") in dict(ContentMeta.DIFFICULTY):
        out["difficulty"] = p["difficulty"]
    if isinstance(p.get("minutes"), int) and 1 <= p["minutes"] <= 600:
        out["minutes"] = p["minutes"]
    if not out:
        raise Invalid("No usable subject, tags or details in the proposal.")
    return out


def links(p: dict, target=None) -> dict:
    out, seen = [], set()
    relations = dict(ContentLink.RELATIONS)
    rows = refs.load([(r.kind, r.uid) for r in (_ref(x.get("target")) for x in (p.get("links") or []) if isinstance(x, dict)) if r])
    for x in p.get("links") or []:
        if not isinstance(x, dict):
            continue
        ref = _ref(x.get("target"))
        if not ref or (target and ref.key == target.key) or ref.key in seen or (ref.kind, ref.uid) not in rows:
            continue
        if x.get("relation") not in relations:
            continue
        seen.add(ref.key)
        out.append({"target": str(ref), "relation": x["relation"], "note": text(x.get("note"), 120), "title": rows[(ref.kind, ref.uid)].title})
    if not out:
        raise Invalid("No usable links in the proposal.")
    return {"links": out[:MAX_LINKS]}


def path(p: dict, target=None) -> dict:
    title = text(p.get("title"), 80)
    if not title:
        raise Invalid("A path needs a title.")
    steps, seen = [], set()
    raw = [x for x in (p.get("steps") or []) if isinstance(x, dict)]
    rows = refs.load([(r.kind, r.uid) for r in (_ref(x.get("item"), ("course", "activity", "reel")) for x in raw) if r])
    for x in raw:
        ref = _ref(x.get("item"), ("course", "activity", "reel"))
        row = rows.get((ref.kind, ref.uid)) if ref else None
        if not row or not row.is_published or ref.key in seen:
            continue
        seen.add(ref.key)
        steps.append({"item": str(ref), "required": x.get("required") is not False, "title": row.title})
    if len(steps) < 2:
        raise Invalid("A path needs at least two published items.")
    return {"title": title, "description": text(p.get("description"), 300), "steps": steps[:MAX_PATH_STEPS]}


def duplicate(p: dict, target=None) -> dict:
    out, seen = [], set()
    raw = [x for x in (p.get("duplicates") or []) if isinstance(x, dict)]
    rows = refs.load([(r.kind, r.uid) for r in (_ref(x.get("item")) for x in raw) if r])
    for x in raw:
        ref = _ref(x.get("item"))
        if not ref or (target and ref.key == target.key) or ref.key in seen or (ref.kind, ref.uid) not in rows:
            continue
        seen.add(ref.key)
        out.append({"item": str(ref), "reason": text(x.get("reason"), 160), "title": rows[(ref.kind, ref.uid)].title})
    return {"duplicates": out[:MAX_DUPLICATES]}  # an empty list is a fine answer: no duplicates


ICON_FOR = {"video": "play", "notes": "play", "quiz": "code", "custom": "badge", "reel": "reel", "course": "play", "path": "play"}


def notify(p: dict, target=None) -> dict:
    """A notification about one published item. The link is the item's own app route, never taken from the proposal."""
    from cms.coach import EMAIL, PHONE

    row = refs.MODELS[target.kind].objects.filter(uid=target.uid).first() if target else None
    if row is None:
        raise Invalid("A notification is about one item that exists.")
    if not row.is_published:
        raise Invalid("Only a published item can get a notification: learners couldn't open it.")
    title = text(p.get("title"), 80) or text(f"New: {row.title}", 80)
    sub = text(p.get("sub"), 120)
    if EMAIL.search(title + " " + sub) or PHONE.search(title + " " + sub):
        raise Invalid("A notification must not contain a phone number or email address.")
    icon = p.get("icon") if p.get("icon") in dict(Notification.ICONS) else ICON_FOR.get(getattr(row, "type", None) or target.kind, "play")
    return {"title": title, "sub": sub, "icon": icon, "link": refs.app_route(target.kind, row)}


VALIDATORS = {"metadata": metadata, "links": links, "path": path, "duplicate": duplicate, "notify": notify}


def clean(kind: str, payload, target=None) -> dict:
    if kind not in VALIDATORS:
        raise Invalid(f"Unknown suggestion kind “{kind}”.")
    if not isinstance(payload, dict):
        raise Invalid("The proposal must be a JSON object.")
    return VALIDATORS[kind](payload, target)


_ITEM = {"type": "string", "description": "An item reference, kind:uid (kinds: course, activity, reel, path)"}
JSON_SCHEMAS = {
    "metadata": {
        "type": "object",
        "properties": {
            "description": {"type": "string", "maxLength": 300},
            "subject": {"type": "string", "description": "An existing subject name"},
            "topic": {"type": "string", "description": "An existing topic name in that subject"},
            "subtopic": {"type": "string"},
            "tags": {"type": "array", "items": {"type": "string"}, "maxItems": 10},
            "objectives": {"type": "array", "items": {"type": "string", "maxLength": 120}, "maxItems": 8},
            "difficulty": {"type": "string", "enum": [d for d, _ in ContentMeta.DIFFICULTY]},
            "minutes": {"type": "integer", "minimum": 1, "maximum": 600},
        },
    },
    "links": {
        "type": "object",
        "properties": {
            "links": {
                "type": "array",
                "maxItems": MAX_LINKS,
                "items": {
                    "type": "object",
                    "properties": {"target": _ITEM, "relation": {"type": "string", "enum": [r for r, _ in ContentLink.RELATIONS]}, "note": {"type": "string", "maxLength": 120}},
                    "required": ["target", "relation"],
                },
            }
        },
        "required": ["links"],
    },
    "path": {
        "type": "object",
        "properties": {
            "title": {"type": "string", "maxLength": 80},
            "description": {"type": "string", "maxLength": 300},
            "steps": {"type": "array", "maxItems": MAX_PATH_STEPS, "items": {"type": "object", "properties": {"item": _ITEM, "required": {"type": "boolean"}}, "required": ["item"]}},
        },
        "required": ["title", "steps"],
    },
    "notify": {
        "type": "object",
        "properties": {
            "title": {"type": "string", "maxLength": 80},
            "sub": {"type": "string", "maxLength": 120},
            "icon": {"type": "string", "enum": [i for i, _ in Notification.ICONS]},
        },
    },
    "duplicate": {
        "type": "object",
        "properties": {"duplicates": {"type": "array", "maxItems": MAX_DUPLICATES, "items": {"type": "object", "properties": {"item": _ITEM, "reason": {"type": "string", "maxLength": 160}}, "required": ["item"]}}},
        "required": ["duplicates"],
    },
}
