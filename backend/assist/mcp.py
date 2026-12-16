"""`/mcp/`: a Model Context Protocol server, so MCP clients (Claude Code, Claude Desktop, other agents) can work with
content using the same permissions and review flow as the CMS.

Streamable HTTP transport, JSON-RPC 2.0 over POST: `initialize`, `ping`, `tools/list`, `tools/call` (no streaming,
resources or prompts; a small handler instead of a new dependency). Auth: `Authorization: Bearer <staff access token>`,
the same token the CMS uses. Content viewers get read tools; content admins and up can also propose and decide.

Every write is a pending suggestion that a person reviews, and no tool publishes or deletes anything. The endpoint is
off until the `ai_suggestions` flag is on.
"""

import json

from django.core.cache import cache
from django.db.models import Q
from django.http import HttpResponse, JsonResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework_simplejwt.authentication import JWTAuthentication

from accounts.roles import can
from learning import refs
from learning.models import ContentLink, ContentMeta
from learning.serializers import links_out
from learning.taxonomy import meta_out

from . import schemas, service
from .models import Suggestion
from .views import enabled

VERSIONS = ("2025-06-18", "2025-03-26", "2025-11-25")
PER_MINUTE = 120  # calls per staff member; agents loop, so this keeps a runaway client from flooding the queue
LATEST = "2025-06-18"
SERVER = {"name": "curiomate-cms", "title": "Curiomate CMS", "version": "1.0.0"}
INSTRUCTIONS = (
    "Tools for Curiomate's learning content. Items are referenced as kind:uid (course, activity, reel, path). "
    "Read tools are safe. propose_* tools create suggestions that a staff member reviews in the CMS; nothing reaches "
    "students until it is accepted, and paths stay drafts until a person publishes them."
)

ITEM = {"type": "string", "description": "kind:uid, e.g. activity:3f2c…"}


def _obj(props: dict, required=()):
    return {"type": "object", "properties": props, "required": list(required), "additionalProperties": False}


TOOLS = {
    # name: (needs write, description, input schema)
    "search_content": (False, "Find courses, activities, reels and paths by title.", _obj({"q": {"type": "string", "maxLength": 80}, "kind": {"type": "string", "enum": list(refs.KINDS)}})),
    "get_content": (False, "One item: what it is, its text (content only) and its subject and tags.", _obj({"item": ITEM}, ["item"])),
    "list_links": (False, "The next-step links from one item.", _obj({"item": ITEM}, ["item"])),
    "list_taxonomy": (False, "Subjects, topics and tags.", _obj({})),
    "quality_report": (False, "What content still needs (counts, and up to 50 problems).", _obj({})),
    "list_suggestions": (False, "Suggestions in the review queue.", _obj({"status": {"type": "string", "enum": ["pending", "accepted", "edited", "rejected", "failed", "all"]}})),
    "propose_metadata": (True, "Propose subject, topic, tags, objectives, difficulty and minutes for an item.", _obj({"item": ITEM, "metadata": schemas.JSON_SCHEMAS["metadata"]}, ["item", "metadata"])),
    "propose_links": (True, "Propose up to 5 next-step links from an item.", _obj({"item": ITEM, "links": schemas.JSON_SCHEMAS["links"]["properties"]["links"]}, ["item", "links"])),
    "propose_path": (True, "Propose a learning path (accepted as an unpublished draft).", _obj({"title": {"type": "string"}, "description": {"type": "string"}, "steps": schemas.JSON_SCHEMAS["path"]["properties"]["steps"]}, ["title", "steps"])),
    "flag_duplicate": (True, "Flag items that look like duplicates of an item (a warning; nothing is merged).", _obj({"item": ITEM, "duplicates": schemas.JSON_SCHEMAS["duplicate"]["properties"]["duplicates"]}, ["item", "duplicates"])),
    "accept_suggestion": (True, "Accept a pending suggestion, optionally with an edited payload.", _obj({"id": {"type": "integer"}, "payload": {"type": "object"}}, ["id"])),
    "reject_suggestion": (True, "Reject a pending suggestion. Writes nothing.", _obj({"id": {"type": "integer"}}, ["id"])),
}


class ToolError(Exception):
    """Reported to the client as a tool result with isError, so the model can read it and correct itself."""


def _ref(args, key="item"):
    try:
        return refs.parse(args.get(key))
    except ValidationError as e:
        raise ToolError(f"{key}: {e.detail[0] if isinstance(e.detail, list) else e.detail}") from None


def _row(ref):
    row = service.find_row(ref)
    if row is None:
        raise ToolError(f"No {ref.kind} has that id.")
    return row


def run(name: str, args: dict, user):
    if name == "search_content":
        q, kind = str(args.get("q") or "")[:80], args.get("kind")
        out = []
        for k, model in refs.MODELS.items():
            if kind and k != kind:
                continue
            qs = model.objects.filter(title__icontains=q) if q else model.objects.all()
            out += [refs.describe(k, r) for r in qs.order_by("title")[:10]]
        return {"items": out}
    if name == "get_content":
        ref = _ref(args)
        row = _row(ref)
        meta = ContentMeta.objects.filter(kind=ref.kind, uid=ref.uid).prefetch_related("tags").first()
        return {"item": refs.describe(ref.kind, row), "text": service.item_text(ref.kind, row), "meta": meta_out(meta, ref.kind, ref.uid)}
    if name == "list_links":
        ref = _ref(args)
        return {"links": links_out(ContentLink.objects.filter(source_kind=ref.kind, source_uid=ref.uid)[:50])}
    if name == "list_taxonomy":
        from learning.models import Subject, Tag

        return {
            "subjects": [{"name": s.name, "topics": [{"name": t.name, "subtopics": [c.name for c in t.children.all()]} for t in s.topics.all() if t.parent_id is None]} for s in Subject.objects.prefetch_related("topics__children")],
            "tags": list(Tag.objects.order_by("name").values_list("name", flat=True)[:500]),
        }
    if name == "quality_report":
        from cms import quality

        items = quality.report()
        return {"summary": quality.summary(items), "items": items[:50]}
    if name == "list_suggestions":
        qs = Suggestion.objects.select_related("requested_by", "decided_by")
        status = args.get("status") or "pending"
        if status != "all":
            qs = qs.filter(status=status)
        return {"suggestions": [service.suggestion_out(s) for s in qs[:50]]}
    if name in ("propose_metadata", "propose_links", "flag_duplicate"):
        kind, field = {"propose_metadata": ("metadata", "metadata"), "propose_links": ("links", "links"), "flag_duplicate": ("duplicate", "duplicates")}[name]
        ref = _ref(args)
        payload = args.get(field) if kind == "metadata" else {field: args.get(field)}
        return {"suggestion": service.suggestion_out(_propose(kind, ref, payload, user))}
    if name == "propose_path":
        return {"suggestion": service.suggestion_out(_propose("path", None, {k: args.get(k) for k in ("title", "description", "steps")}, user))}
    if name in ("accept_suggestion", "reject_suggestion"):
        s = Suggestion.objects.filter(pk=args.get("id")).first()
        if s is None:
            raise ToolError("No suggestion has that id.")
        try:
            s = service.accept(s, user, args.get("payload")) if name == "accept_suggestion" else service.reject(s, user)
        except schemas.Invalid as e:
            raise ToolError(str(e)) from None
        return {"suggestion": service.suggestion_out(s)}
    raise ToolError(f"Unknown tool “{name}”.")


def _propose(kind, ref, payload, user):
    try:
        return service.propose(kind, ref, payload, user)
    except schemas.Invalid as e:
        raise ToolError(str(e)) from None


def _error(id_, code, message, status=200):
    return JsonResponse({"jsonrpc": "2.0", "id": id_, "error": {"code": code, "message": message}}, status=status)


def _result(id_, result):
    return JsonResponse({"jsonrpc": "2.0", "id": id_, "result": result})


@method_decorator(csrf_exempt, name="dispatch")  # bearer tokens only, no cookies, so there is nothing to forge
class MCPView(View):
    http_method_names = ["post", "get", "delete", "options"]

    def get(self, request):
        return HttpResponse(status=405, headers={"Allow": "POST"})  # no server-to-client stream

    def delete(self, request):
        return HttpResponse(status=405, headers={"Allow": "POST"})  # no sessions to end

    def _user(self, request):
        try:
            found = JWTAuthentication().authenticate(request)
        except AuthenticationFailed:
            found = None
        return found[0] if found else None

    def post(self, request):
        user = self._user(request)
        if user is None:
            return JsonResponse({"error": "Sign in: send Authorization: Bearer <staff access token>."}, status=401, headers={"WWW-Authenticate": "Bearer"})
        if not can(user, "content"):
            return JsonResponse({"error": "Your role has no access to content."}, status=403)
        if not enabled():
            return JsonResponse({"error": "The MCP endpoint is off until the ai_suggestions flag is switched on."}, status=403)
        key = f"mcp:rate:{user.pk}"
        cache.add(key, 0, 60)
        if cache.incr(key) > PER_MINUTE:
            return JsonResponse({"error": "Too many calls. Wait a minute and try again."}, status=429, headers={"Retry-After": "60"})
        try:
            msg = json.loads(request.body or b"")
        except (ValueError, UnicodeDecodeError):
            return _error(None, -32700, "Parse error", 400)
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or not isinstance(msg.get("method"), str):
            return _error(msg.get("id") if isinstance(msg, dict) else None, -32600, "Invalid request", 400)
        id_, method, params = msg.get("id"), msg["method"], msg.get("params") or {}
        if "id" not in msg:
            return HttpResponse(status=202)  # a notification (e.g. notifications/initialized): nothing to answer
        if not isinstance(params, dict):
            return _error(id_, -32602, "params must be an object")
        writer = can(user, "content", write=True)

        if method == "initialize":
            asked = params.get("protocolVersion")
            return _result(id_, {"protocolVersion": asked if asked in VERSIONS else LATEST, "capabilities": {"tools": {"listChanged": False}}, "serverInfo": SERVER, "instructions": INSTRUCTIONS})
        if method == "ping":
            return _result(id_, {})
        if method == "tools/list":
            tools = [{"name": n, "description": d, "inputSchema": s} for n, (w, d, s) in TOOLS.items() if writer or not w]
            return _result(id_, {"tools": tools})
        if method == "tools/call":
            name, args = params.get("name"), params.get("arguments") or {}
            if name not in TOOLS:
                return _error(id_, -32602, f"Unknown tool: {name}")
            if TOOLS[name][0] and not writer:
                return _error(id_, -32602, f"Your role can only read. {name} needs a content admin.")
            if not isinstance(args, dict):
                return _error(id_, -32602, "arguments must be an object")
            try:
                out = run(name, args, user)
            except ToolError as e:
                return _result(id_, {"content": [{"type": "text", "text": str(e)}], "isError": True})
            return _result(id_, {"content": [{"type": "text", "text": json.dumps(out, default=str)}], "structuredContent": json.loads(json.dumps(out, default=str)), "isError": False})
        return _error(id_, -32601, f"Method not found: {method}")
