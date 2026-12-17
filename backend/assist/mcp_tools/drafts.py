"""What every tool that creates or changes content shares.

The rules (decided with the product owner): a tool makes **new items as drafts**, may change **only an item that is
still a draft** (a published item is changed through a suggestion or in the CMS), and never publishes or deletes.
Every write validates through the same serializer the CMS uses, stamps the staff member as the creator, previews first
(`dry_run` is on unless the caller sends `dry_run: false`), and is limited to 30 writes a minute per person.
"""

import uuid
from types import SimpleNamespace

from django.core.cache import cache

from .base import ToolError

WRITES_PER_MINUTE = 30
DRY_RUN = {"type": "boolean", "description": "Default true: check and preview only. Send false to save the draft."}


def is_dry(args) -> bool:
    return args.get("dry_run", True) is not False


def limit_writes(user):
    key = f"mcp:writes:{user.pk}"
    cache.add(key, 0, 60)
    if cache.incr(key) > WRITES_PER_MINUTE:
        raise ToolError("Too many saves in a minute. Wait a moment and try again.")


def request_of(user):
    """The serializers read the signed-in staff member from `context['request'].user`."""
    return SimpleNamespace(user=user)


def parse_uid(value, what="id"):
    try:
        return uuid.UUID(str(value))
    except ValueError:
        raise ToolError(f"{what}: that isn't a valid uid.") from None


def need_draft(row, what):
    if getattr(row, "is_published", False):
        raise ToolError(f"This {what} is published, so a tool won't change it. Propose a change for review, or edit it in the CMS.")


def flat_errors(errors) -> str:
    """DRF's error dict as one readable line."""
    if isinstance(errors, dict):
        return " ".join(f"{k}: {flat_errors(v)}" if k not in ("non_field_errors", "detail") else flat_errors(v) for k, v in errors.items())
    if isinstance(errors, (list, tuple)):
        return " ".join(flat_errors(e) for e in errors)
    return str(errors)


def validated(serializer):
    if not serializer.is_valid():
        raise ToolError(flat_errors(serializer.errors))
    return serializer


def preview(what, summary, advice):
    return {"dry_run": True, "would_create": what, "summary": summary, "advice": advice, "next": "Nothing was saved. Send dry_run false to save it as a draft."}
