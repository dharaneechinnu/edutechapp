"""Staging: a real server for testing app builds. Production's security, without real SMS.

- HTTPS, Postgres, hidden admin, separate signing keys: the same as production.
- SMS keys are optional. Without them only demo accounts (fixed codes, from seed_demo) can sign in,
  which is what testers use. Add MSG91 or Message Central keys to let real numbers in too.
- Codes are never returned in API responses, as in production.
"""

from .base import *  # noqa: F401,F403
from .base import env, env_list

DEBUG = False
SECRET_KEY = env("DJANGO_SECRET_KEY", required=True)
SIMPLE_JWT["SIGNING_KEY"] = env("JWT_SIGNING_KEY", required=True)  # noqa: F405
X_FRAME_OPTIONS = "DENY"

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS")
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("Set DJANGO_ALLOWED_HOSTS, e.g. 203-0-113-7.sslip.io")  # noqa: F405
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
if not env("DATABASE_URL"):
    raise ImproperlyConfigured("Set DATABASE_URL (Postgres) on staging.")  # noqa: F405

REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = ["rest_framework.renderers.JSONRenderer"]  # noqa: F405
CORS_ALLOW_ALL_ORIGINS = False
LOGGING["root"]["level"] = "INFO"  # noqa: F405

OTP_DEMO = False
REST_FRAMEWORK["NUM_PROXIES"] = int(env("NUM_PROXIES", "1"))  # noqa: F405
PUBLIC_SITE_URL = env("PUBLIC_SITE_URL", required=True)
AI_KEYS_SECRET = env("AI_KEYS_SECRET", required=True)
ADMIN_URL = env("ADMIN_URL", required=True)

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]  # container health checks talk plain HTTP inside the network
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_HSTS_SECONDS = 60 * 60  # an hour: staging hosts change, so don't pin them for a year
