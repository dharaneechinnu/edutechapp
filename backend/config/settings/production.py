"""Production: strict and secure. Refuses to start without the settings it needs."""

from .base import *  # noqa: F401,F403
from .base import env, env_list

DEBUG = False
SECRET_KEY = env("DJANGO_SECRET_KEY", required=True)
SIMPLE_JWT["SIGNING_KEY"] = env("JWT_SIGNING_KEY", required=True)  # noqa: F405  separate from SECRET_KEY
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("Set DJANGO_ALLOWED_HOSTS, e.g. api.curiomate.app")  # noqa: F405
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
if not env("DATABASE_URL"):
    raise ImproperlyConfigured("Set DATABASE_URL (Postgres) in production.")  # noqa: F405

# Never return or print codes; real users get them by SMS. (Demo accounts never use SMS.)
OTP_DEMO = False
if not ((MSG91_AUTH_KEY and MSG91_TEMPLATE_ID) or (MESSAGECENTRAL_CUSTOMER_ID and MESSAGECENTRAL_PASSWORD)):  # noqa: F405
    raise ImproperlyConfigured("Set MSG91 or Message Central keys: real users need SMS codes in production.")  # noqa: F405
if SMS_PROVIDER == "console":  # noqa: F405
    SMS_PROVIDER = "msg91" if MSG91_AUTH_KEY else "messagecentral"  # noqa: F405

# Behind a load balancer: trust one proxy hop for the client IP (rate limits, audit log).
REST_FRAMEWORK["NUM_PROXIES"] = int(env("NUM_PROXIES", "1"))  # noqa: F405

# Certificate links must point at the live verify portal, not at localhost.
PUBLIC_SITE_URL = env("PUBLIC_SITE_URL", required=True)  # e.g. https://verify.curiomate.app

# Encrypts AI provider keys at rest. Keep it in your secret manager, separate from DJANGO_SECRET_KEY.
AI_KEYS_SECRET = env("AI_KEYS_SECRET", required=True)

# Hide the Django admin behind a path only staff know.
ADMIN_URL = env("ADMIN_URL", required=True)

# HTTPS everywhere.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 60 * 60 * 24 * 365
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

# The browsable API is for development only.
REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = ["rest_framework.renderers.JSONRenderer"]  # noqa: F405
CORS_ALLOW_ALL_ORIGINS = False

LOGGING["root"]["level"] = "INFO"  # noqa: F405
