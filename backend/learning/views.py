"""Student side: links for the app (shipped inside bootstrap) and the small usage events it sends back."""

import uuid
from datetime import date

from django.db import transaction
from django.db.models import F
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import refs
from .models import SURFACES, ContentLink, RecDaily, RecEvent
from .serializers import note_in


def links_for_app(lang: str) -> list:
    """Every link whose both ends are published, in the app's own ids ("activity:<slug>").

    A fixed number of queries however many links there are: links, their translations, then one per kind.
    """
    links = list(ContentLink.objects.prefetch_related("translations__language"))
    rows = refs.load([(l.source_kind, l.source_uid) for l in links] + [(l.target_kind, l.target_uid) for l in links])
    out = []
    for l in links:
        source, target = rows.get((l.source_kind, l.source_uid)), rows.get((l.target_kind, l.target_uid))
        if not (source and target and source.is_published and target.is_published):
            continue
        out.append({
            "id": str(l.uid),
            "source": f"{l.source_kind}:{source.slug}",
            "target": f"{l.target_kind}:{target.slug}",
            "targetType": getattr(target, "type", None),
            "relation": l.relation,
            "order": l.order,
            "note": note_in(l, lang),
        })
    return out


class RecEventsView(APIView):
    """POST {events: [{link, surface, event}], shown: [{link, surface, n}]}  (link = the link's uid).

    Works signed in or not (signed-out students send X-Device-Id, like reel views). Unknown links are skipped.
    "shown" is only added to a daily count; no per-student row is kept for it.
    """

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "recs"
    MAX = 50

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        events = body.get("events") or []
        shown = body.get("shown") or []
        if not isinstance(events, list) or not isinstance(shown, list) or len(events) > self.MAX or len(shown) > self.MAX:
            return Response({"detail": f"Send at most {self.MAX} events and {self.MAX} shown counts as lists."}, status=400)
        surfaces = dict(SURFACES)
        # Only well-formed items count: a dict whose surface (and event) are known strings. Anything else is skipped.
        def ok(item, event=False):
            return (
                isinstance(item, dict)
                and isinstance(item.get("surface"), str)
                and item["surface"] in surfaces
                and (not event or item.get("event") in ("opened", "completed"))
            )
        events = [e for e in events if ok(e, event=True)]
        shown = [s for s in shown if ok(s)]
        uids = {str(e.get("link")) for e in [*events, *shown]}
        links = {str(l.uid): l for l in ContentLink.objects.filter(uid__in=[u for u in uids if _is_uuid(u)])}
        user = request.user if request.user.is_authenticated else None
        device = "" if user else request.META.get("HTTP_X_DEVICE_ID", "")[:64]
        rows = [
            RecEvent(user=user, device=device, link=links[str(e["link"])], surface=e["surface"], event=e["event"])
            for e in events
            if str(e.get("link")) in links
        ]
        today = date.today()
        with transaction.atomic():
            RecEvent.objects.bulk_create(rows)
            for s in shown:
                if str(s.get("link")) not in links:
                    continue
                n = s.get("n", 1)
                if not isinstance(n, int) or not 0 < n <= 100:
                    continue
                daily, _ = RecDaily.objects.get_or_create(date=today, link=links[str(s["link"])], surface=s["surface"])
                RecDaily.objects.filter(pk=daily.pk).update(shown=F("shown") + n)
        return Response({"saved": len(rows)}, status=201)


def _is_uuid(text: str) -> bool:
    try:
        uuid.UUID(text)
        return True
    except ValueError:
        return False
