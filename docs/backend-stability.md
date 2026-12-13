# Backend stability

How we keep the learner API and the CMS API from crashing, and what to check when something does.

## The sweep

`backend/tests/test_stability_sweep.py` calls **every API route** (47 learner, 65 CMS) as every kind of caller: signed out, a learner, and each CMS role (content viewer, content admin, admin, super admin). It sends ids that exist, ids that don't, empty bodies, wrong types, a JSON list where an object belongs, and odd query strings (`?page=abc`, `?sort=%00`). Each request runs inside a rolled-back savepoint, so one call never changes what the next one sees.

A route may answer 2xx, 4xx or 503. It may **never answer 500**. Any unhandled error fails the test with the route, the caller and the line that raised.

The sweep also checks it is not fooling itself: real ids must reach real objects, so it fails if too few requests succeed.

Last run on a clean database: about 4,000 requests across the six callers, 0 crashes.

```
cd backend
python manage.py test tests.test_stability_sweep
```

It covers courses, sections and lessons, reels, activities (including interactive bundles), videos, notes, certificates, cohorts, the AI mentor, flags, messages, notifications, comments, learners, uploads, and sign-in.

**What it does not prove:** that answers are *correct* (the other tests do that), behaviour on PostgreSQL (tests use SQLite), or anything that depends on a real outside service (AI providers, SMS and video hosting are faked or off).

## What the API answers when things go wrong

| Situation | Answer |
| --- | --- |
| Body is a JSON list or a bare value | `400` "Send a JSON object…" (`config/parsers.py`) |
| Delete something that is in use | `409` naming what is in the way, e.g. "still used by 1 cohort" (`config/errors.py`) |
| The database is behind the code (an update was not applied) | `503` "the database needs an update", with the fix in development (`config/schema_guard.py`) |
| A stored file is missing | `404` |
| Anything unplanned | `500` JSON with a short `error_id`; the full traceback is logged under that id (`config/errors.py`). In development (`DEBUG`) Django's debug page is kept |

The CMS and the app show the `error_id` so a person can quote it and whoever reads the backend log can find the exact error.

## Health check

`GET /api/health/` answers `200` only when the database responds, **every database update is applied** and the cache works. Otherwise `503` with which check failed. Deploy scripts and container health checks should call it.

## Running it locally

After every pull or branch switch, from the `backend` folder run `.\run-local.ps1`. It installs packages, applies the database updates, checks none are left, and starts the server. A database that is behind the code is the most common cause of a 500 in development.

## Adding an endpoint

The sweep finds new routes by itself. If the sweep fails on yours, the message names the line. Common fixes: read `request.data.get(...)` only after it is known to be an object (the parser now guarantees that), return 404 for a missing id instead of letting `.get()` raise, and return 409 for a delete that a foreign key blocks.
