"""What the API answers when a view raises something it didn't plan for.

- "Can't delete, it's in use" is a normal situation, not a crash: 409 with what is in the way.
- A database that is behind the code ("no such table") is left to SchemaGuardMiddleware, which says how to fix it.
- Anything else is logged with a short reference and answered as JSON, so a person can quote the reference and
  whoever reads the backend log can find the exact traceback. (While DEBUG is on, the debug page is kept.)
"""

import logging
import uuid

from django.conf import settings
from django.db.models.deletion import ProtectedError, RestrictedError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from .schema_guard import is_schema_error

log = logging.getLogger("curiomate")


def in_the_way(exc) -> str:
    """"1 cohort and 2 custom activities" for the objects that stop a delete."""
    blockers = getattr(exc, "protected_objects", None) or getattr(exc, "restricted_objects", None) or []
    placed = [o for o in blockers if o._meta.model_name == "sectionactivity"]
    if placed:  # name them: "section “Loops” (C++ Foundations)"
        shown = [f"“{p.module.title}” ({', '.join(c.title for c in p.module.courses.all()) or 'no course'})" for p in placed[:3]]
        return f"{len(placed)} section{'' if len(placed) == 1 else 's'}: {'; '.join(shown)}{'; …' if len(placed) > 3 else ''}"
    counts: dict[str, int] = {}
    for obj in blockers:
        name = obj._meta.verbose_name
        counts[name] = counts.get(name, 0) + 1
    parts = [f"{n} {name}{'' if n == 1 else 's'}" for name, n in counts.items()]
    return " and ".join(parts) if len(parts) < 3 else ", ".join(parts[:-1]) + " and " + parts[-1]


def exception_handler(exc, context):
    response = drf_exception_handler(exc, context)
    if response is not None:
        return response
    if isinstance(exc, (ProtectedError, RestrictedError)):
        return Response({"detail": f"This can't be deleted yet because it is still used by {in_the_way(exc) or 'other items'}. Remove or change those first."}, status=409)
    if is_schema_error(exc) or settings.DEBUG:
        return None  # the schema guard explains a missing migration; in development keep Django's debug page
    ref = uuid.uuid4().hex[:8]
    request = context.get("request")
    where = f"{request.method} {request.path}" if request is not None else "unknown request"
    log.error("Unhandled error %s on %s: %s: %s", ref, where, type(exc).__name__, exc, exc_info=exc)
    return Response({"detail": "Something went wrong on our side. Try again in a moment. If it keeps happening, quote this reference to the team.", "error_id": ref}, status=500)
