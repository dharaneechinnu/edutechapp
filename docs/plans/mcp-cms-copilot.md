# Plan: MCP automation + CMS form coach

Status: draft for review. Nothing is built yet.
Reference studied: `victopia-labs/Poornatha%20Learning%20App` (`cms-mcp/`, `backend/mcp/`, `.claude/rules/mcp-tools.md`).

## 1. What we already have (do not rebuild)

| Piece | Where | What it does |
|---|---|---|
| MCP endpoint `/mcp/` | `backend/assist/mcp.py` | Hand-written JSON-RPC, staff JWT, 120 calls/min, 12 tools, behind flag `ai_suggestions` |
| Suggestion queue | `backend/assist/` (`Suggestion`, `schemas.py`, `service.py`) | Propose, validate, a person accepts or rejects, audit trail |
| Quality checks | `backend/cms/quality.py` (`CHECKS`, `GET /api/cms/quality/`) | "To fix" / "To improve" per course, section, activity, reel |
| Games | `backend/bundles/` (`CustomBundle`, `CustomActivity`, `scoring.py`, `games.py`) | A game is an Activity of type `custom` with a bundle and a scoring rule |
| Learner notifications | `content.Notification` | title, sub, icon, link |

Today's MCP can **read** content and **propose metadata, links, paths, duplicates**. It cannot **create or edit** a video, section, course or game, and nothing checks a form while the editor is still filling it in.

## 2. What the reference does that we should copy

1. **One module per tool family**, each with `register()`, listed in one tuple (`_TOOL_FAMILIES`). A new family is one file plus one line. Ours is one big `run()` with an `if` chain, which will not scale past about 25 tools.
2. **Scopes per tool** (read / write / publish / admin), enforced in one place, not per tool.
3. **Pending checklist** (`content_quality_pending_course`): every missing piece of a course and everything inside it, each with a `check`, a `severity`, a plain message and a `fix_url`. This is the model for our form coach.
4. **Schema discovery** (`cms_field_schema`): the model reads required fields, max lengths and choices from the live API before writing, so it never guesses.
5. **Server-mode rules** worth keeping: no file paths (accept URLs), no per-request module globals, error messages that name a recovery the caller can really do, nothing publishes.
6. **Export / import with a signed token** for copying content between environments (later, not now).

Keep our own strengths: the suggestion queue with human accept, text sanitising in `schemas.py`, and the learner-data blackout (the assistant never sees names, phones or answers).

## 3. MCP tools to add

Rule for all of them: **a write makes a draft or a pending suggestion. Nothing publishes or deletes.** Every write takes `dry_run` (default true for AI callers) and returns what would change.

Split `assist/mcp.py` into `backend/assist/mcp_tools/<family>.py`, each with a `TOOLS` dict, merged in one registry. Add a test that fails on duplicate tool names.

| Family | Tools | Notes |
|---|---|---|
| `schema_tools` | `field_schema(type)` | Returns required, optional, max lengths, choices, for `course`, `section`, `video`, `notes`, `quiz`, `game`, `reel`, `notification`. Built from the serializers, so it never drifts |
| `course_tools` | `course_get_tree`, `course_create_draft`, `course_update`, `course_reorder_sections` | Draft only. `is_published` stays false |
| `section_tools` | `section_create`, `section_attach_activity`, `section_set_unlock_rule` | Unlock rule uses `required_item` and `required_min_score` |
| `video_tools` | `video_create_draft`, `video_set_media`, `video_check_media` | `video_url` is an https link or a `/media/` path. `video_check_media` reuses `_local_file_missing`. Duration is read from the file when possible |
| `quiz_tools` | `quiz_create_draft`, `quiz_add_questions`, `quiz_lint` | `quiz_lint` = answer index inside options, a "why" on every question, no two identical options |
| `game_tools` | `game_list_bundles`, `game_create_draft`, `game_check_bundle`, `game_scoring_preview` | Game = `custom` activity + bundle. `game_check_bundle` runs `bundles/builder` checks and `scoring.check` and reports; it never uploads a file from a path |
| `translation_tools` | `translation_missing`, `translation_propose` | Fill the optional language rows; English stays the source |
| `coach_tools` | `coach_check_form`, `coach_pending_course`, `coach_connect_suggestions` | See section 4 |
| `notify_tools` | `notification_suggest`, `notification_draft` | See section 5 |

Safety, on top of what exists: validate through the same serializers the CMS uses (never write fields directly), cap sizes, strip markup, log every call with the staff user and tool name, keep the 120/min limit, and add a stricter limit for write tools.

## 4. The form coach: missing data, noise, cross-feature links

Goal: when a CMS editor fills a form, tell them what is missing, what looks wrong, and what it should connect to, **before** they save. It advises; it never blocks a save.

### 4.1 One endpoint, two callers

`POST /api/cms/coach/check/ {type, draft: {...fields}, uid?}` returns:

```json
{
  "score": 72,
  "must":   [{"check": "video_missing", "field": "video_url", "message": "...", "fix": "..."}],
  "should": [{"check": "duration_missing", "field": "duration", "message": "..."}],
  "noise":  [{"check": "title_placeholder", "field": "title", "message": "Looks like a placeholder: \"test 1\""}],
  "connect":[{"check": "no_next_step", "message": "Nothing follows this video", "action": {"open": "next-steps"}}]
}
```

The same function backs the MCP tool `coach_check_form`, so the CMS and an AI client see identical advice. Extend the existing `CHECKS` table in `cms/quality.py` instead of making a second table (a released key is never renamed).

### 4.2 Checks, by group

**Missing (extend what exists)**: cover picture, outcomes, subject/topic/tags (`ContentMeta`), difficulty, minutes, translation for each active language, thumbnail, "why" on each question, takeaway on notes.

**Noise (new, deterministic, no AI needed)**:

- Placeholder or junk text: `test`, `asdf`, `lorem ipsum`, `untitled`, a title that is only digits or symbols, repeated characters.
- Title and description identical, or description shorter than about 20 characters.
- Duplicate or near-duplicate title (reuse `assist/candidates.py`, difflib).
- Quiz noise: duplicate options, the right answer always option 1 across a quiz, an option left blank, a prompt that is only a number.
- Duration that does not match the file (a "5:00" default that was never changed) or `meta` text that disagrees with the real length.
- Tags that are near-copies of each other (`python`, `Python`, `python3`), more than 10 tags, a tag that is a stop word.
- Text with learner data in it (phone number, email) in a content field. This is a privacy check, so it is `must`.
- Tamil/English mix-ups: a "Tamil" translation that is identical to the English text.
- Game bundle: no scoring rule, max score that cannot be reached, bundle with no `index.html`.

**Cross-feature connect (the "user experience points")**: for each item, ask whether it is a dead end.

| Item | Prompt to the editor |
|---|---|
| Video, notes | No quiz or practice after it. Suggest `practice` link |
| Quiz | A question misses with no topic set. Set `Question.topic` so a wrong answer points to revision |
| Any activity | Not in any section, or in a section of an unpublished course (learners can never reach it) |
| Course | Not in any learning path, no cohort assigned |
| Reel | No linked full lesson |
| Game | Not linked from a course lesson, so it only shows in Practise; no leaderboard badge copy |
| Item with a subject | No prerequisite or next step in the same topic |

Connect suggestions come from the existing `links` and `path` suggestion kinds, so accepting one goes through the review queue as today.

### 4.3 How the editor sees it

- **While typing**: debounce 800 ms, call `coach/check` with the draft. Show a small "Needs attention" box at the top of the editor (the place the current quality box already sits), grouped *To fix*, *To improve*, *Looks odd*, *Connect it*. Each row has a button that jumps to the field.
- **On Save**: a one-time sheet "3 things still missing. Save as draft anyway?" Default action is *Save as draft*. Publish is the only action that asks twice.
- **Trust marks**: anything the AI filled stays marked **AI** until a person saves it (already true for suggestions).
- **Quiet by default**: show at most 5 rows; collapse the rest. Never show the same row again after the editor dismisses it for that item.

### 4.4 Where AI is used and where it is not

Deterministic checks (missing, noise, links) run with no AI call and cost nothing. AI is used only for: writing a missing description, objectives and tags; picking a subject/topic; suggesting next steps and prerequisites; judging "does this translation read as the same meaning". Those go through the existing `assist` provider and the 30/hour limit.

## 5. Notification suggestions for the CMS team

Two different things, kept separate:

**A. Nudges to staff (inside the CMS)**

| Trigger | Message | Where |
|---|---|---|
| Item saved with `must` problems | "Saved as draft. 2 things block learners." | Toast after save |
| Course has sections but none published | "This course opens empty." | Dashboard, Needs your attention |
| Draft untouched for 7 days | "3 drafts waiting. Oldest: ..." | Dashboard digest |
| New item has no connections | "Nothing links to this yet." | Editor box |
| Translation missing for a language that has learners | "Tamil learners see English for 12 items." | Dashboard |

Build as one `staff_nudges()` read function (like `quality.report()`), cached 60 s, plus a daily digest later. No new push channel in v1.

**B. Learner notifications (the `Notification` model)**

`notification_suggest(item)` proposes `title` (80), `sub` (120), `icon`, `link` for a newly published course, video or game, for a person to approve. Rules: no learner names, one notification per item, `link` must be a real app route, never auto-published, never sent at night (leave timing to the existing scheduler).

## 6. Delivery order

| Phase | Ship | Check |
|---|---|---|
| 1 | Split `assist/mcp.py` into families + registry + duplicate-name test. Add `field_schema`. | Existing `tests/test_assist.py` still passes |
| 2 | `coach/check` endpoint with the missing + noise checks. CMS editor box. Flag `form_coach`. | Fixed query count test like `tests/test_quality.py`; checks for each activity type |
| 3 | Draft-creating tools: video, quiz, section, course. All `dry_run` first. | Role tests: viewer cannot write; no tool publishes |
| 4 | Game tools + bundle check. Connect suggestions. | Game bundle fixtures: bad zip, no `index.html`, bad scoring |
| 5 | Staff nudges + learner notification suggestions. | Rate and privacy tests |

Each phase ships behind a flag and with docs under `docs/` (this repo's rule: Definition of done, items 3 to 6).

## 7. Open questions for you

1. **Decided:** MCP writes create **drafts directly for new items** (`is_published` stays false). Edits to existing items still go through pending suggestions that a person accepts.
2. Is the form coach in the CMS only, or also on the mobile app for any teacher-facing screen?
3. Do you want the reference's FastMCP library (mounted, scopes, OAuth) or keep our small hand-written handler? I recommend keeping the handler for now and adopting the *family and scope structure*, not the library.
4. Which brand/role names map to the reference's scopes (`read`, `write`, `publish`, `admin`)? Our roles are in `accounts/roles.py`.
