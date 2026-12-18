# AI orchestra

The orchestra is a content team that an AI client (Claude Code or Claude Desktop) plays through the [`/mcp/` endpoint](ai-content-assistant.md#mcp-using-it-from-an-ai-client). The AI runs in the client, so no AI key is added to the server. The server gives each role a prompt, the tools it needs and the rules to follow. **Every role makes drafts. No role publishes: a content admin does that in the CMS.**

It needs the `ai_suggestions` flag, like the rest of the MCP.

## Roles

Ask the client for a prompt by name (in Claude Code, the MCP prompts list). Pass a short `brief` to say what the team is working on.

| Role | Does |
| --- | --- |
| `producer` | Reads the project status, splits a brief into jobs for the other roles, gathers the results |
| `course-designer` | Plans a course from a skill pack and builds it as drafts |
| `script-writer` | Writes a 45 to 60 second reel script, captions and a quick check (reel tools come later) |
| `game-designer` | Turns a learning goal into a game brief and a draft game from an uploaded bundle |
| `ux-planner` | Finds dead ends, proposes next-step links and at most one calm notification per item |
| `reviewer` | Checks drafts for missing parts, placeholder text, personal data, age fit and languages |
| `analyst` | Names the most useful improvements, from totals only. Never sees learner data |

`team_roles` lists them with their tools.

## Project status

`project_status` says what the MCP can do and what is still missing. It reads the live tool list, so it can't go out of date: a capability is **built** when all its tools exist, **partial** when some do, **missing** when none do. It also shows the flags, tool counts, how many courses, reels and notifications are published or draft, and the gaps in each skill pack.

Not built yet: reel tools, uploading files through the MCP, and the publish approval request.

## Skill packs

A skill pack is a house recipe for one kind of course. The two packs today:

| Pack | For | Lesson recipe |
| --- | --- | --- |
| `software-developer` | Programming and developer courses, for Class 9 to 12 Computer Science, college and job seekers | Video 8 min, notes with a short code sample, quiz (predict the output, spot the bug), optional sandboxed practice bundle. A checkpoint quiz ends each section and the next opens at 70% |
| `soft-skills` | Communication, writing, interviews, teamwork, study habits, thinking, online safety | Video scene 4 min, notes with a checklist and a habit for today, scenario quiz with the trade-off explained. A short check ends each section, with no pass mark |

Tools (all read-only, nothing is saved):

- `skill_pack_list` and `skill_pack_get`: the recipe, quality rules, safety rules and which tracks the catalogue is still missing.
- `course_plan_from_pack`: an empty course plan from a topic, level and number of sections (1 to 8), with the lesson slots, unlock rules and hours added up. For programming, the first lesson of each later section is gated on the previous section's checkpoint quiz at 70%. The AI fills it in with the draft tools, `dry_run` first.
- `lesson_lint`: checks one draft video, notes or quiz against its pack. It returns **must fix** (no link, no takeaway, a question with no reason) and **should improve** (a video over 10 minutes, no code sample, a scenario that is too short).

Soft skills have no spoken or written submission yet, so practice is a scenario quiz, a checklist and a daily habit. Teacher-graded practice is a later phase.

### For teachers and staff

Anything the AI makes is a draft. Open it in the CMS, read it as a student would, fix it and publish it yourself. Check code samples by running them, and check every scenario for age fit.

## What a person still does

When the AI has finished, the course is a set of drafts. A person adds the **cover picture** (uploaded in the CMS) and **publishes** the course, its sections and its lessons. `coach_pending_course` lists exactly what is left.

Unlock rules from the AI follow the CMS rule: a lesson can need another lesson in its own section or in another section of the same course, and a rule that would make two lessons wait for each other is refused.

## For developers

- Roles and capabilities: `backend/assist/team.py`. Prompts are served by `prompts/list` and `prompts/get` in `assist/mcp.py`.
- Packs: `backend/assist/skill_packs.py` (plain data, changed through a pull request).
- Tools: `assist/mcp_tools/skill_tools.py` and `team_tools.py`, listed in `FAMILIES`.
- Tests: `tests/test_mcp_orchestra.py` (roles, status, packs) and `tests/test_mcp_flow.py` (the whole flow over JSON-RPC, for a programming and a soft-skills course, ending as drafts). One test fails if a role names a tool that doesn't exist, and one fails if a tool with "publish" in its name appears before the approval step is built.
- Next: the publish request with an approval sheet, reel and media tools, game and notification planning. See the plan.
