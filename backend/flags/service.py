from .models import FeatureFlag


def flags_for(request) -> dict[str, bool]:
    """All flags for this request. The app sends X-App-Platform, X-App-Version and X-Device-Id."""
    q = getattr(request, "query_params", request.GET)
    platform = q.get("platform") or request.META.get("HTTP_X_APP_PLATFORM", "")
    version = q.get("version") or request.META.get("HTTP_X_APP_VERSION", "")
    device = request.META.get("HTTP_X_DEVICE_ID", "")[:64]
    return {f.key: f.is_on_for(request.user, platform, version, device) for f in FeatureFlag.objects.all()}
