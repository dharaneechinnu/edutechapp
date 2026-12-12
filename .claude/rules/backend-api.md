---
paths:
  - "backend/**"
---

# Backend and API standards

## API design
- REST under `/api/` for students and `/api/cms/` for staff. Plural nouns, standard HTTP methods and status codes (200, 201, 204, 400 with field errors, 401, 403, 404, 409, 429).
- Errors in DRF's shape (`{"field": ["message"]}` or `{"detail": "..."}`) with messages a person can read.
- Lists are paginated and filterable; responses only include what the client needs.
- Don't break existing app versions: add fields, don't rename or remove them. Old apps in the field keep calling the old shape. Use the app version header and flags for behaviour changes.
- Content the app shows at start goes through `/api/bootstrap/` only if it's needed on first screen; keep that payload small.

## Permissions
- Default is `IsAuthenticated`. `AllowAny` needs a comment saying why the data is public.
- Staff views use `CmsArea` with `cms_area` (`backend/cms/permissions.py`, `accounts/roles.py`).
- Student objects are always filtered by `request.user` (or the student's cohort). Never trust ids from the client.
- Scores, XP, streaks and grades are calculated on the server.

## Data
- Migrations: one per change, reversible, safe on a populated database (add nullable or defaulted fields; backfill in a data migration). Never edit an applied migration.
- Translatable fields follow `i18n` (English required, fallback per field).
- Add indexes for fields used in filters and ordering. Use `select_related` / `prefetch_related` to avoid N+1 queries.
- Multi-step writes go in `transaction.atomic()`. Guard against double submits.

## Tests
- Every endpoint gets tests in `backend/tests/test_<area>.py`: happy path, validation, anonymous, another student, and each CMS role.
- Run `python manage.py test tests` and `makemigrations --check --dry-run` before saying done.
