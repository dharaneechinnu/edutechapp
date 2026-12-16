# Connected learning: technical plan

Status: **Phase 0 (planning)**. Read with the [product spec](CONNECTED_LEARNING_PRODUCT_SPEC.md). Tasks and status: [tracker](CONNECTED_LEARNING_IMPLEMENTATION_TRACKER.md).

## 1. Existing architecture (what we build on)

```
mobile-app (Expo SDK 57, Expo Router, Expo Go)          cms (React + Vite)
   │  GET /api/bootstrap/  (everything, cached)            │  /api/cms/*  (staff JWT, CmsArea roles)
   │  POST /api/... engagement events                      │
   └──────────────► backend (Django 5.2 + DRF, simplejwt) ◄┘
                      content/      Course, Module (section), CourseSection, Activity(+Video/Note/Question),
                                    SectionActivity (lesson placement + unlock rules), Reel, translations
                      engagement/   LessonDone, Attempt, VideoProgress, NoteRead, QuizAnswer, ReelView, Save…
                      bundles/      CustomBundle (catalog), CustomActivity (payload per activity)
                      cohorts/      Cohort (one course), CohortMember, sessions, posts
                      cms/          viewsets, permissions (CmsArea), quality report, find-by-uid, delete impact
                      ai_providers/ AIProvider (encrypted keys, priority failover), AIUsage, client.chat()
                      mentor/       AI mentor (only current AI caller)
                      flags/        FeatureFlag (platform, version, % rollout)
```

Facts that shape the design:
- **`uid` is the cross-system reference** (module docstring in `content/models.py`); `cms/find.py` already maps uid → kind. Links and path steps should point at `(kind, uid)`.
- **The app reads everything from one bootstrap call and caches it**, and it must work offline and with no server (sample data in `mobile-app/src/data/content.ts`). Links needed for next-step cards therefore ship *inside bootstrap*. There is no per-screen fetch.
- **Completion already exists** per kind: `LessonDone` (any activity placement, returns `course_done`), `Attempt` (quiz), `VideoProgress`, `NoteRead`, `ReelView.completed`, `QuizAnswer`. Paths and recommendations derive progress from these. They don't add parallel tables.
- **Roles are area-based** (`accounts/roles.py`). Links, metadata, paths and AI suggestions all belong to the existing `content` area. Connected-learning analytics belong to `dashboard`.
- **AI is provider-agnostic** through `ai_providers.client.chat(system, messages, feature=…)`. It has failover and `AIUsage` logging without message text.
- **No MCP server exists** (product spec §2). The `local-cms` client expects `http://localhost:8000/mcp/`.
- **No frontend test tooling** in `cms/` or `mobile-app/`. Their checks are typecheck and lint, and builds for the CMS. Backend tests live in `backend/tests/` (Django test runner).

## 2. Proposed architecture

New Django app **`learning/`** owns links, metadata, paths and recommendation events, so `content/` stays the content tree. AI suggestions and the MCP endpoint live in a second new app, **`assist/`**, which depends on `learning/` and `ai_providers/`.

```
learning/
  refs.py         ContentRef(kind, uid): resolve, validate, published?, title, app route. One place, reused by everything.
  models.py       Subject, Topic, Tag, ContentMeta, ContentLink, LearningPath, PathStep, PathAssignment, RecEvent, RecDaily
  progress.py     is_done(user, ref) / done_set(user) from existing engagement tables
  recommend.py    next_steps(ref, surface, user) → ordered links (rules only)
  serializers.py, cms_views.py (/api/cms/...), views.py (/api/...)
assist/
  schemas.py      JSON schemas for each suggestion kind (validated server-side)
  service.py      build prompt from ContentRef + candidates, call ai_providers.client.chat(feature="assist"), validate, store
  models.py       Suggestion (pending/accepted/edited/rejected, audit fields)
  mcp.py          /mcp/ Streamable-HTTP JSON-RPC endpoint exposing the same tools to MCP clients
```

## 3. Content references

`ContentRef = (kind, uid)` with kinds `course`, `section`, `activity`, `reel`, `path`. Activity sub-type (video / notes / quiz / custom) comes from `Activity.type` and is not part of the ref.

**Why (kind, uid) and not Django `GenericForeignKey`:** uids are already the documented stable reference, survive copying between environments, appear in CMS share links, and need no `django_content_type` coupling. Cost: no DB-level foreign key. That is handled by:
- validation on write (`refs.resolve` refuses unknown or self refs),
- cleanup on delete: a `post_delete` signal on each content model removes its links, meta and path steps,
- `cms/usage.py` delete-impact gaining a "links and path steps" count, so staff see the loss first.

Alternative considered: one nullable FK column per kind (`course`, `activity`, `reel`…) with a check constraint. It gives real FKs but adds 5+ columns per table, and every new kind needs a migration on three tables. Rejected for that reason.

## 4. Database changes

All new tables, so **existing tables are untouched in Phase 1–3**. Phase 4 adds one nullable column to `Attempt`. Every model gets `uid`, `created`, `updated`, `created_by`, `updated_by` like the existing ones.

### Phase 1
| Model | Fields | Notes |
|---|---|---|
| `Subject` | name, slug, order | CMS-managed list (Maths, Science, Python…) |
| `Topic` | subject FK, parent FK (null = topic, set = subtopic), name, slug, order | Two levels only |
| `Tag` | name (normalised lower-case, unique) | Free tags, merged on save |
| `ContentMeta` | kind, uid (unique together), description, subject FK, topic FK, subtopic FK, tags M2M, objectives JSON list, difficulty (intro/core/stretch), audience (school/college/any), class_from, class_to, minutes, `origin` JSON {field: "staff"/"ai"}, `reviewed` bool | One row per item, created lazily. Existing `Course.level`, `Course.outcomes` and `Reel.topic` stay; the serializer prefers meta and falls back to them |
| `ContentMetaTranslation` | meta FK, language FK, description, objectives | Same pattern as the other `*Translation` models |
| `ContentLink` | source_kind, source_uid, target_kind, target_uid, relation, order, note (≤120), `origin` (staff/ai), suggestion FK (null) | Unique (source, target, relation); check source ≠ target; index (source_kind, source_uid) and (target_kind, target_uid) |
| `ContentLinkTranslation` | link FK, language FK, note | |
| `RecEvent` | user FK (null), device (≤64), link FK (SET_NULL), surface, event (opened/completed), created | Opened and completed only |
| `RecDaily` | date, link FK, surface, shown (int) | Shown counts aggregated per day (no per-view rows) |

### Phase 2
| Model | Fields | Notes |
|---|---|---|
| `LearningPath` | extends `content.Base` (uid, slug, is_published, order, audit), title, description, completion (all_required / percent), completion_percent | Gets `ContentMeta` like any item |
| `PathStep` | path FK, kind, uid, order, required bool, requires_step FK self (null), min_score (null) | Step = one ContentRef; rules mirror `SectionActivity` |
| `PathAssignment` | path FK, cohort FK (null), user FK (null), assigned_by, created | Check: exactly one of cohort / user |
| `LearningPathTranslation` | path FK, language FK, title, description | |

### Phase 3
| Model | Fields | Notes |
|---|---|---|
| `assist.Suggestion` | kind (metadata/tags/objectives/links/placement/duplicate/path), target_kind, target_uid, payload JSON (validated), status (pending/accepted/edited/rejected/failed), provider_label, model, requested_by, decided_by, decided_at, edited_payload JSON, error class | **This is the audit log for AI-assisted changes.** No API keys or raw prompts stored |

### Phase 4
- `engagement.Attempt.wrong` — JSON list of question ids answered wrong (nullable, default empty). Existing attempts are unaffected.
- `Question.topic` FK → `learning.Topic` (nullable), so mistakes map to topics.

## 5. Logic

### 5.1 Recommendations (rules, no ML)
`next_steps(ref, surface, user)`:
1. Take links from `ref` with the relations allowed for the surface:
   - reel → `next`, `related`, `practice`
   - lesson → `prerequisite` (shown before starting, only if not done), `related`, `practice`
   - quiz fail → `alternative`, `practice`
   - quiz pass / activity done → `next`, `advanced`
   - course done → `next`, `advanced`
2. Drop targets that are unpublished or locked for this user (reuse `content/unlock.py`).
3. Sort: not-done before done, then link `order`. Keep 3.
4. **Phase 4 additions:** on quiz fail, prefer targets whose `ContentMeta.topic` matches topics of wrong questions; fall back to links. If a topic has 2+ failed attempts in 14 days, add one `intro`-difficulty item on that topic (weak topic).

The same function runs **in the app** for offline use. Bootstrap ships links and meta, and a TypeScript port in `mobile-app/src/store/nextSteps.ts` runs rules 1–3. The server version backs analytics and the CMS preview. Both are tested against the same fixture cases.

### 5.2 Learning paths
- Step done = `progress.is_done(user, step.ref)`: activity → any `LessonDone` for its placements, or `Attempt` with score ≥ `min_score` for quizzes; reel → `ReelView.completed` or `QuizAnswer`; course → every placement done (same rule as `course_done` in `LessonDone`); path → path complete.
- Step open = previous required step done (or `requires_step` done) plus min score. The locked reason uses the existing unlock message wording.
- Path visible to a learner when published and assigned to them or to a cohort they belong to.
- **Why not reuse Course:** courses can't hold reels or other courses, and cohorts are bound to one course. A path is the cross-course layer. Courses keep working unchanged.

### 5.3 AI suggestions (provider-agnostic)
1. Content admin presses "Suggest" (or an MCP client calls a tool). The server builds context: the item's text (title, description, notes sections, quiz prompts, bundle manifest description, reel description; never learner data) plus **candidates**, the 50 most similar existing items by a cheap local score (shared tags/topic, title token overlap via `difflib`).
2. It calls `ai_providers.client.chat(system, messages, feature="assist", user=staff)` and asks for **JSON only** matching `assist/schemas.py`.
3. It parses and validates. Unknown uids, wrong relation names and over-long text are dropped. On invalid JSON it retries once with the validation error, then stores `status=failed`.
4. It saves a `Suggestion` (pending). The CMS shows it and the admin accepts, edits or rejects it. Accept writes `ContentMeta` / `ContentLink` with `origin=ai` and links the suggestion.
5. Duplicate detection: local score ≥ threshold *and* AI confirmation, shown as a warning only. Nothing is ever merged automatically.

Rate limit: N suggestion calls per staff per hour (DRF throttle scope `assist`). `AIUsage` already records cost per feature.

## 6. API

### Student (`/api/`)
| Method | Path | Change |
|---|---|---|
| GET | `/api/bootstrap/` | **Modified (additive):** `links: [{id, source, target, relation, order, note}]`, `meta: {"<kind>:<uid>": {subject, topic, tags, difficulty, minutes, description}}`, Phase 2 `paths: [...]` and `me.paths` progress. Old apps ignore the new keys |
| POST | `/api/recs/events/` | **New:** batch `[{link, surface, event}]` (opened / completed; shown counts as `{link, surface, shown:n}`). Anonymous allowed with device id, like `ReelView`. Throttled |
| GET | `/api/paths/<slug>/` | **New (P2):** path with steps, done and locked state for the user |
| POST | `/api/exercises/<slug>/attempts/` | **Modified (P4, additive):** optional `wrong: [question_id]` |

### CMS (`/api/cms/`, `CmsArea`, area `content` unless noted)
| Method | Path | Purpose |
|---|---|---|
| GET/POST/PATCH/DELETE | `subjects/`, `topics/`, `tags/` | Taxonomy (P1) |
| GET/PUT | `meta/<kind>/<uid>/` | Read and save metadata (P1) |
| GET/POST/PATCH/DELETE | `links/` (filter `source=kind:uid`, `target=kind:uid`) | Manage links; bulk reorder `POST links/reorder/` (P1) |
| GET | `links/preview/<kind>/<uid>/?surface=` | What a student would see (P1) |
| GET | `search/?q=&kind=` | Cross-type item picker for links and paths (P1; reuses `find.py` KINDS) |
| CRUD | `paths/`, `paths/<id>/steps/`, `paths/<id>/assign/` | Learning paths (P2) |
| POST | `assist/suggest/` `{kind, target}` | Ask AI (P3) |
| GET/POST | `assist/suggestions/`, `assist/suggestions/<id>/accept|reject/` (accept takes an optional edited payload) | Review queue (P3) |
| GET | `insights/connected/?days=&course=&cohort=&type=` | Analytics (P4, area `dashboard`) |

All inputs go through DRF serializers: relation and kind enums, uid exists, length limits, and `note` as plain text (security rule: user content is text, never HTML).

## 7. MCP endpoint (Phase 3)

**Goal:** make the existing `local-cms` client config work, and let any MCP client (Claude Code, Claude Desktop, other agents) manage content with the **same permissions and review flow** as the CMS.

- Route: `/mcp/`, MCP **Streamable HTTP** transport (JSON-RPC 2.0 over POST, `initialize`, `tools/list`, `tools/call`).
- Auth: `Authorization: Bearer <staff access JWT>` (simplejwt, same as the CMS) or, later, a per-staff MCP token stored hashed. Every tool checks `accounts.roles.can(user, "content", write=…)`. Content viewers get read tools only.
- Tools (thin wrappers over the services above, so there is one code path):
  - read: `search_content`, `get_content`, `list_links`, `list_taxonomy`, `quality_report`, `list_suggestions`
  - propose (always create a pending `Suggestion`): `propose_metadata`, `propose_links`, `propose_path`, `flag_duplicate`
  - decide (content admin and up): `accept_suggestion`, `reject_suggestion`
  - **No tool publishes content or deletes items.** Publishing stays a person's action in the CMS.
- Structured outputs: each tool declares `inputSchema` / `outputSchema` from `assist/schemas.py`. Inputs are validated before any write.
- The server-side assistant (§5.3) does **not** depend on MCP. Providers without tool use (most OpenAI-compatible ones) still work through `chat()` plus JSON validation. MCP is an extra door, not a requirement.

**Decision to confirm before Phase 3:** implement the JSON-RPC handler ourselves (~200 lines, no new dependency, sync Django) **or** add the official `mcp` Python SDK (spec-complete, but async/ASGI and a new dependency). Recommendation: our own minimal handler for `initialize` / `tools/list` / `tools/call`, with tests against the MCP spec examples. The SDK stays an option if we later need resources, prompts or streaming.

## 8. Frontend changes

### Student app (`mobile-app/`, must stay Expo Go compatible, no new native modules)
- `api/endpoints.ts`: new bootstrap types, `recEvents()`, `path()`.
- `store/ContentStore.tsx`: keep `links`, `meta` and `paths` in content and cache; bump `CACHE_KEY` to `v3`; add sample links to `data/content.ts` so no-server mode shows the feature.
- `store/nextSteps.ts`: rules from §5.1; `store/recEvents.ts`: queue events offline and flush on reconnect (same pattern as other queued actions).
- `components/NextSteps.tsx`: shared card list (one primary, max 3; skeleton; hidden when empty), using `Txt`/`Card`/tokens per `DESIGN.md`.
- Surfaces: `(tabs)/reels.tsx` (after quick check), `player/[id].tsx`, `note/[id].tsx`, `exercise/[id].tsx` (custom activity done), `result.tsx` (pass/fail sets), `course/[id].tsx` (100%), Home "Continue path" (P2), `path/[slug].tsx` (P2), `search.tsx` meta-aware grouping (P4).
- Strings in `i18n/strings.ts` (English + Tamil).

### CMS (`cms/`)
- Shared `components/ConnectionsPanel.tsx`, used in the Activities, Reels, Courses and Sections editors: outgoing links grouped by relation, drag to reorder, item picker (`search/`), incoming links list, student preview.
- Shared `components/MetadataPanel.tsx`: fields from §4, with "AI" badges and a Reviewed toggle.
- New pages: **Taxonomy** (subjects, topics, tags), **Learning paths** (list, editor, assignment to cohorts/learners) (P2), **AI suggestions** review queue (P3).
- Dashboard: "Connected learning" tab (P4).
- Unsaved-changes guard (`useDirty`), save state and keyboard shortcuts as in existing editors; documented in `docs/cms-guide.md`.

## 9. Analytics events (minimal data)

| Event | Stored as | Why |
|---|---|---|
| Recommendation shown | `RecDaily.shown` count per link, surface and day | CTR denominator, no per-user rows |
| Recommendation opened | `RecEvent` (user or device, link, surface) | CTR |
| Recommended item completed | `RecEvent` completed, written by the app when the opened target finishes within the same session/day | Conversion |
| Content started / completed, quiz score, activity completed | **Existing** tables (`VideoProgress`, `LessonDone`, `Attempt`, `NoteRead`, `ReelView`) | Reused, not duplicated |
| Incorrect answers | `Attempt.wrong` (P4) | Weak topics, remediation |
| Path progress | Derived from the above | No new table |

Retention: `RecEvent` rows older than 180 days are aggregated into `RecDaily` and deleted (management command, cron in `deploy/`).

## 10. Security and permissions

- Roles: everything authoring-related uses area `content`; analytics uses `dashboard`; learner-level drill-downs stay in `learners` (Admin only), consistent with `accounts/roles.py`.
- Student endpoints never expose quiz answers before submission (existing rule). Links and meta carry no answers.
- `note`, descriptions and objectives are plain text, escaped everywhere.
- AI context sends content only, never learner names, phones or answers. Keys stay encrypted server-side (`ai_providers/crypto.py`). `Suggestion` stores no prompts or keys.
- MCP: bearer staff token, role checks per tool, throttled, no publish or delete tools, every write is a pending suggestion; audit fields on `Suggestion`.
- Children's data: recommendation events are minimal and used only for learning, never ads or tracking (DPDP Act 2023, `.claude/rules/security-privacy.md`).
- Run `/curiomate-security` on Phase 1 (new public endpoint) and Phase 3 (AI + MCP).

## 11. Testing strategy

Backend (`backend/tests/`, Django runner, `tests/factory.py`):
- `test_learning_links.py`: CRUD, validation (self link, duplicate, unknown uid, bad relation), role matrix (viewer read-only, content admin write), delete cleanup, delete-impact counts.
- `test_learning_meta.py`: taxonomy, tag normalisation, translations fallback.
- `test_bootstrap_links.py`: links and meta present, unpublished targets hidden, query count does not grow with items.
- `test_recommend.py`: surface rules, locked and done ordering, cap of 3; shared JSON fixtures also used to check the TS port.
- `test_rec_events.py`: batch, anonymous device, throttle, aggregation command.
- P2 `test_paths.py`: step done per kind, locks, completion modes, assignment visibility (cohort member vs not).
- P3 `test_assist.py`: provider mocked; valid / invalid JSON / retry / failure; accept writes with origin=ai; reject writes nothing; permissions. `test_mcp.py`: initialize, tools/list per role, tools/call validation, no publish tool, auth required.
- P4 `test_insights.py`: CTR and conversion maths, filters.

Frontend: no test runner exists. Checks are `npm run typecheck && npm run lint` (app) and `npm run build && npm run lint` (CMS), plus UI checks in the real app (`curiomate-ui-checker`) at 360px and desktop, light and dark, English and Tamil. Adding a test runner is out of scope unless the team wants it.

Regression: the full existing suite (`python manage.py test tests`) must stay green. Custom bundles are untouched (`test_custom_bundles.py`).

## 12. Phases

| Phase | Delivers | Flag |
|---|---|---|
| 1. Foundation | `learning` app, refs, taxonomy, meta, links, CMS panels, bootstrap links, `NextSteps` on reel / lesson / result / course, rec events | `connected_learning` |
| 2. Paths | paths, steps, assignment, progress, Home continue, path screen | `learning_paths` |
| 3. AI-assisted CMS | `assist` app, suggestions and review queue, provider-agnostic prompts, `/mcp/` endpoint | `ai_suggestions` |
| 4. Personal + analytics | per-question mistakes, topic remediation, weak topics, revision, meta-aware search, insights dashboard | `connected_learning` (+ sub-flags) |

## 13. Dependencies and risks

| Risk | Impact | Mitigation |
|---|---|---|
| Bootstrap size grows with links and meta | Slower first load on budget phones | Ship only published, compact fields; measure payload; move meta to a lazy endpoint if > 50 KB gzip |
| Links to deleted content (no FK) | Broken cards | `post_delete` cleanup + nightly integrity check in `quality.py` |
| Teachers don't add links → empty surfaces | Low impact | Phase 3 AI suggestions; quality report "no next step" `should` check |
| Paths confused with courses | Staff confusion | Clear CMS copy; docs in `docs/learning-paths.md` |
| AI hallucinated uids or relations | Bad links | Strict schema validation against candidates; human acceptance required |
| MCP spec drift | Client incompatibility | Minimal surface (tools only), spec-example tests; SDK fallback |
| Cache key change | One-time reload | Bump to `v3`, fall back to sample data, as before |
| Expo SDK 58 upgrade lands during the work | Type changes in React Native 0.88 | Land the upgrade as its own PR first; connected-learning app code adds no new packages |
