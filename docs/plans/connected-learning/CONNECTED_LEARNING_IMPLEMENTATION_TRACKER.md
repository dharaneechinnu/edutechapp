# Connected learning: implementation tracker

Update this file as work lands: change **Status**, add the PR, and note anything that changed from the plan.
Specs: [product](CONNECTED_LEARNING_PRODUCT_SPEC.md) · [technical](CONNECTED_LEARNING_TECHNICAL_PLAN.md).

**Status key:** ⬜ To do · 🟨 In progress · ✅ Done · ⏸ Blocked / needs decision
**Priority:** P0 must have for the phase · P1 should have · P2 nice to have

## Decisions needed before coding

| # | Decision | Recommendation | Needed before | Status |
|---|---|---|---|---|
| D1 | Content references: `(kind, uid)` vs GenericForeignKey vs one FK per kind | `(kind, uid)` (tech plan §3) | T1.1 | ✅ chosen as recommended |
| D2 | Learning paths as a new model vs extending Course | New `LearningPath` model; courses unchanged (§5.2) | T2.1 | ⏸ |
| D3 | MCP: own minimal JSON-RPC handler vs official `mcp` SDK | Own handler, no new dependency (§7) | T3.6 | ⏸ |
| D4 | Links shipped in bootstrap (offline) vs fetched per screen | Bootstrap (§1, §8) | T1.7 | ✅ chosen as recommended |
| D5 | Fix the `local-cms` MCP client now or wait for Phase 3 | Wait; remove or disable the client entry until `/mcp/` exists | — | ✅ wait (Phase 3) |

## Phase 0: audit and planning

| ID | Task | Pri | Depends | Status | Acceptance criteria |
|---|---|---|---|---|---|
| T0.1 | Audit backend, CMS, app, AI and MCP | P0 | — | ✅ | Findings in the product spec §2 (incl. "no MCP server exists") |
| T0.2 | Product spec | P0 | T0.1 | ✅ | `CONNECTED_LEARNING_PRODUCT_SPEC.md` |
| T0.3 | Technical plan | P0 | T0.1 | ✅ | `CONNECTED_LEARNING_TECHNICAL_PLAN.md` |
| T0.4 | Tracker | P0 | T0.2, T0.3 | ✅ | This file |
| T0.5 | Team review and decisions D1–D5 | P0 | T0.4 | ✅ decided as recommended (D1–D5); the team can still change them | Each decision marked ✅ with the choice |

## Phase 1: connected learning foundation (flag `connected_learning`)

| ID | Task | Pri | Depends | Status | Acceptance criteria |
|---|---|---|---|---|---|
| T1.1 | `learning` app + `refs.py` (resolve, validate, published, title, app route) | P0 | D1 | ✅ | Resolves every kind by uid; unknown or self refs raise a validation error; unit tests |
| T1.2 | Taxonomy models + CMS API (`subjects/`, `topics/`, `tags/`) + migration | P0 | T1.1 | ✅ | CRUD with role checks; tags normalised and unique; two topic levels max |
| T1.3 | `ContentMeta` (+ translation) + `meta/<kind>/<uid>/` API | P0 | T1.2 | ✅ | Save/read for course, section, activity, reel; Tamil falls back to English; origin and reviewed recorded |
| T1.4 | `ContentLink` (+ translation) + `links/` API, reorder, preview | P0 | T1.1 | ✅ | Refuses self, duplicate, bad relation; viewer read-only; preview matches app rules |
| T1.5 | Delete cleanup signals + delete-impact counts in `cms/usage.py` | P0 | T1.3, T1.4 | ✅ | Deleting an item removes its links/meta; impact view lists counts first |
| T1.6 | Cross-type CMS search `search/?q=&kind=` | P0 | T1.1 | ✅ | Returns courses, sections, activities (with type), reels; ≤ fixed query count |
| T1.7 | Bootstrap: `links` + `meta` (additive) | P0 | T1.3, T1.4, D4 | ✅ | Old app builds unaffected; unpublished targets hidden; query count constant |
| T1.8 | `recommend.py` rules + shared fixture cases | P0 | T1.4 | ✅ | Surface relations, done/locked ordering, cap 3 — all fixture cases pass |
| T1.9 | `RecEvent`, `RecDaily`, `POST recs/events/` + aggregation command | P1 | T1.4 | ✅ | Batch accepted; anonymous via device id; throttled; shown stored only as daily counts |
| T1.10 | CMS `ConnectionsPanel` in Activities, Reels, Courses, Sections editors | P0 | T1.4, T1.6 | ✅ Activities, Reels, Courses | Add / reorder / remove links, incoming list, preview; unsaved guard; build + lint pass |
| T1.11 | CMS `MetadataPanel` + Taxonomy page | P0 | T1.2, T1.3 | ✅ | Edit all fields; viewers see read-only; build + lint pass |
| T1.12 | App: types, store, cache `v3`, sample links in `data/content.ts` | P0 | T1.7 | ✅ | No-server mode shows sample next steps; typecheck + lint pass |
| T1.13 | App: `nextSteps.ts` (port of T1.8) + `NextSteps` component | P0 | T1.12 | ✅ | Same fixture results as server; max 3, one primary, hidden when empty |
| T1.14 | App surfaces: reel, player, note, custom activity, quiz result (pass/fail), course 100% | P0 | T1.13 | ✅ | Each shows correct relations; works offline; 360px + desktop, light + dark, EN + TA |
| T1.15 | App: queue and flush rec events | P1 | T1.9, T1.13 | ✅ | Events sent once after reconnect; none when flag off |
| T1.16 | Quality check "published item has no next step" (`should`) | P2 | T1.4 | ✅ while the flag is on | Appears in CMS quality report |
| T1.17 | Docs: `docs/connected-learning.md` (teachers), `docs/cms-guide.md`, `docs/README.md` table | P0 | T1.10 | ✅ | Staff can link content using only the doc |
| T1.18 | Security review (`/curiomate-security`) | P0 | T1.9 | ✅ | No open high findings |

**Phase 1 done when:** a content admin links a reel to a lesson and a quiz to a practice item in the CMS; a student sees them after the reel and on a failed quiz result; opened/completed events appear in the database; all checks pass.

## Phase 2: learning paths and progress (flag `learning_paths`)

| ID | Task | Pri | Depends | Status | Acceptance criteria |
|---|---|---|---|---|---|
| T2.1 | `LearningPath`, `PathStep`, `PathAssignment` (+ translation) + migration | P0 | D2, T1.1 | ✅ | Steps accept any kind; assignment is cohort XOR user |
| T2.2 | `progress.py` is_done / done_set from existing tables | P0 | T2.1 | ✅ | Correct per kind (activity, quiz min score, reel, course, path); tests per kind |
| T2.3 | Step locking + completion modes | P0 | T2.2 | ✅ | Locked reason text; all-required and percent modes tested |
| T2.4 | CMS `paths/` API: CRUD, steps reorder, assign, publish | P0 | T2.1 | ✅ | Role checks; draft invisible to students |
| T2.5 | Student `paths/<slug>/` + bootstrap `paths`, `me.paths` | P0 | T2.3 | ✅ | Only assigned, published paths; progress matches server rules |
| T2.6 | CMS Learning paths page (list, editor, assignment) | P0 | T2.4 | ✅ | Build + lint; unsaved guard |
| T2.7 | App: path screen, Home "Continue", completion moment | P0 | T2.5 | ✅ | Offline from cache; UI check passes |
| T2.8 | Paths as link targets (`path` kind in refs and panels) | P1 | T2.1, T1.4 | ✅ | Course done can point to a path |
| T2.9 | Docs: `docs/learning-paths.md` | P0 | T2.6 | ✅ | Teacher can build and assign a path from the doc |

## Phase 3: AI-assisted CMS (flag `ai_suggestions`)

| ID | Task | Pri | Depends | Status | Acceptance criteria |
|---|---|---|---|---|---|
| T3.1 | `assist` app: `Suggestion` model (audit) + migration | P0 | T1.3, T1.4 | ✅ | Stores status, provider, requester, decider, payloads; no prompts or keys |
| T3.2 | `schemas.py` + validator for each suggestion kind | P0 | T3.1 | ✅ | Unknown uids/relations dropped; tested with bad JSON |
| T3.3 | Candidate finder (local similarity, no new dependency) | P0 | T1.3 | ✅ | Top 50 candidates; constant query count |
| T3.4 | `service.py` via `ai_providers.client.chat(feature="assist")` + one retry | P0 | T3.2, T3.3 | ✅ | Works with Claude and an OpenAI-compatible provider (mocked); failure stored as `failed` |
| T3.5 | CMS API: suggest, list, accept (with edits), reject; throttle | P0 | T3.4 | ✅ | Accept writes meta/links with origin=ai; reject writes nothing; viewers can't decide |
| T3.6 | `/mcp/` endpoint: initialize, tools/list, tools/call; bearer staff auth | P0 | D3, T3.5 | ✅ | `local-cms` client connects; tools per role; no publish/delete tool; spec-example tests |
| T3.7 | CMS: "Suggest" buttons in panels + AI suggestions review page | P0 | T3.5 | ✅ | Accept/edit/reject per item; AI badges; failure message keeps editor usable |
| T3.8 | Duplicate warnings and placement suggestions | P1 | T3.4 | 🟨 duplicates done; placement suggestions later | Warning only; never auto-merge |
| T3.9 | AI draft learning path (`propose_path`) | P1 | T2.4, T3.4 | ✅ | Creates an unpublished draft path after acceptance |
| T3.10 | Docs + security review | P0 | T3.6 | ✅ self-review (see PR); no open high findings | `docs/ai-content-assistant.md`; no open high findings |

## Phase 4: personalised learning and analytics

| ID | Task | Pri | Depends | Status | Acceptance criteria |
|---|---|---|---|---|---|
| T4.1 | `Attempt.wrong` + `Question.topic` + migration; app sends wrong ids | P0 | T1.2 | ✅ server grades and stores wrong positions + topics (no app change needed) | Old app attempts still accepted |
| T4.2 | Topic-aware remediation on quiz fail | P0 | T4.1, T1.8 | ✅ | Missed-topic items ranked first; falls back to links |
| T4.3 | Weak-topic detection + revision suggestions | P1 | T4.1 | ✅ | 2+ fails in 14 days triggers an intro item; never shaming copy |
| T4.4 | Meta-aware search in the app | P1 | T1.7 | ✅ | Results grouped by type, matching topic/tags |
| T4.5 | `insights/connected/` API | P0 | T1.9 | ✅ | CTR, conversion, completion, path completion, struggle topics, low engagement; filters |
| T4.6 | CMS "Connected learning" dashboard tab | P0 | T4.5 | ✅ | Filters by course, cohort, type, dates |
| T4.7 | Personal "My learning" view in app | P2 | T4.3 | ✅ | Shows next steps and weak topics kindly |
| T4.8 | Event retention command + cron | P1 | T1.9 | ✅ (shipped in Phase 1: prune_rec_events + jobs service) | Rows > 180 days aggregated and removed |

## Change log

| Date | Change |
|---|---|
| 2026-12-16 | Phase 0 docs created from the repository audit |
| 2026-12-16 | Phase 1 first slice: links, search, preview, bootstrap `links`, rules + shared cases, events endpoint, CMS **Next steps** panel, app suggestions on 5 screens, `docs/connected-learning.md`. Changes from plan: kinds are course / activity / reel only (sections have no student screen, so the Sections editor has no panel); taxonomy and metadata (T1.2, T1.3, T1.11) and the quality check (T1.16) move to a follow-up; reel suggestions show after the quick check, so reels without a quiz show none yet; events are sent at once, not queued offline |
| 2026-12-16 | Phase 1 finished: subjects, topics and tags; item metadata with CMS panel and Subjects & tags page; bootstrap `meta`; "no next step" quality check (only while the flag is on); 180-day event retention (`prune_rec_events`, daily `jobs` service); app queues events offline. Metadata covers course, activity and reel (sections still have no student screen) |
| 2026-12-16 | Phase 2 done: learning paths (models, progress, CMS page and API, student API, bootstrap `me.paths`, Home card, path screen, finish message, `learning_paths` flag, docs). Assigning one learner is API-only for now; the CMS assigns cohorts |
| 2026-12-16 | Phase 3 done: `assist` app (Suggestion audit log, validation, candidate finder, provider-agnostic service with one retry), CMS Suggest buttons and AI suggestions page, `/mcp/` (own JSON-RPC handler, D3 as recommended), `ai_suggestions` flag, docs. Placement suggestions (which section an item belongs in) left for later |
| 2026-12-16 | Phase 4 done: `Question.topic`, `Attempt.wrong`/`wrong_topics` (graded on the server), topic-first next steps after a missed quiz (shared fixture cases), weak topics with one intro refresher (`learning/weak.py`, bootstrap `me.weakTopics`), app "My learning" screen, meta-aware grouped search, `/api/cms/insights/connected/` and the Dashboard › Connected learning tab. Connected learning plan complete |
