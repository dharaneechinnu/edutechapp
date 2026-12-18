"""`/mcp/`: a Model Context Protocol server, so MCP clients (Claude Code, Claude Desktop, other agents) can work with
content using the same permissions and review flow as the CMS.

Streamable HTTP transport, JSON-RPC 2.0 over POST: `initialize`, `ping`, `tools/list`, `tools/call` (no streaming,
resources or prompts; a small handler instead of a new dependency). Auth: `Authorization: Bearer <staff access token>`,
the same token the CMS uses. Content viewers get read tools; content admins and up can also propose and decide.

This file is only the transport. The tools live in `assist/mcp_tools/`, one module per family, registered in one place.
Every write is a pending suggestion that a person reviews, and no tool publishes or deletes anything. The endpoint is
off until the `ai_suggestions` flag is on.
"""

import json

from django.core.cache import cache
from django.http import HttpResponse, JsonResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from accounts.roles import can

from . import mcp_tools, team
from .mcp_tools import ToolError
from .views import enabled

VERSIONS = ("2025-06-18", "2025-03-26", "2025-11-25")
PER_MINUTE = 120  # calls per staff member; agents loop, so this keeps a runaway client from flooding the queue
LATEST = "2025-06-18"
SERVER = {"name": "curiomate-cms", "title": "Curiomate CMS", "version": "1.0.0"}
INSTRUCTIONS = (
    "Tools for Curiomate's learning content. Items are referenced as kind:uid (course, activity, reel, path). "
    "Read tools are safe. propose_* tools create suggestions that a staff member reviews in the CMS; nothing reaches "
    "students until it is accepted, and paths stay drafts until a person publishes them. Call field_schema before "
    "writing a form, so field names, lengths and choices are not guessed."
)
TOOLS = mcp_tools.TOOLS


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
            return _result(id_, {"protocolVersion": asked if asked in VERSIONS else LATEST, "capabilities": {"tools": {"listChanged": False}, "prompts": {"listChanged": False}}, "serverInfo": SERVER, "instructions": INSTRUCTIONS})
        if method == "ping":
            return _result(id_, {})
        if method == "tools/list":
            tools = [{"name": n, "description": t.description, "inputSchema": t.schema} for n, t in TOOLS.items() if writer or not t.write]
            return _result(id_, {"tools": tools})
        if method == "prompts/list":
            return _result(id_, {"prompts": [{"name": k, "title": r["title"], "description": r["job"], "arguments": [{"name": "brief", "description": "What the team is working on", "required": False}]} for k, r in team.ROLES.items()]})
        if method == "prompts/get":
            name, given = params.get("name"), params.get("arguments") or {}
            if name not in team.ROLES:
                return _error(id_, -32602, f"Unknown prompt: {name}")
            brief = given.get("brief", "") if isinstance(given, dict) else ""
            if not isinstance(brief, str) or len(brief) > 2000:
                return _error(id_, -32602, "brief must be text up to 2000 characters")
            return _result(id_, {"description": team.ROLES[name]["job"], "messages": [{"role": "user", "content": {"type": "text", "text": team.role_prompt(name, brief)}}]})
        if method == "tools/call":
            name, args = params.get("name"), params.get("arguments") or {}
            if name not in TOOLS:
                return _error(id_, -32602, f"Unknown tool: {name}")
            if TOOLS[name].write and not writer:
                return _error(id_, -32602, f"Your role can only read. {name} needs a content admin.")
            if not isinstance(args, dict):
                return _error(id_, -32602, "arguments must be an object")
            try:
                out = mcp_tools.run(name, args, user)
            except ToolError as e:
                return _result(id_, {"content": [{"type": "text", "text": str(e)}], "isError": True})
            return _result(id_, {"content": [{"type": "text", "text": json.dumps(out, default=str)}], "structuredContent": json.loads(json.dumps(out, default=str)), "isError": False})
        return _error(id_, -32601, f"Method not found: {method}")
