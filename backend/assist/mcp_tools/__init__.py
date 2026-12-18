"""The MCP tool registry: every family's tools in one dict.

A family is a module here with a `TOOLS` dict of `Tool`s. Add the module to `FAMILIES` and its tools appear in
`/mcp/` (writers only see write tools). A name used twice would silently hide one tool, so it fails at import instead.
"""

from . import coach_tools, draft_tools, game_tools, nudge_tools, read_tools, schema_tools, skill_tools, suggestion_tools, team_tools
from .base import Tool, ToolError

FAMILIES = (read_tools, suggestion_tools, schema_tools, coach_tools, draft_tools, game_tools, nudge_tools, skill_tools, team_tools)


def build(families=FAMILIES) -> dict[str, Tool]:
    tools: dict[str, Tool] = {}
    for family in families:
        for name, tool in family.TOOLS.items():
            if name in tools:
                raise RuntimeError(f"MCP tool “{name}” is defined twice (second one in {family.__name__}).")
            tools[name] = tool
    return tools


TOOLS = build()


def run(name: str, args: dict, user):
    if name not in TOOLS:
        raise ToolError(f"Unknown tool “{name}”.")
    return TOOLS[name].run(args, user)
