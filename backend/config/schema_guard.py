"""Turn "the database is behind the code" into a clear 503 instead of a crash page.

After a pull, a new model's table doesn't exist until `python manage.py migrate` runs, and every
request that touches it fails with "no such table" (SQLite) or "relation ... does not exist"
(Postgres). This answers those API requests with 503 and how to fix it; the CMS and app show
the message. Any other database error is left alone.
"""

import logging

from django.conf import settings
from django.db import OperationalError, ProgrammingError
from django.http import JsonResponse

log = logging.getLogger("curiomate")

SIGNS = ("no such table", "no such column", "does not exist")


def is_schema_error(exc: Exception) -> bool:
    if not isinstance(exc, (OperationalError, ProgrammingError)):
        return False
    text = str(exc).lower()
    return any(s in text for s in SIGNS)


class SchemaGuardMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exc):
        if not request.path.startswith("/api/") or not is_schema_error(exc):
            return None
        log.error("Database is missing migrations (%s %s): %s. Run: python manage.py migrate", request.method, request.path, exc)
        body = {
            "detail": "The server’s database needs an update. Ask the team to run the database migrations.",
            "code": "migrations_pending",
        }
        if settings.DEBUG:
            body["detail"] = f"The database is behind the code ({exc}). Run: python manage.py migrate"
        return JsonResponse(body, status=503)
