"""Suggestions for the content team: things worth doing next that the dashboard's counts don't already say.

Read only, computed from the quality report and a few counts, never from anything about learners. Each nudge is
{key, message, count, to}: `to` is the CMS page that helps. Cached for a minute, because the dashboard asks on every
visit and the quality report reads all content.
"""

from collections import Counter
from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone

from assist.models import Suggestion
from content.models import Activity, Course, Reel

from . import quality

STALE_DAYS = 7
CACHE_KEY = "cms:nudges"
CACHE_SECONDS = 60


def _plural(n, one, many):
    return one if n == 1 else many


def _compute() -> list[dict]:
    items = quality.report()
    out = []

    stale_before = timezone.now() - timedelta(days=STALE_DAYS)
    stale = [(model, model.objects.filter(is_published=False, updated__lt=stale_before)) for model in (Course, Activity, Reel)]
    n = sum(qs.count() for _, qs in stale)
    if n:
        oldest = min((row for _, qs in stale for row in qs.order_by("updated")[:1]), key=lambda r: r.updated)
        out.append({"key": "stale_drafts", "count": n, "to": "/courses", "message": f"{n} {_plural(n, 'draft has', 'drafts have')} waited over {STALE_DAYS} days. The oldest is “{oldest.title}”."})

    gaps = Counter(lang for i in items if i["check"] == "not_translated" and i["is_published"] for lang in i.get("languages", []))
    for lang, n in gaps.most_common():
        out.append({"key": f"translation_gap:{lang}", "count": n, "to": "/activities", "message": f"{n} published {_plural(n, 'item is', 'items are')} missing a title in {lang}. Learners reading {lang} see English."})

    n = Activity.objects.filter(is_published=True, placements__isnull=True).count()
    if n:
        out.append({"key": "not_in_section", "count": n, "to": "/activities", "message": f"{n} published {_plural(n, 'activity is', 'activities are')} in no section, so learners reach {_plural(n, 'it', 'them')} only through a link."})

    n = sum(1 for i in items if i["check"] == "no_next_step" and i["is_published"])
    if n:
        out.append({"key": "no_next_step", "count": n, "to": "/activities", "message": f"{n} published {_plural(n, 'item has', 'items have')} no next step, so learners get no suggestion after {_plural(n, 'it', 'them')}."})

    n = Suggestion.objects.filter(status="pending").count()
    if n:
        out.append({"key": "suggestions_waiting", "count": n, "to": "/suggestions", "message": f"{n} {_plural(n, 'suggestion is', 'suggestions are')} waiting for review."})
    return out


def staff_nudges() -> list[dict]:
    return cache.get_or_set(CACHE_KEY, _compute, CACHE_SECONDS)
