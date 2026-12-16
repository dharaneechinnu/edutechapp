"""The items an AI suggestion may point at: the 50 most similar published items, by a cheap local score.

Shared topic and tags count most, then title words (difflib, from the standard library). One query per kind plus one
for metadata, however many items there are, so it stays fast without a search engine or a new dependency.
"""

import difflib
import re

from learning import refs
from learning.models import ContentMeta

LIMIT = 50
WORD = re.compile(r"[\w']+", re.UNICODE)


def words(s: str) -> set:
    return {w for w in WORD.findall((s or "").lower()) if len(w) > 2}


def meta_by_ref() -> dict:
    out = {}
    for m in ContentMeta.objects.select_related("topic").prefetch_related("tags"):
        out[(m.kind, m.uid)] = (m.topic.name if m.topic_id else "", {t.name for t in m.tags.all()})
    return out


def find(target: refs.ContentRef | None, title: str, limit: int = LIMIT, kinds=("course", "activity", "reel")) -> list[dict]:
    meta = meta_by_ref()
    topic, tags = meta.get((target.kind, target.uid), ("", set())) if target else ("", set())
    mine = words(title)
    scored = []
    for kind in kinds:
        for row in refs.MODELS[kind].objects.filter(is_published=True).only("uid", "slug", "title", "is_published", *(("type",) if kind == "activity" else ())):
            if target and kind == target.kind and row.uid == target.uid:
                continue
            their_topic, their_tags = meta.get((kind, row.uid), ("", set()))
            score = 0.0
            if topic and their_topic == topic:
                score += 2
            score += 0.5 * len(tags & their_tags)
            theirs = words(row.title)
            if mine and theirs:
                score += len(mine & theirs) / max(len(mine), 1)
                score += difflib.SequenceMatcher(None, title.lower(), row.title.lower()).ratio() * 0.5
            scored.append((score, kind, row, their_topic, their_tags))
    scored.sort(key=lambda x: -x[0])
    return [
        {"item": f"{k}:{row.uid}", "title": row.title, "type": getattr(row, "type", None) or k, "topic": t, "tags": sorted(g)[:5], "score": round(s, 2)}
        for s, k, row, t, g in scored[:limit]
    ]
