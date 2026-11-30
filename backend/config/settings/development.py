"""Local development: easy to run, never use in production."""

from .base import *  # noqa: F401,F403
import os
from datetime import timedelta

from .base import env, env_bool, env_list

DEBUG = True
SECRET_KEY = env("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me")
JWT_KEY = env("JWT_SIGNING_KEY", SECRET_KEY)
SIMPLE_JWT["SIGNING_KEY"] = JWT_KEY  # noqa: F405
SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"] = timedelta(hours=2)  # noqa: F405
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "*")

# Let the Expo web preview and the CMS call the API from any port (tokens, no cookies).
CORS_ALLOW_ALL_ORIGINS = "CORS_ALLOWED_ORIGINS" not in os.environ  # noqa: F405

# Demo OTP: the code is printed in the log and returned to the app. Easy testing, no SMS.
OTP_DEMO = env_bool("OTP_DEMO", True)
SMS_ALLOW_CONSOLE = True
OTP_LENGTH = int(env("OTP_LENGTH", "4"))
ADMIN_URL = env("ADMIN_URL", "admin/")
STORAGES["staticfiles"] = {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}  # noqa: F405
