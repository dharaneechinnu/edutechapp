# AI content assistant

The AI assistant helps staff organise content. It **proposes**, and a person **decides**. Nothing it suggests reaches students until a staff member accepts it. A suggested learning path is saved as a **draft** that someone still has to check, assign and publish.

It is off until an admin switches on the **`ai_suggestions`** flag ([feature flags](feature-flags.md)), and it needs an AI provider set up under **AI mentor › providers**. It uses whichever provider is first in the list: Claude or any OpenAI-compatible one.

## What it can suggest

| Ask for | What it proposes | What accepting does |
|---|---|---|
| **Subject and tags** | Description, subject, topic, tags, learning objectives, difficulty, minutes | Fills those fields in the item's **Subject and tags** section, marked **AI** until someone saves them |
| **Next steps** | Up to 5 links to other items, each with a type and a short note | Adds the links under **Next steps**, marked as from AI |
| **Duplicates** | Items that teach nearly the same thing | Nothing. It is a warning only, and nothing is ever merged |
| **A draft path** | A path of 3 to 10 published items, starting from the item | Creates an **unpublished** learning path |

## Where to use it

- **Suggest** in an item's **Subject and tags** or **Next steps** section (activity, reel and course editors).
- **Content › AI suggestions**:
  - The left side is the review queue.
  - The right side lets you ask about any item, including for duplicates or a draft path.

Each suggestion shows its parts with a tick box. Untick what you don't want, then select **Accept** (or **Accept 2 of 3**). **Reject** writes nothing. Every decision is kept with who made it and when.

When the assistant can't help, it says so and nothing changes. For example, when no provider answers, or when the answer can't be used after one retry. You can always fill the details in by hand.

## What it reads, and what it never sees

- It reads only content: the item's title, text, notes sections, quiz questions (not their answers), and the titles of up to 50 similar items it may link to.
- It never sees anything about students: no names, phone numbers, answers or progress.
- Prompts are not stored. Provider keys stay encrypted on the server.
- Each suggestion is a paid call to the provider, so each staff member can ask **30 times an hour**. Costs show under AI usage as the feature `assist`.

## MCP: using it from an AI client

`/mcp/` is a [Model Context Protocol](https://modelcontextprotocol.io) server. MCP clients such as Claude Code or Claude Desktop can use it to read content and propose changes. They go through **the same review queue**.

- **Address:** `http://localhost:8000/mcp/` (local) or `https://<your server>/mcp/`.
- **Sign-in:** the header `Authorization: Bearer <staff access token>`, the same token the CMS uses. Tokens expire after 30 minutes. Never share a token or put it in a repository.
- **Content viewers** get read tools:
  - `search_content`
  - `get_content`
  - `list_links`
  - `list_taxonomy`
  - `coach_check_form` and `coach_pending_course` (while the `form_coach` flag is on; see [form coach](form-coach.md))
  - `field_schema` (what a course, section, video, notes, quiz, game, reel or notification form accepts: required fields, lengths, choices)
  - `quality_report`
  - `list_suggestions`
- **Content admins and up** also get:
  - `propose_metadata`, `propose_links`, `propose_path` and `flag_duplicate`, which each create a pending suggestion;
  - `accept_suggestion` and `reject_suggestion`.
- **Build tools** (content admins and up) make content as **drafts**: `video_create_draft`, `video_set_media`, `quiz_create_draft`, `quiz_add_questions`, `section_create`, `section_attach_activity`, `section_set_unlock_rule`, `course_create_draft`, `course_update`, `course_reorder_sections`. Read helpers: `video_check_media`, `quiz_lint`, `course_get_tree`. Rules for all of them:
  - New items are always drafts (`is_published` stays off, whatever is sent).
  - A tool changes only an item that is still a draft. A section is off limits once a published course holds it. For a published item, propose a change or edit it in the CMS.
  - Every write previews first: `dry_run` is on unless the call sends `dry_run: false`. The preview includes the [form coach](form-coach.md) advice.
  - Saves go through the same checks as the CMS forms, record the staff member as the creator, and are limited to 30 a minute each.
  - Cover pictures and bundle files are uploaded in the CMS; a tool never takes a file path.
- **Game tools:** `game_list_bundles` (what each uploaded bundle is, how it scores, what payload it needs), `game_check_bundle` (entry page present, scoring valid), `game_scoring_preview` (how a play scores, what the leaderboard shows, the rank badges) and `game_create_draft` (a game from an existing bundle, as a draft, with the same rules as above). Bundle files are uploaded in the CMS; no tool takes a file path.
- **Connections:** `coach_connect_suggestions` lists an item's dead ends (not in a section, no next step, nothing links to it) and up to 5 close matches to link to, each with a relation. Pass the ones you agree with to `propose_links`; a person accepts them in the review queue.
- **Team nudges:** `staff_nudges` lists what the content team could do next (the same list as the dashboard's **Worth doing next**; needs the `form_coach` flag). `notification_suggest` proposes a learner notification about one **published** item: the title defaults to “New: <title>”, the link is always the item's own app route, and a phone number or email in the text is refused. The suggestion waits in the review queue; accepting it saves an **unpublished** notification, and a person turns it on under Notifications. One suggestion can wait per item.
- **AI orchestra:** `project_status`, `team_roles` and the skill-pack tools (`skill_pack_list`, `skill_pack_get`, `course_plan_from_pack`, `lesson_lint`) are read tools. See [AI orchestra](ai-orchestra.md).
- No tool publishes or deletes anything. Publishing stays a person's action in the CMS.
- Each staff member can make up to 120 calls a minute. The endpoint is off while the flag is off.

## For developers

- App: `backend/assist/`.
  - `models.py` holds `Suggestion`, the audit log.
  - `schemas.py` validates each kind and holds the JSON shapes.
  - `candidates.py` finds similar items with `difflib`, using one query per kind.
  - `service.py` holds suggest, propose, accept and reject.
  - `views.py` is the CMS API. `mcp.py` is the JSON-RPC handler (transport only).
  - `mcp_tools/` holds the MCP tools, one module per family (`read_tools`, `suggestion_tools`, `schema_tools`). Add a module and list it in `FAMILIES` in `mcp_tools/__init__.py`; a tool name used twice fails at import.
- CMS API:
  - `POST /api/cms/assist/suggest/ {kind, target}`
  - `GET /api/cms/assist/suggestions/?status=&target=`
  - `POST /api/cms/assist/suggestions/<id>/accept/ {payload?}`
  - `POST /api/cms/assist/suggestions/<id>/reject/`
- Validation drops unknown items, relations and taxonomy names, removes `<` and `>`, and cuts text to length. An edited payload is validated again before it is written.
- Tests: `tests/test_assist.py` (the provider is faked).
