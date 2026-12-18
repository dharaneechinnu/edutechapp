"""Team tools: the orchestra's roles and a live status of what the MCP can and cannot do yet. Read-only."""

from content.models import Activity, Course, Notification, Reel
from flags.models import FeatureFlag

from .. import skill_packs, team
from ..models import Suggestion
from .base import Tool, obj


def _registry():
    from . import FAMILIES, TOOLS  # late: this module is imported while the registry is being built

    return FAMILIES, TOOLS


def team_roles(args, user):
    return {"roles": [{"role": k, "title": r["title"], "job": r["job"], "tools": r["tools"]} for k, r in team.ROLES.items()], "how": "Ask the client for the prompt with the same name (prompts/get) to start that role."}


def project_status(args, user):
    families, tools = _registry()
    caps = []
    for label, needs in team.CAPABILITIES:
        have = [n for n in needs if n in tools]
        state = "built" if len(have) == len(needs) else "partial" if have else "missing"
        caps.append({"capability": label, "state": state, "missing_tools": [n for n in needs if n not in tools]})
    flags = {f.key: f.enabled for f in FeatureFlag.objects.filter(key__in=["ai_suggestions", "form_coach"])}
    counts = {
        "courses": {"published": Course.objects.filter(is_published=True).count(), "draft": Course.objects.filter(is_published=False).count()},
        "activities": {t: Activity.objects.filter(type=t).count() for t, _ in Activity.TYPES},
        "reels": {"published": Reel.objects.filter(is_published=True).count(), "draft": Reel.objects.filter(is_published=False).count()},
        "notifications": {"published": Notification.objects.filter(is_published=True).count(), "draft": Notification.objects.filter(is_published=False).count()},
        "suggestions_waiting": Suggestion.objects.filter(status="pending").count(),
    }
    return {
        "capabilities": caps,
        "tools": {"total": len(tools), "by_family": {f.__name__.rsplit(".", 1)[-1]: len(f.TOOLS) for f in families}},
        "flags": flags,
        "content": counts,
        "skill_packs": {k: {"title": p["title"], "tracks_missing_in_catalogue": [t["name"] for t in p["tracks"] if not t["in_catalogue"]]} for k, p in skill_packs.PACKS.items()},
        "roles": list(team.ROLES),
        "rule": "No tool publishes. A content admin publishes in the CMS.",
    }


TOOLS = {
    "team_roles": Tool(False, "The roles of the content team (producer, course designer, script writer, game designer, UX planner, reviewer, analyst), each with its job and tools.", obj({}), team_roles),
    "project_status": Tool(False, "What this MCP can do today and what is still missing (read live from the tools), the flags, tool counts, content counts and skill-pack gaps. Call this first.", obj({}), project_status),
}
