"""Which language a request wants, and the English fallback."""

from django.conf import settings
from django.core.cache import cache

DEFAULT = settings.DEFAULT_CONTENT_LANGUAGE


def active_codes() -> set[str]:
    codes = cache.get("i18n:codes")
    if codes is None:
        from .models import Language

        codes = set(Language.objects.filter(is_active=True).values_list("code", flat=True)) | {DEFAULT}
        cache.set("i18n:codes", codes, 300)
    return codes


def forget_codes():
    cache.delete("i18n:codes")


def request_language(request) -> str:
    """?lang= first, then the learner's saved language, then the phone's Accept-Language, else English."""
    codes = active_codes()
    wanted = []
    if request is not None:
        wanted.append(request.query_params.get("lang", "") if hasattr(request, "query_params") else request.GET.get("lang", ""))
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            wanted.append(user.language)
        for part in request.META.get("HTTP_ACCEPT_LANGUAGE", "").split(","):
            wanted.append(part.split(";")[0].strip().split("-")[0])
    for code in wanted:
        code = (code or "").lower()
        if code in codes:
            return code
    return DEFAULT


def pick(base: dict, translation: dict | None) -> dict:
    """Field-by-field fallback: a translated field wins only when it is filled in."""
    if not translation:
        return base
    out = dict(base)
    for key, value in translation.items():
        if key in out and value not in (None, "", [], {}):
            out[key] = value
    return out
