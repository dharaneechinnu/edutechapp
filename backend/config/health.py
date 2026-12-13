"""GET /api/health/: is the API able to serve requests, not just running?

Checks the database answers, every migration is applied (a missing one shows up later as a
500 such as "no such table"), and the cache works. 200 when all pass, 503 when any fails,
so deploy scripts and container health checks wait for a server that really works.
Names of pending migrations are listed only with DEBUG on; production shows a count.
"""

import time

from django.conf import settings
from django.core.cache import cache
from django.db import DEFAULT_DB_ALIAS, connections
from django.db.migrations.executor import MigrationExecutor
from django.http import JsonResponse


def _database():
    with connections[DEFAULT_DB_ALIAS].cursor() as cur:
        cur.execute("SELECT 1")
        cur.fetchone()
    return {"ok": True}


def _migrations():
    connection = connections[DEFAULT_DB_ALIAS]
    executor = MigrationExecutor(connection)
    plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
    pending = [f"{m.app_label}.{m.name}" for m, _backwards in plan]
    out = {"ok": not pending, "pending": len(pending)}
    if pending:
        out["fix"] = "python manage.py migrate"
        if settings.DEBUG:
            out["names"] = pending
    return out


def _cache():
    key = "health:probe"
    cache.set(key, "1", 10)
    ok = cache.get(key) == "1"
    return {"ok": ok}


CHECKS = {"database": _database, "migrations": _migrations, "cache": _cache}


def health(_request):
    started = time.monotonic()
    checks = {}
    for name, check in CHECKS.items():
        try:
            checks[name] = check()
        except Exception as e:  # a failing check is the answer, not a crash
            checks[name] = {"ok": False, "error": str(e)[:200] if settings.DEBUG else e.__class__.__name__}
        # Without a database the migration check can't run; say so once instead of twice.
        if name == "database" and not checks[name]["ok"]:
            checks["migrations"] = {"ok": False, "error": "database unavailable"}
            break
    ok = all(c["ok"] for c in checks.values())
    body = {"ok": ok, "service": "curiomate-api", "checks": checks, "ms": round((time.monotonic() - started) * 1000)}
    return JsonResponse(body, status=200 if ok else 503)
