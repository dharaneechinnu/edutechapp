"""What every MCP tool family shares: the `Tool` record, the error a tool reports, and the argument helpers.

A family is one module in this folder with a `TOOLS` dict (`name -> Tool`). To add tools, add a module and list it in
`FAMILIES` in `__init__.py`; that is the only place a family is registered.
"""

from dataclasses import dataclass
from typing import Callable

from rest_framework.exceptions import ValidationError

from learning import refs

ITEM = {"type": "string", "description": "kind:uid, e.g. activity:3f2c…"}


class ToolError(Exception):
    """Reported to the client as a tool result with isError, so the model can read it and correct itself."""


@dataclass(frozen=True)
class Tool:
    write: bool  # needs a content admin or above; read tools need only the content area
    description: str
    schema: dict
    run: Callable  # (args: dict, user) -> JSON-able dict


def obj(props: dict, required=()):
    return {"type": "object", "properties": props, "required": list(required), "additionalProperties": False}


def ref_arg(args, key="item"):
    try:
        return refs.parse(args.get(key))
    except ValidationError as e:
        raise ToolError(f"{key}: {e.detail[0] if isinstance(e.detail, list) else e.detail}") from None
