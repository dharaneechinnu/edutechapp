"""CMS dashboard "Connected learning" tab (phase 4): are next steps used, are paths finished, which topics are hard.

Everything is a total. No student is named, topics missed by fewer than 3 learners are left out, and only the
dashboard area can read it (accounts/roles.py). Results are cached for a few minutes because path progress is
worked out per learner.
"""

from collections import Counter, defaultdict
from datetime import timedelta

from django.core.cache import cache
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff

from . import refs
from .models import ContentLink, LearningPath, PathAssignment, RecDaily, RecEvent, Topic
from .progress import Progress
from .serializers import link_out

TOP = 10
LOW_MIN_SHOWN = 20
LOW_RATE = 0.05
MIN_LEARNERS = 3  # topics below this are hidden, so no single student can be picked out
PATH_SAMPLE = 150  # learners checked across all paths per request; the rest are counted as assigned only
CACHE_SECONDS = 300


def _rate(a, b):
    return round(a / b, 3) if b else None


class ConnectedInsightsView(Staff, APIView):
    cms_area = "dashboard"

    def get(self, request):
        try:
            days = max(1, min(int(request.query_params.get("days", 14)), 90))
        except ValueError:
            days = 14
        cohort = request.query_params.get("cohort") or None
        kind = request.query_params.get("type") or None
        if kind not in (None, *refs.KINDS):
            kind = None
        key = f"insights:connected:{days}:{cohort}:{kind}"
        data = cache.get(key)
        if data is None:
            data = build(days, cohort, kind)
            cache.set(key, data, CACHE_SECONDS)
        return Response(data)


def build(days, cohort, kind) -> dict:
    since = timezone.now() - timedelta(days=days)
    learners = None
    if cohort:
        from cohorts.models import CohortMember

        learners = set(CohortMember.objects.filter(cohort_id=cohort).values_list("user_id", flat=True))

    links = ContentLink.objects.all()
    if kind:
        links = links.filter(source_kind=kind)
    daily = RecDaily.objects.filter(date__gte=since.date(), link__in=links)
    events = RecEvent.objects.filter(created__gte=since, link__in=links)
    if learners is not None:
        events = events.filter(user_id__in=learners)

    per = defaultdict(lambda: {"shown": 0, "opened": 0, "completed": 0})
    surfaces = defaultdict(lambda: {"shown": 0, "opened": 0, "completed": 0})
    for r in daily.values("link_id", "surface").annotate(s=Sum("shown"), o=Sum("opened"), c=Sum("completed")):
        per[r["link_id"]]["shown"] += r["s"]
        surfaces[r["surface"]]["shown"] += r["s"]
        # Folded-in counts from old events have no learner, so a cohort filter leaves them out.
        if learners is None:
            for k, v in (("opened", r["o"]), ("completed", r["c"])):
                per[r["link_id"]][k] += v
                surfaces[r["surface"]][k] += v
    for r in events.values("link_id", "surface", "event").annotate(n=Count("id")):
        per[r["link_id"]][r["event"]] += r["n"]
        surfaces[r["surface"]][r["event"]] += r["n"]

    totals = {k: sum(v[k] for v in per.values()) for k in ("shown", "opened", "completed")}
    rows = {l.pk: l for l in ContentLink.objects.filter(pk__in=list(per))}
    ends = refs.load([(l.source_kind, l.source_uid) for l in rows.values()] + [(l.target_kind, l.target_uid) for l in rows.values()])

    def out(pk):
        l, c = rows[pk], per[pk]
        o = link_out(l, ends)
        return {"id": pk, "source": o["source"], "target": o["target"], "relation": l.relation, **c, "ctr": _rate(c["opened"], c["shown"])}

    present = [pk for pk in per if pk in rows]
    top = sorted(present, key=lambda pk: -per[pk]["shown"])[:TOP]
    low = sorted((pk for pk in present if per[pk]["shown"] >= LOW_MIN_SHOWN and per[pk]["opened"] / per[pk]["shown"] < LOW_RATE), key=lambda pk: -per[pk]["shown"])[:TOP]

    return {
        "days": days,
        # With a cohort chosen, "shown" still counts everyone (it is a daily count, not per learner).
        "shown_all": learners is not None,
        "totals": {**totals, "ctr": None if learners is not None else _rate(totals["opened"], totals["shown"]), "conversion": _rate(totals["completed"], totals["opened"])},
        "surfaces": [{"surface": s, **v} for s, v in sorted(surfaces.items(), key=lambda kv: -kv[1]["shown"])],
        "links": [out(pk) for pk in top],
        "low": [out(pk) for pk in low],
        "paths": path_rows(learners),
        "topics": topic_rows(since, learners),
    }


def path_rows(learners) -> list:
    """Published, assigned paths: how many learners have them, started them and finished them."""
    from cohorts.models import CohortMember

    paths = list(LearningPath.objects.live().filter(assignments__isnull=False).distinct().prefetch_related("steps")[:TOP])
    if not paths:
        return []
    assigned = defaultdict(set)
    rows = PathAssignment.objects.filter(path__in=paths).values_list("path_id", "user_id", "cohort_id")
    cohort_ids = {c for _, _, c in rows if c}
    members = defaultdict(set)
    for c, u in CohortMember.objects.filter(cohort_id__in=cohort_ids, cohort__is_active=True).values_list("cohort_id", "user_id"):
        members[c].add(u)
    for p, u, c in rows:
        assigned[p] |= {u} if u else members[c]
    if learners is not None:
        assigned = {p: us & learners for p, us in assigned.items()}

    from django.contrib.auth import get_user_model

    base = Progress(None).load(paths)  # item rows are the same for everyone; only facts differ
    budget = PATH_SAMPLE
    users = {u.pk: u for u in get_user_model().objects.filter(pk__in=set().union(*assigned.values()) if assigned else [])}
    out = []
    for p in paths:
        ids = sorted(assigned.get(p.id, ()))
        checked = ids[:max(0, budget)]
        budget -= len(checked)
        started = completed = 0
        for uid in checked:
            s = base.for_user(users[uid]).state(p)
            started += s["done"] > 0
            completed += s["complete"]
        out.append({"id": p.id, "title": p.title, "learners": len(ids), "started": started, "completed": completed, "sampled": len(checked) < len(ids)})
    return out


def topic_rows(since, learners) -> list:
    """Topics of missed quiz questions: misses and distinct learners, hidden below MIN_LEARNERS."""
    from engagement.models import Attempt

    qs = Attempt.objects.filter(created__gte=since).exclude(wrong_topics=[])
    if learners is not None:
        qs = qs.filter(user_id__in=learners)
    misses, who = Counter(), defaultdict(set)
    for user, topics in qs.values_list("user_id", "wrong_topics"):
        for t in topics:
            misses[t] += 1
            who[t].add(user)
    keep = [t for t, _ in misses.most_common() if len(who[t]) >= MIN_LEARNERS][:TOP]
    names = dict(Topic.objects.filter(id__in=keep).values_list("id", "name"))
    return [{"topic": names[t], "misses": misses[t], "learners": len(who[t])} for t in keep if t in names]
