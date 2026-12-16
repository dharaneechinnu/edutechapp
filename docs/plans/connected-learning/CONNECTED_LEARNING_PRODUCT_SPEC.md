# Connected learning: product spec

Status: **Phase 0 (planning)**. Based on an audit of `main` at commit `1470aa0` (after PR #21, content quality checks).
Companion docs: [technical plan](CONNECTED_LEARNING_TECHNICAL_PLAN.md), [implementation tracker](CONNECTED_LEARNING_IMPLEMENTATION_TRACKER.md).

## 1. Vision

Curiomate today is a set of good parts: courses, reels, quizzes, notes, custom bundle activities, cohorts and an AI mentor. They don't point to each other. A student who finishes a reel, fails a quiz or completes a course has to work out what to do next on their own.

**Core principle: every learning interaction ends with one clear, relevant next step.** Teachers choose those steps in the CMS, and AI helps them choose faster. The app never shows random "more content" just to keep a student scrolling (`PRODUCT.md` principle 1, `.claude/rules/product-experience.md`, ethical engagement).

**Job stories**

- *Student:* When I finish something, I want to see the one next thing that helps me, so I keep learning without searching.
- *Student:* When I get a quiz wrong, I want a short explanation or practice on that exact topic, so I can fix it before moving on.
- *Teacher / content admin:* When I add content, I want to connect it to what already exists in a few clicks (with AI suggestions), so students find it and I don't redo work.
- *Institution admin:* When I look at the dashboard, I want to see whether the next steps are working, so I can fix weak content.

**Main success measure:** the share of finished items (activity, reel, quiz, course) followed by a started next step within 24 hours ("next-step rate"). Supporting measures: recommendation click-through, recommendation-to-completion conversion, quiz retry pass rate after remediation, and learning path completion.

## 2. What exists today (from the repository)

| Area | What exists | Where |
|---|---|---|
| Content tree | Course → Section (`Module`, shared across courses via `CourseSection`) → Activity placement (`SectionActivity`, the app calls it a "lesson") | `backend/content/models.py` |
| Content types | `Activity.type`: video, notes (note / PDF / slides), quiz, custom bundle. `Reel` is a separate model with an inline quick check | `content/models.py`, `bundles/models.py` |
| Permanent ids | Every course, section, activity, placement and reel has a `uid` (UUID) meant for cross-system references; `cms/find.py` resolves a uid to its kind | `content/models.py`, `cms/find.py` |
| Metadata | Course: `tag` (track), `level`, `hours`, `outcomes`, `ideas`. Reel: `topic`, `description`. Activity: `meta` (short line), `xp`. **No subject, topic taxonomy, tags, objectives or difficulty on activities and reels** | `content/models.py` |
| Ordering and unlocks | Course `unlock_mode` (in order / open); placement rules `available_from`, `required_item`, `required_min_score` | `content/unlock.py`, `docs/course-rules.md` |
| Progress | `LessonDone`, `Attempt` (score / total / seconds, **not per question**), `VideoProgress`, `NoteRead`, `QuizAnswer` (reel quick check), `ReelView` (watch time, completed) | `backend/engagement/models.py` |
| Cohorts | A cohort follows **one** course; members, live sessions, posts, leaderboard | `backend/cohorts/` |
| Roles | Super admin, Admin, Content admin, Content viewer, with per-area access (dashboard, content, comments, learners, settings, team) | `backend/accounts/roles.py`, `cms/permissions.py` |
| Content quality | Report of missing or broken content (must / should) | `backend/cms/quality.py` |
| Analytics | CMS dashboard: totals, daily series, top reels by likes and comments | `cms/views.py` `StatsView` |
| AI | Provider-agnostic client with failover across Claude and OpenAI-compatible providers, encrypted keys, `AIUsage` (no message text). Used by the AI mentor only | `backend/ai_providers/`, `backend/mentor/` |
| Feature flags | Per platform, version and percentage rollout | `backend/flags/`, `docs/feature-flags.md` |
| Student app | Home, Courses, Reels, Settings tabs; course, player, note, exercise, result, search, saved, mentor, cohort screens. Loads everything with one `GET /api/bootstrap/`, caches it, and works with no server using sample data | `mobile-app/src/app/`, `mobile-app/src/store/ContentStore.tsx` |

### MCP finding (important)

The brief says "our CMS already supports MCP integration". **No MCP server exists in the code on any branch.** What exists:

- A Claude Code client entry named `local-cms` in the developer's `~/.claude.json`, pointing at `http://localhost:8000/mcp/`.
- The Django backend serves **no** `/mcp/` route (`backend/config/urls.py`), so that client fails to start every session.
- The AI that does run in production is the server-side provider client (`ai_providers/client.py`), used by the mentor.

So the "AI-assisted CMS" phase must **build** the MCP endpoint rather than extend one. It should reuse the provider client, roles and audit patterns that already exist. See the technical plan, section 7.

## 3. What we will add

1. **Content links**: teacher-configured connections between any two content items (related, prerequisite, next step, previous step, alternative explanation, practice, advanced).
2. **Content metadata**: subject, topic, subtopic, tags, learning objectives, difficulty, audience, estimated minutes and description on every item, with review state.
3. **Contextual next steps in the app** at the moments that matter: after a reel, on a lesson, on the quiz result (pass and fail), after a custom activity, on course completion and in search.
4. **Learning paths**: ordered journeys that mix courses, activities and reels, with prerequisites and completion rules, assignable to cohorts or learners.
5. **Learning events**: recommendation shown / opened / completed, plus per-question quiz mistakes. Only what improves next steps.
6. **AI-assisted CMS**: AI drafts metadata, tags, objectives, links, duplicate warnings and draft paths. **Everything lands as a suggestion that a content admin accepts, edits or rejects.** Works with any configured provider, and through an MCP endpoint for MCP clients.
7. **Connected learning analytics** for admins.

## 4. User journeys

**Reel → lesson (student, Phase 1).** Ravi, Class 9, watches a 60-second reel on photosynthesis and answers its quick check. Under the reel actions, a "Next step" card shows "Lesson: Light and dark reactions · 6 min". He taps it and the lesson opens. If the teacher set no link, nothing extra shows. There is no filler.

**Quiz mistake → help (student, Phase 1 → 4).** Meena scores 2/5 on "Loops". The result screen keeps its "why" explanations and adds "Need another way to see it?", listing the quiz's *alternative explanation* and *practice* links. Phase 4 narrows these to the topics of the questions she missed.

**Activity done → next level (student, Phase 1).** After a custom "array sort" simulation, the app shows the *next step* link and, if present, an *advanced* challenge.

**Course done → what's next (student, Phase 1/2).** The course screen at 100% shows the course's *next step* course or path and a project.

**Learning path (student, Phase 2).** A cohort is assigned "Python beginner path" (video → lesson → simulation → quiz → challenge). Home shows "Continue: Loops simulation (step 5 of 7)". Steps the student hasn't reached show why they are locked ("Finish step 4 first").

**Connect content (content admin, Phase 1).** In the activity editor, a "Connections" panel lets Priya search any item and add it with a relation type and order, then preview the student's next-step card. The same panel shows "Used as a next step by …" (incoming links).

**AI suggestions (content admin, Phase 3).** Priya uploads a JS arrays bundle and presses "Suggest details". The AI fills subject, topic, tags, objectives and difficulty as drafts, plus five suggested links with reasons and one possible duplicate. She accepts three links, edits the tags and rejects the rest. The audit log records who accepted what and which provider drafted it.

**Is it working? (admin, Phase 4).** The dashboard's "Connected learning" tab shows the next-step rate, the top recommended items, click-through and completion per link, path completion and the topics with the lowest quiz scores, filtered by course and cohort.

## 5. Feature requirements

### A. Content links (Phase 1)
- Link any two items among: course, section, activity (video, notes, quiz, custom), reel, learning path (Phase 2). One relation type per link; optional short note shown to students ("Watch this first").
- Relations: `related`, `prerequisite`, `next`, `previous`, `alternative`, `practice`, `advanced`.
- Ordered per source and relation. A self-link, a duplicate link, or a link to unpublished content shown to students are refused or hidden.
- Deleting content removes its links. The existing delete-impact view (`cms/usage.py`) lists them first.
- Only roles with write access to the `content` area can change links. Viewers can see them.

### B. Metadata (Phase 1 fields, Phase 3 AI)
- Fields: description, subject, topic, subtopic, tags, learning objectives, difficulty (intro / core / stretch), audience (school / college / any + optional class range), estimated minutes.
- Subjects and topics come from a CMS-managed list, so filters and analytics stay clean. Tags are free but normalised.
- English required; Tamil optional per field with English fallback (`docs/content-structure.md` translation rule).
- Each field records whether a person or the AI wrote it, and whether it was reviewed.

### C. Contextual next steps (Phase 1, refined in 4)
- Surfaces: reel (after the quick check), lesson screens (video, notes, custom), quiz result (pass: `next` / `advanced`; fail: `alternative` / `practice`), course 100%, search results (Phase 4: grouped by type through metadata).
- At most 3 cards per surface, with one primary. Hidden when there are none, when the target is unpublished, or when it is already done (done items show only if nothing else is left).
- Works offline from the cached bootstrap; opening a link that needs the network shows the usual offline state.
- Loading uses skeletons. Errors keep the screen usable without cards.

### D. Learning paths (Phase 2)
- Admin: create, order steps (any content kind), mark steps required or optional, set step prerequisites and minimum quiz score, set path completion (all required steps / a percent), assign to cohorts or learners, save as draft and publish.
- Student: path page with progress and locked reasons, "Continue" on Home, completion moment with the path's `next` link.

### E. Events (Phase 1 basic, Phase 4 full)
- Recommendation opened and completed (Phase 1). Shown counts are kept as daily counts, not per-view rows.
- Per-question wrong answers on quiz attempts (Phase 4).
- Path step started and completed: derived from existing progress tables, not duplicated.

### F. AI-assisted CMS (Phase 3)
- From any content editor, or for a batch: suggest metadata, tags, objectives, difficulty, links, placement (course / section / path) and possible duplicates.
- Suggestions are stored, reviewable (accept / edit / reject) and audited. Nothing is published or linked without a person accepting it.
- Works with every provider set up in `AIProvider`, not only Claude. MCP clients get the same tools through `/mcp/`, with the same roles.
- Failures show "AI couldn't help right now" and keep the editor working. Retries are bounded. Keys never leave the server.

### G. Analytics (Phase 4)
Most viewed and most completed content, completion rates, quiz performance, activity completion, most recommended content, click-through, recommendation-to-completion, path completion, struggle topics and low-engagement content. Filter by course, cohort, content type and date range.

## 6. Scope

**In scope:** everything above, phase by phase, behind feature flags (`connected_learning`, `learning_paths`, `ai_suggestions`).

**Not in scope (now):**
- Predictive or ML recommendation models, embeddings or vector databases. Phase 4 uses rules on real data first.
- A new CMS or a chat-style CMS replacement.
- Automatic publishing or linking by AI.
- Parent accounts, payments, and leaderboards for paths.
- Changing how custom bundles run (the `lms:init` contract stays the same).

## 7. Open product decisions

1. **Paths and courses overlap.** A course is already an ordered list of activities with unlock rules. A path adds what courses can't do: crossing courses and including reels. Recommendation: build paths as their own model and keep courses unchanged (technical plan §5.2).
2. **Quiz remediation granularity.** Phase 1 links at quiz level; per-question topics come in Phase 4 once mistakes are stored per question.
3. **App language.** `ContentStore.tsx` says the app is English-only today while `CLAUDE.md` requires English and Tamil. New student-facing strings will be added to the i18n files in both languages either way.
