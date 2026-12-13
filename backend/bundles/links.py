from django.conf import settings


def base_url(request=None) -> str:
    """BUNDLE_BASE_URL can point at a separate domain in production."""
    base = getattr(settings, "BUNDLE_BASE_URL", "") or (request.build_absolute_uri("/") if request else "/")
    return base.rstrip("/")


def bundle_url(bundle, request=None) -> str:
    """Where the app opens an activity."""
    return f"{base_url(request)}/api/bundles/{bundle.key}/index.html"


def bundle_info(bundle, request=None) -> dict | None:
    if not bundle:
        return None
    return {
        "url": bundle_url(bundle, request),
        "version": bundle.version,
        "source": bundle.source,
        "files": len(bundle.files),
        "paths": [f["path"] for f in bundle.files[:60]],
        "size": bundle.size,
        "updated": bundle.updated,
    }
