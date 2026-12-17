"""Tools that write only into the review queue: propose, flag, accept and reject. Nothing here publishes or deletes."""

from .. import schemas, service
from ..models import Suggestion
from .base import ITEM, Tool, ToolError, obj, ref_arg


def _propose(kind, ref, payload, user):
    try:
        return service.propose(kind, ref, payload, user)
    except schemas.Invalid as e:
        raise ToolError(str(e)) from None


def _on_item(kind, field):
    def run(args, user):
        ref = ref_arg(args)
        payload = args.get(field) if kind == "metadata" else {field: args.get(field)}
        return {"suggestion": service.suggestion_out(_propose(kind, ref, payload, user))}

    return run


def propose_path(args, user):
    return {"suggestion": service.suggestion_out(_propose("path", None, {k: args.get(k) for k in ("title", "description", "steps")}, user))}


def _decide(accept: bool):
    def run(args, user):
        s = Suggestion.objects.filter(pk=args.get("id")).first()
        if s is None:
            raise ToolError("No suggestion has that id.")
        try:
            s = service.accept(s, user, args.get("payload")) if accept else service.reject(s, user)
        except schemas.Invalid as e:
            raise ToolError(str(e)) from None
        return {"suggestion": service.suggestion_out(s)}

    return run


TOOLS = {
    "propose_metadata": Tool(True, "Propose subject, topic, tags, objectives, difficulty and minutes for an item.", obj({"item": ITEM, "metadata": schemas.JSON_SCHEMAS["metadata"]}, ["item", "metadata"]), _on_item("metadata", "metadata")),
    "propose_links": Tool(True, "Propose up to 5 next-step links from an item.", obj({"item": ITEM, "links": schemas.JSON_SCHEMAS["links"]["properties"]["links"]}, ["item", "links"]), _on_item("links", "links")),
    "propose_path": Tool(True, "Propose a learning path (accepted as an unpublished draft).", obj({"title": {"type": "string"}, "description": {"type": "string"}, "steps": schemas.JSON_SCHEMAS["path"]["properties"]["steps"]}, ["title", "steps"]), propose_path),
    "flag_duplicate": Tool(True, "Flag items that look like duplicates of an item (a warning; nothing is merged).", obj({"item": ITEM, "duplicates": schemas.JSON_SCHEMAS["duplicate"]["properties"]["duplicates"]}, ["item", "duplicates"]), _on_item("duplicate", "duplicates")),
    "accept_suggestion": Tool(True, "Accept a pending suggestion, optionally with an edited payload.", obj({"id": {"type": "integer"}, "payload": {"type": "object"}}, ["id"]), _decide(True)),
    "reject_suggestion": Tool(True, "Reject a pending suggestion. Writes nothing.", obj({"id": {"type": "integer"}}, ["id"]), _decide(False)),
}
