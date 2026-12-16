"""Topics a student finds hard right now, each with one gentle refresher (connected learning, phase 4).

A topic is "worth another look" when questions on it were missed in 2 or more quiz attempts over the last 14 days, and
it stops showing once the student passes a later attempt of the same quiz with nothing wrong. Only the student
sees this about themselves; staff see topic totals with no names (insights.py).
"""

from collections import Counter
from datetime import timedelta

from django.utils import timezone

from . import refs
from .models import ContentMeta, Topic

WINDOW_DAYS = 14
MIN_MISSES = 2
LIMIT = 3
# Refreshers start easy: an intro item first, then a core one, never a stretch item.
EASE = {"intro": 0, "": 1, "core": 2}


def weak_topic_ids(user, days=WINDOW_DAYS) -> list[int]:
    """Topic ids with misses in 2+ recent attempts, most missed first. Two queries."""
    from engagement.models import Attempt

    since = timezone.now() - timedelta(days=days)
    rows = list(Attempt.objects.filter(user=user, created__gte=since).exclude(wrong_topics=[]).values_list("exercise_id", "wrong_topics", "created"))
    misses = Counter(t for _, topics, _ in rows for t in set(topics))
    # A clean later attempt of the same quiz clears the topics it covers: the student has got there.
    last_miss = {}
    for ex, topics, created in rows:
        for t in topics:
            last_miss[(ex, t)] = max(created, last_miss.get((ex, t), created))
    clean = Attempt.objects.filter(user=user, created__gte=since, wrong=[], exercise_id__in={ex for ex, _ in last_miss}).values_list("exercise_id", "created")
    cleared = {t for ex, at in clean for (e, t), missed in last_miss.items() if e == ex and at > missed}
    return [t for t, n in misses.most_common() if n >= MIN_MISSES and t not in cleared]


def refresher(topic_ids, exclude_kind_uids=()) -> dict:
    """{topic_id: one published item on it (intro first)}. A fixed number of queries."""
    metas = [m for m in ContentMeta.objects.filter(topic_id__in=topic_ids, kind__in=("activity", "reel")).exclude(difficulty="stretch") if (m.kind, m.uid) not in exclude_kind_uids]
    rows = refs.load([(m.kind, m.uid) for m in metas])
    out = {}
    for m in sorted(metas, key=lambda m: (EASE.get(m.difficulty, 1), m.id)):
        row = rows.get((m.kind, m.uid))
        if m.topic_id in out or not row or not row.is_published:
            continue
        out[m.topic_id] = {"kind": m.kind, "id": row.slug, "title": row.title, "route": refs.app_route(m.kind, row)}
    return out


def weak_topics_for_app(user) -> list[dict]:
    """What the app's "My learning" view shows: [{topic, misses, suggestion}] — the topic name, never a score."""
    ids = weak_topic_ids(user)[:LIMIT]
    if not ids:
        return []
    names = dict(Topic.objects.filter(id__in=ids).values_list("id", "name"))
    picks = refresher(ids)
    return [{"topic": names[t], "suggestion": picks.get(t)} for t in ids if t in names]
