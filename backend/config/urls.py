from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from accounts.forms import AdminLoginForm
from config.health import health
from config.media import serve_media

admin.site.site_header = "Curiomate admin"
# Django admin is for Super admins only; everyone else uses the CMS.
admin.site.has_permission = lambda request: request.user.is_active and request.user.is_superuser
admin.site.site_title = "Curiomate admin"
# Sign in with a username (the Super admin's name) and password; see accounts/backends.py.
admin.site.login_form = AdminLoginForm


from assist.mcp import MCPView  # noqa: E402

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),  # hidden path in production (ADMIN_URL)
    path("api/health/", health),
    path("api/", include("security.urls")),
    path("api/", include("accounts.urls")),
    path("api/", include("i18n.urls")),
    path("api/", include("flags.urls")),
    path("api/", include("messaging.urls")),
    path("api/", include("bundles.urls")),
    path("api/", include("mentor.urls")),
    path("api/", include("cohorts.urls")),
    path("api/", include("content.urls")),
    path("api/", include("engagement.urls")),
    path("api/", include("learning.urls")),
    path("api/cms/", include("learning.cms_urls")),
    path("api/cms/", include("assist.urls")),
    path("mcp/", MCPView.as_view()),
    path("api/cms/", include("cms.urls")),
]

if settings.DEBUG:
    # Range-aware, so reel videos play and seek on phones (see config/media.py).
    urlpatterns += static(settings.MEDIA_URL, view=serve_media, document_root=settings.MEDIA_ROOT)
