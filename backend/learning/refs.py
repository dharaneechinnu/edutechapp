"""Content references: one item of any kind, written `kind:uid`.

Links (and, later, path steps and metadata) point at `(kind, uid)` instead of a database foreign key, because the uid
is the permanent id every part of the system already shares (CMS share links, find-by-uid, copies between servers).
There is no database-level link, so every write goes through `resolve` here, and deleting an item removes the links
that mention it (signals.py).

Kinds: course, activity (video, notes, quiz or custom), reel and learning path. Those are the kinds a student can
open in the app. Sections have no screen of their own, so they are not linked.
"""

import uuid
from dataclasses import dataclass

from rest_framework.exceptions import ValidationError

from content.models import Activity, Course, Reel

MODELS = {"course": Course, "activity": Activity, "reel": Reel}


def _add_paths():
    from .models import LearningPath  # learning.models imports content; added here once both are loaded

    MODELS["path"] = LearningPath


_add_paths()
KINDS = tuple(MODELS)


@dataclass(frozen=True)
class ContentRef:
    kind: str
    uid: uuid.UUID

    def __str__(self):
        return f"{self.kind}:{self.uid}"

    @property
    def key(self):
        return (self.kind, self.uid)


def parse(text) -> ContentRef:
    """`activity:3f2c…` -> ContentRef. Raises a ValidationError with plain words when it can't be read."""
    if not isinstance(text, str) or ":" not in text:
        raise ValidationError("Use kind:uid, for example activity:3f2c….")
    kind, _, raw = text.partition(":")
    if kind not in MODELS:
        raise ValidationError(f"“{kind}” can't be linked. Use one of: {', '.join(KINDS)}.")
    try:
        return ContentRef(kind, uuid.UUID(raw.strip()))
    except ValueError:
        raise ValidationError("That id isn't a valid uid.") from None


def resolve(ref: ContentRef):
    """The item a reference points at. Unknown items are refused, so a link can never be saved pointing nowhere."""
    row = MODELS[ref.kind].objects.filter(uid=ref.uid).first()
    if row is None:
        raise ValidationError(f"No {ref.kind} has that id.")
    return row


def app_route(kind: str, row) -> str:
    """Where the app opens this item (Expo Router paths)."""
    if kind == "course":
        return f"/course/{row.slug}"
    if kind == "reel":
        return f"/reels?start={row.slug}"
    if kind == "path":
        return f"/path/{row.slug}"
    return {"video": "/player/{}", "notes": "/note/{}"}.get(row.type, "/exercise/{}").format(row.slug)


def describe(kind: str, row) -> dict:
    """What the CMS shows about a linked item, and what the app needs to find it in its own content (kind + slug id)."""
    return {
        "kind": kind,
        "uid": str(row.uid),
        "id": row.slug,
        "type": getattr(row, "type", None),
        "title": row.title,
        "published": row.is_published,
        "route": app_route(kind, row),
    }


def load(refs) -> dict:
    """{(kind, uid): row} for many references, one query per kind (so lists never grow their query count)."""
    by_kind: dict[str, set] = {}
    for kind, uid in refs:
        by_kind.setdefault(kind, set()).add(uid)
    out = {}
    for kind, uids in by_kind.items():
        for row in MODELS[kind].objects.filter(uid__in=uids):
            out[(kind, row.uid)] = row
    return out
