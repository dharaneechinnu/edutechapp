# Curiomate

An **LMS for school and college students, across every subject** (coding is one track among many), run by schools, colleges and coaching institutes. Students learn on the mobile/web app; teachers and staff run everything from the CMS. Full context: `.claude/skills/_shared/lms-context.md`. It overrides older "learn to code" wording in `README.md` and `PRODUCT.md`.

## Map

| Part | Folder | Stack | Check |
|---|---|---|---|
| Student app (Android, iOS, web) | `mobile-app/` | Expo SDK 58, Expo Router, TS. Must run in Expo Go. Read `mobile-app/AGENTS.md` | `npm run typecheck && npm run lint` |
| API | `backend/` | Django 5.2 + DRF, JWT | `python manage.py makemigrations --check --dry-run && python manage.py test tests` |
| CMS (staff) | `cms/` | React + Vite + TS | `npm run build && npm run lint` |
| Deploy | `deploy/` | Docker Compose + Caddy | see `docs/test-server.md` |

Design source of truth: **`DESIGN.md`** (the Route Board system). `docs/design.md` describes an older look; where they differ, `DESIGN.md` wins. Product principles: `PRODUCT.md`. Team guides: `docs/`.

## Standards (loaded from `.claude/rules/`)

| Rule file | Applies to |
|---|---|
| `product-experience.md` | Every feature: who it's for, success measure, the student/teacher journey, states, rollout |
| `ui-ux.md` | `mobile-app/src`, `cms/src`: design system, accessibility (WCAG 2.2 AA), mobile UX, i18n, performance |
| `backend-api.md` | `backend/`: API design, roles, migrations, performance, tests |
| `security-privacy.md` | Everything: students' data (many under 18), secrets, auth, uploads |
| `engineering.md` | Everything: code quality, tests, docs, commits |

## Skills and agents

- `/curio-agent <feature>`: the full pipeline from research to merged PR (two approval stops)
- `/curio-ux-review`: UI/UX audit of screens against industry standards
- `/curio-product-review`: product and feature experience review (spec, journey, metrics)
- `/curiomate-discover`, `/curiomate-planner`, `/curiomate-builder`, `/curiomate-security`: single stages
- Agents in `.claude/agents/`: researcher, builder, ui-checker, security-reviewer, pr-reviewer

## Definition of done

1. It works for a school subject, a college subject and a coding course, in English and Tamil, in light and dark, on a 360px phone and a desktop.
2. Empty, loading, error and offline states exist.
3. Permissions are enforced on the server and tested for each role.
4. The checks for every touched part pass (table above). Report real results; never skip or weaken a test.
5. `docs/` updated for anything a teacher or staff member would need to know.
6. Risky or visible changes ship behind a feature flag.

## Git

Commit style: `Area: what changed` (e.g. `CMS: reel analytics tab`, `App reels: no double tap`). Branches `feature/<slug>`. Don't push, open PRs or merge unless asked. Never force-push `main`.

**Work in this folder only. Never create git worktrees** (no `git worktree add`, no scratch copies of the repo). Make changes here on a `feature/<slug>` branch, and switch back to `main` when the PR is open. If this folder has uncommitted work you did not make, ask before switching branches or stashing it.

PRs to `main` are **squash and merge** only (merge commits and rebase merges are turned off in the repo). `main` is protected: the 3 CI checks in `.github/workflows/ci.yml` (`Backend tests`, `cms checks`, `mobile-app checks`) must pass before anything lands. Once the user asks for a PR, open it and turn on auto-merge with `gh pr merge <n> --auto --squash`: GitHub squash-merges it into `main` by itself when CI is green. If a check fails, fix it on the branch; never bypass protection or merge by hand around a red check.

**After the PR is raised, update this folder's `main` so the user sees the change locally.** Once the PR has merged, run `git switch main && git pull --ff-only origin main` (a plain fast-forward, so nothing local is overwritten; if it can't fast-forward, stop and tell the user). The local folder does not change by itself when a PR merges on GitHub. Then tell the user what else they need to see it: restart Expo with `npx expo start --clear` in `mobile-app`, run `manage.py migrate` in `backend` when the PR added migrations, restart the API, and turn on any new feature flag in the CMS.
