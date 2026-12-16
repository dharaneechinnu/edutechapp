"""Settings shared by every environment. Values come from environment variables (see .env.example)."""

import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent.parent


def _load_dotenv():
    env = BASE_DIR / ".env"
    if not env.exists():
        return
    for line in env.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())


_load_dotenv()


def env(name, default=None, required=False):
    value = os.environ.get(name, default)
    if required and not value:
        raise ImproperlyConfigured(f"Set the {name} environment variable.")
    return value


def env_bool(name, default=False):
    return str(os.environ.get(name, "1" if default else "0")).lower() in ("1", "true", "yes", "on")


def env_list(name, default=""):
    return [x.strip() for x in os.environ.get(name, default).split(",") if x.strip()]


# ---------- apps ----------

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "whitenoise.runserver_nostatic",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    # Curiomate
    "accounts",      # learner and staff profiles
    "security",      # login (OTP, staff), tokens, rate limits, audit log
    "i18n",          # languages and English fallback
    "flags",         # feature flags
    "messaging",     # in-app popups, banners and full-page messages
    "bundles",       # interactive activities: HTML/CSS/JS played in the app
    "ai_providers",  # AI providers (Claude, ChatGPT, DeepSeek, Grok, Gemini…): encrypted keys, failover
    "mentor",        # the AI coding mentor in the app
    "cohorts",       # batches of learners taking a course together: sessions, updates, leaderboard
    "content",       # courses, lessons, reels, notes, activities
    "engagement",    # likes, shares, comments, saves, progress
    "learning",      # connected learning: links between content, next-step suggestions
    "assist",        # AI content assistant: suggestions for staff to review, and the /mcp/ endpoint
    "cms",           # staff-only API for the CMS
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "security.middleware.SecurityHeadersMiddleware",
    # Last, so it sees view errors first: a missing table becomes a 503 that says "run migrate".
    "config.schema_guard.SchemaGuardMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

# ---------- data ----------

DATABASES = {"default": dj_database_url.config(default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}", conn_max_age=60)}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Rate limits and lockouts live in the cache. Use Redis when several servers run.
_redis = env("REDIS_URL")
CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": _redis}
    if _redis
    else {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "curiomate"}
}

AUTH_USER_MODEL = "accounts.User"
AUTHENTICATION_BACKENDS = [
    "accounts.backends.AdminUsernameBackend",  # admin sign-in by username
    "django.contrib.auth.backends.ModelBackend",  # phone number + password
]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
DATA_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024

# ---------- API & tokens ----------

REST_FRAMEWORK = {
    "EXCEPTION_HANDLER": "config.errors.exception_handler",
    "DEFAULT_PARSER_CLASSES": ["config.parsers.ObjectJSONParser", "rest_framework.parsers.FormParser", "rest_framework.parsers.MultiPartParser"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle", "rest_framework.throttling.UserRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "120/min",
        "user": "600/min",
        # Per IP. Many students share one IP (campus Wi-Fi, mobile carrier NAT), so these stay loose;
        # the tight limits are per phone / per email in security/services.py.
        "otp_request": "200/hour",
        "otp_verify": "400/hour",
        "staff_login": "60/hour",
        "recs": "60/min",  # next-step suggestion events (learning/views.py), batched by the app
        "assist": "30/hour",  # AI suggestions per staff member (assist/views.py): each one is a paid provider call
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(env("JWT_ACCESS_MINUTES", "30"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(env("JWT_REFRESH_DAYS", "30"))),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,  # a used refresh token can never be used again
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "AUTH_HEADER_TYPES": ("Bearer",),
}

from corsheaders.defaults import default_headers  # noqa: E402

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
CORS_ALLOW_HEADERS = (*default_headers, "x-app-platform", "x-app-version", "x-device-id")
CORS_ALLOW_CREDENTIALS = False

# ---------- login security (security app) ----------

OTP_LENGTH = int(env("OTP_LENGTH", "6"))
OTP_TTL_SECONDS = int(env("OTP_TTL_SECONDS", "300"))
OTP_MAX_ATTEMPTS = 5             # wrong tries per code
OTP_RESEND_SECONDS = 30          # wait before asking for another code
OTP_MAX_PER_HOUR = 5             # codes per phone per hour
LOCKOUT_FAILURES = 10            # wrong codes / passwords before a lockout
LOCKOUT_MINUTES = 15
# SMS for real users. The active provider is switched in the CMS / Django admin (SmsSettings);
# SMS_PROVIDER is only the starting value. Keys live here, never in the database.
SMS_PROVIDER = env("SMS_PROVIDER", "console")          # console | msg91 | messagecentral
SMS_ALLOW_CONSOLE = False                               # console only prints codes; development turns it on
MSG91_AUTH_KEY = env("MSG91_AUTH_KEY", "")
MSG91_TEMPLATE_ID = env("MSG91_TEMPLATE_ID", "")      # DLT-approved template containing ##OTP##
MESSAGECENTRAL_CUSTOMER_ID = env("MESSAGECENTRAL_CUSTOMER_ID", "")
MESSAGECENTRAL_PASSWORD = env("MESSAGECENTRAL_PASSWORD", "")
MESSAGECENTRAL_COUNTRY = env("MESSAGECENTRAL_COUNTRY", "91")

# ---------- languages (i18n app) ----------

DEFAULT_CONTENT_LANGUAGE = "en"  # required for every course; the fallback for all others

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
    "loggers": {
        "curiomate": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "curiomate.security": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}


# ---------- interactive activity bundles ----------
# Activity files can be served from a separate domain (recommended in production), e.g. https://play.curiomate.app
BUNDLE_BASE_URL = env("BUNDLE_BASE_URL", "")
# A picked folder can hold many files.
DATA_UPLOAD_MAX_NUMBER_FILES = 450

# ---------- AI ----------
# Encrypts provider API keys stored in the database. Required in production; changing it means re-entering keys.
AI_KEYS_SECRET = env("AI_KEYS_SECRET", "")
