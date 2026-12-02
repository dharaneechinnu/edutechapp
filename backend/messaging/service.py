from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from i18n.lang import pick, request_language

from .models import Message, MessageEvent

TEXT = ["title", "body", "button_label", "dismiss_label"]


def who(request):
    """The person behind a request: a signed-in user, else the app's device ID."""
    user = request.user if request.user.is_authenticated else None
    device = request.META.get("HTTP_X_DEVICE_ID", "")[:64]
    return user, device


def seen_filter(user, device) -> Q | None:
    if user:
        return Q(user=user)
    if device:
        return Q(device=device, user__isnull=True)
    return None


def messages_for(request) -> list[dict]:
    """Messages this person should get now, in their language, best first.

    The app also remembers what it showed, so 'once' and 'daily' hold even offline.
    """
    q = getattr(request, "query_params", request.GET)
    platform = q.get("platform") or request.META.get("HTTP_X_APP_PLATFORM", "")
    version = q.get("version") or request.META.get("HTTP_X_APP_VERSION", "")
    lang = request_language(request)
    user, device = who(request)
    mine = seen_filter(user, device)

    candidates = [m for m in Message.objects.all() if m.matches(request.user, platform, version)]
    if not candidates:
        return []
    shown_ever, shown_today = set(), set()
    if mine is not None:
        rows = MessageEvent.objects.filter(mine, message__in=candidates, kind="shown").values_list("message_id", "created")
        day_ago = timezone.now() - timedelta(hours=20)
        for mid, at in rows:
            shown_ever.add(mid)
            if at >= day_ago:
                shown_today.add(mid)

    out = []
    for m in candidates:
        test = m.is_tester(request.user)
        if not test and ((m.frequency == "once" and m.id in shown_ever) or (m.frequency == "daily" and m.id in shown_today)):
            continue
        text = pick({k: getattr(m, k) for k in TEXT}, (m.translations or {}).get(lang))
        out.append({
            "id": str(m.id),
            "style": m.style,
            "trigger": m.trigger,
            "trigger_value": m.trigger_value,
            **text,
            "button_link": m.button_link,
            "icon": m.icon,
            "image": request.build_absolute_uri(m.image.url) if m.image else None,
            "color": m.color,
            "frequency": m.frequency,
            "priority": m.priority,
            "test": test and m.status != "live",
        })
    return out


def record(request, message: Message, kind: str):
    user, device = who(request)
    MessageEvent.objects.create(message=message, kind=kind, user=user, device=device)
