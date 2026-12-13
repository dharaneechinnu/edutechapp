from django.conf import settings


def base_url(request=None) -> str:
    """BUNDLE_BASE_URL can point at a separate domain in production."""
    base = getattr(settings, "BUNDLE_BASE_URL", "") or (request.build_absolute_uri("/") if request else "/")
    return base.rstrip("/")
