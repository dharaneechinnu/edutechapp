"""Read-only tools: find content, read one item, see its links, the taxonomy, the quality report and the review queue."""

from learning import refs
from learning.models import ContentLink, ContentMeta
from learning.serializers import links_out
from learning.taxonomy import meta_out

from .. import service
from ..models import Suggestion
from .base import ITEM, Tool, ToolError, obj, ref_arg


def _row(ref):
    row = service.find_row(ref)
    if row is None:
        raise ToolError(f"No {ref.kind} has that id.")
    return row


def search_content(args, user):
    q, kind = str(args.get("q") or "")[:80], args.get("kind")
    out = []
    for k, model in refs.MODELS.items():
        if kind and k != kind:
            continue
        qs = model.objects.filter(title__icontains=q) if q else model.objects.all()
        out += [refs.describe(k, r) for r in qs.order_by("title")[:10]]
    return {"items": out}


def get_content(args, user):
    ref = ref_arg(args)
    row = _row(ref)
    meta = ContentMeta.objects.filter(kind=ref.kind, uid=ref.uid).prefetch_related("tags").first()
    return {"item": refs.describe(ref.kind, row), "text": service.item_text(ref.kind, row), "meta": meta_out(meta, ref.kind, ref.uid)}


def list_links(args, user):
    ref = ref_arg(args)
    return {"links": links_out(ContentLink.objects.filter(source_kind=ref.kind, source_uid=ref.uid)[:50])}


def list_taxonomy(args, user):
    from learning.models import Subject, Tag

    return {
        "subjects": [{"name": s.name, "topics": [{"name": t.name, "subtopics": [c.name for c in t.children.all()]} for t in s.topics.all() if t.parent_id is None]} for s in Subject.objects.prefetch_related("topics__children")],
        "tags": list(Tag.objects.order_by("name").values_list("name", flat=True)[:500]),
    }


def quality_report(args, user):
    from cms import quality

    items = quality.report()
    return {"summary": quality.summary(items), "items": items[:50]}


def list_suggestions(args, user):
    qs = Suggestion.objects.select_related("requested_by", "decided_by")
    status = args.get("status") or "pending"
    if status != "all":
        qs = qs.filter(status=status)
    return {"suggestions": [service.suggestion_out(s) for s in qs[:50]]}


TOOLS = {
    "search_content": Tool(False, "Find courses, activities, reels and paths by title.", obj({"q": {"type": "string", "maxLength": 80}, "kind": {"type": "string", "enum": list(refs.KINDS)}}), search_content),
    "get_content": Tool(False, "One item: what it is, its text (content only) and its subject and tags.", obj({"item": ITEM}, ["item"]), get_content),
    "list_links": Tool(False, "The next-step links from one item.", obj({"item": ITEM}, ["item"]), list_links),
    "list_taxonomy": Tool(False, "Subjects, topics and tags.", obj({}), list_taxonomy),
    "quality_report": Tool(False, "What content still needs (counts, and up to 50 problems).", obj({}), quality_report),
    "list_suggestions": Tool(False, "Suggestions in the review queue.", obj({"status": {"type": "string", "enum": ["pending", "accepted", "edited", "rejected", "failed", "all"]}}), list_suggestions),
}
