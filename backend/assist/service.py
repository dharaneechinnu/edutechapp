"""The AI content assistant: ask the configured provider for a proposal, check it, store it for review; apply it on accept.

Any provider set up under AI providers works (Claude or an OpenAI-compatible one): the model is asked for JSON only,
and the answer is validated (assist/schemas.py), with one retry that names what was wrong. The context is content
only (titles, descriptions, notes text, quiz prompts), never anything about learners. Prompts are not stored.
"""

import json
import re

from django.db import transaction
from django.utils import timezone

from ai_providers.client import AIUnavailable, chat
from learning import refs
from content.models import Notification
from learning.models import ContentLink, LearningPath, PathStep, Subject, Topic
from learning.serializers import save_link
from learning.taxonomy import save_meta

from . import candidates, schemas
from .models import Suggestion

CONTEXT_CHARS = 4000
MAX_TOKENS = 1200

INSTRUCTIONS = """You help staff of a learning app (school and college subjects, and coding) organise their content.
You read one item and propose structured data about it. Answer with ONE JSON object and nothing else: no prose, no
code fences. Use only the item references (kind:uid) listed under CANDIDATES, and only the subject and topic names
listed under TAXONOMY. Keep text short, plain and friendly for students. If you are not sure, leave a field out.
Staff will review everything you propose before students see it."""

TASKS = {
    "metadata": "Propose a short description, subject, topic (and subtopic), tags, learning objectives, difficulty and minutes for the ITEM.",
    "links": "Propose up to 5 next steps from the ITEM to CANDIDATES. Relations: next (what to do after), practice (a quiz or exercise on it), related, prerequisite (what to do before), alternative (another way to learn the same thing), advanced (harder follow-up). Add a short note a student would find useful.",
    "path": "Propose a learning path that starts from the ITEM and uses CANDIDATES: a title, a one-sentence description and 3 to 10 steps in a sensible order (the ITEM may be the first step).",
    "duplicate": "List CANDIDATES that teach the same thing as the ITEM so closely that one could replace the other, with a short reason. An empty list is a fine answer.",
}


def find_row(ref):
    """The item, or None when it was deleted (refs.resolve raises for that)."""
    return refs.MODELS[ref.kind].objects.filter(uid=ref.uid).first()


class SuggestFailed(Exception):
    """Shown to staff as is: plain words, no provider details."""


def item_text(kind: str, row) -> str:
    """What the model may read about an item: content only, cut to a few thousand characters."""
    parts = [f"Title: {row.title}"]
    if kind == "course":
        parts += [f"Track: {row.tag}", f"Level: {row.level}"]
        parts += [f"Outcome: {o}" for o in (row.outcomes or [])[:8] if isinstance(o, str)]
    elif kind == "reel":
        parts += [f"Topic: {row.topic}", row.description or "", f"Quick check: {row.quiz_question}" if row.quiz_question else ""]
    elif kind == "activity":
        parts.append(f"Type: {row.type}")
        note = getattr(row, "note", None) if row.type == "notes" else None
        if note:
            for s in (note.sections or [])[:12]:
                if isinstance(s, dict):
                    parts += [str(s.get("heading", "")), str(s.get("text", ""))]
            parts.append(note.takeaway)
        for q in row.questions.all()[:12]:
            parts.append(f"Question: {q.prompt}")  # prompts only; answers and explanations are not needed
    elif kind == "path":
        parts.append(row.description)
    return "\n".join(p for p in parts if p)[:CONTEXT_CHARS]


def taxonomy_text() -> str:
    lines = []
    for s in Subject.objects.prefetch_related("topics__children"):
        topics = [t for t in s.topics.all() if t.parent_id is None]
        lines.append(f"- {s.name}: " + "; ".join(t.name + (f" ({', '.join(c.name for c in t.children.all())})" if t.children.all() else "") for t in topics))
    return "\n".join(lines) or "(no subjects yet: leave subject and topic out)"


def parse_json(text: str):
    """The first JSON object in the answer (models sometimes wrap it in a code fence despite the instructions)."""
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise schemas.Invalid("The answer had no JSON object.")
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError as e:
        raise schemas.Invalid(f"The JSON could not be read ({e.msg}).") from None


def suggest(kind: str, ref: refs.ContentRef, user) -> Suggestion:
    """Ask the provider, validate (one retry), and store a pending Suggestion, or a failed one with the reason."""
    if kind not in TASKS:
        raise SuggestFailed("Unknown suggestion kind.")
    row = find_row(ref)
    if row is None:
        raise SuggestFailed("That item no longer exists.")
    found = candidates.find(ref, row.title)
    context = "\n\n".join(
        [
            f"TASK\n{TASKS[kind]}",
            f"JSON SHAPE\n{json.dumps(schemas.JSON_SCHEMAS[kind])}",
            f"ITEM ({ref})\n{item_text(ref.kind, row)}",
            f"TAXONOMY\n{taxonomy_text()}" if kind == "metadata" else "",
            "CANDIDATES\n" + "\n".join(f"{c['item']} | {c['type']} | {c['title']}" + (f" | topic: {c['topic']}" if c["topic"] else "") for c in found) if kind != "metadata" else "",
        ]
    )
    messages = [{"role": "user", "content": "Return the JSON object now."}]
    s = Suggestion(kind=kind, target_kind=ref.kind, target_uid=ref.uid, requested_by=user, source="cms")
    try:
        for attempt in range(2):
            result = chat([INSTRUCTIONS, context], messages, feature="assist", user=user, max_tokens=MAX_TOKENS)
            s.provider_label, s.model = str(result.provider)[:80], (result.provider.model or "")[:80]
            if result.refused:
                raise SuggestFailed("The AI provider declined this item. Fill the details in by hand.")
            try:
                s.payload = schemas.clean(kind, parse_json(result.text), ref)
                break
            except schemas.Invalid as e:
                if attempt == 1:
                    raise SuggestFailed(f"The AI answer could not be used: {e}") from None
                messages += [{"role": "assistant", "content": result.text[:4000]}, {"role": "user", "content": f"That could not be used: {e} Return only the corrected JSON object."}]
    except AIUnavailable:
        s.status, s.error = "failed", "No AI provider answered. Check AI providers in the CMS, or try again later."
    except SuggestFailed as e:
        s.status, s.error = "failed", str(e)[:120]
    s.save()
    return s


def propose(kind: str, ref: refs.ContentRef | None, payload, user, source="mcp") -> Suggestion:
    """A proposal written by a client (an MCP agent) instead of the server's model. Same checks, same review."""
    if ref is not None and find_row(ref) is None:
        raise schemas.Invalid("That item no longer exists.")
    cleaned = schemas.clean(kind, payload, ref)
    if kind == "notify" and Suggestion.objects.filter(kind="notify", status="pending", target_kind=ref.kind, target_uid=ref.uid).exists():
        raise schemas.Invalid("A notification for this item is already waiting for review.")
    return Suggestion.objects.create(kind=kind, target_kind=ref.kind if ref else "", target_uid=ref.uid if ref else None, payload=cleaned, requested_by=user, source=source)


def _target(s: Suggestion):
    return refs.ContentRef(s.target_kind, s.target_uid) if s.target_kind else None


def accept(s: Suggestion, user, edited=None) -> Suggestion:
    """Write what the suggestion proposes (or the staff member's edited version), marked as coming from AI."""
    if s.status != "pending":
        raise schemas.Invalid("This suggestion has already been decided.")
    target = _target(s)
    payload = schemas.clean(s.kind, edited, target) if edited is not None else s.payload
    with transaction.atomic():
        if target is not None and find_row(target) is None:
            raise schemas.Invalid("The item was deleted, so there is nothing to add this to.")
        s.result = APPLY[s.kind](s, target, payload, user)
        s.edited_payload = payload if edited is not None and payload != s.payload else None
        s.status = "edited" if s.edited_payload is not None else "accepted"
        s.decided_by, s.decided_at = user, timezone.now()
        s.save()
    return s


def reject(s: Suggestion, user) -> Suggestion:
    if s.status != "pending":
        raise schemas.Invalid("This suggestion has already been decided.")
    s.status, s.decided_by, s.decided_at = "rejected", user, timezone.now()
    s.save(update_fields=["status", "decided_by", "decided_at"])
    return s


def _apply_metadata(s, target, p, user):
    d = {k: p[k] for k in ("description", "tags", "objectives", "difficulty", "minutes") if k in p}
    subject = Subject.objects.filter(name=p.get("subject")).first() if p.get("subject") else None
    if subject:
        d["subject"] = subject
        topic = Topic.objects.filter(subject=subject, parent=None, name=p.get("topic")).first() if p.get("topic") else None
        if topic:
            d["topic"] = topic
            sub = Topic.objects.filter(parent=topic, name=p.get("subtopic")).first() if p.get("subtopic") else None
            if sub:
                d["subtopic"] = sub
    save_meta(target, d, user, origin="ai")
    return {"meta": str(target)}


def _apply_links(s, target, p, user):
    made = []
    for x in p["links"]:
        to = refs.parse(x["target"])
        if ContentLink.objects.filter(source_kind=target.kind, source_uid=target.uid, target_kind=to.kind, target_uid=to.uid, relation=x["relation"]).exists():
            continue  # already linked that way: accepting twice changes nothing
        link = save_link({"source": target, "target": to, "relation": x["relation"], "note": x["note"]}, user)
        ContentLink.objects.filter(pk=link.pk).update(origin="ai")
        made.append(link.pk)
    return {"links": made}


def _apply_path(s, target, p, user):
    path = LearningPath.objects.create(title=p["title"], description=p["description"], is_published=False, created_by=user, updated_by=user)
    for i, step in enumerate(p["steps"]):
        ref = refs.parse(step["item"])
        PathStep.objects.create(path=path, kind=ref.kind, uid=ref.uid, order=i, required=step["required"])
    return {"path": path.pk}  # a draft: a person checks it, assigns it and publishes it


def _apply_duplicate(s, target, p, user):
    return {}  # a warning only: nothing is merged or changed


def _apply_notify(s, target, p, user):
    # Never published here: a person turns it on in Notifications when it should reach learners.
    n = Notification.objects.create(title=p["title"], sub=p["sub"], icon=p["icon"], link=p["link"], is_published=False)
    return {"notification": n.pk}


APPLY = {"metadata": _apply_metadata, "links": _apply_links, "path": _apply_path, "duplicate": _apply_duplicate, "notify": _apply_notify}


def suggestion_out(s: Suggestion) -> dict:
    target = None
    if s.target_kind:
        row = find_row(refs.ContentRef(s.target_kind, s.target_uid))
        target = refs.describe(s.target_kind, row) if row else {"kind": s.target_kind, "uid": str(s.target_uid), "missing": True}
    return {
        "id": s.pk,
        "kind": s.kind,
        "target": target,
        "payload": s.payload,
        "edited_payload": s.edited_payload,
        "result": s.result,
        "status": s.status,
        "source": s.source,
        "provider": s.provider_label,
        "error": s.error,
        "requested_by": getattr(s.requested_by, "name", "") or "",
        "decided_by": getattr(s.decided_by, "name", "") or "",
        "created": s.created,
        "decided_at": s.decided_at,
    }
