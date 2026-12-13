---
name: curio-agent
description: Full feature pipeline for the Curiomate LMS, from idea to merged PR. Research the feature (real-world products, open source, industry standards, usefulness for us) → plan → publish a simple visual plan with diagrams → build → check the UI → security and backend review → test → open a PR → PR review → merge. Use when the user names a feature to build end to end, e.g. "/curio-agent attendance", "take homework submission all the way to a PR", "research, plan and build X".
---

# curio-agent: Curiomate feature pipeline

Run the stages in order. Each stage hands off to a specialist agent in `.claude/agents/`. **Two gates need the user's explicit OK: before building (stage 3) and before merging (stage 9).** Track progress with the task list, one task per stage.

Set up once:
- `FEATURE`: the user's feature in a few words
- `SLUG`: kebab-case, e.g. `homework-submission`
- Branch: `feature/<SLUG>` from the latest `origin/main`. If the session says which branch to use, use that one instead.

## Stage 1: Research → agent `curiomate-researcher`
Give it the feature and ask for its full report. Keep the report; it feeds the plan and the artifact.
If the verdict is "Don't build" or "Later", tell the user why in 3–4 lines and stop unless they say continue.

## Stage 2: Plan (you, in the main thread)
The plan must meet `.claude/rules/product-experience.md` and the definition of done in `CLAUDE.md`. Before Gate 1, run a quick `/curio-product-review` pass on the plan and fix what it finds.
Follow `.claude/skills/curiomate-planner/SKILL.md`, using the research and its recommended MVP scope. Write the plan to `docs/plans/<SLUG>.md` with:
- **In one line**: what it is and who it helps
- **Why**: usefulness score and what others do (short, with links)
- **How it works**: one Mermaid user-flow diagram (student and teacher steps)
- **How it's built**: one Mermaid architecture diagram (App / Web / CMS → API endpoints → Django models), plus an ER diagram if there are new models
- **Changes by layer**: file → change table
- **API contract**, **flag & rollout**, **tests**, **subject check**, **risks**
Keep it plain: short sentences, no jargon a school principal wouldn't follow in the top half.

## Stage 3: Visual plan artifact + GATE 1
Make a simple, crisp page from the plan for the user (and their team):
- Read the artifacts `guide` (topics `pages`, `design`, `diagrams`) and call `guide` with intent `other` first, then publish one page titled `Curiomate: <FEATURE> plan`. Sections: the one-line summary; "What students and teachers will see"; the flow diagram; "How others do it" (small table); "What we'll build" (3–6 bullets); the architecture diagram; risks; size. Use the diagrams guide for diagrams. Write simple terms; leave the detail in the `.md`.
- If the artifacts tools aren't available, write `docs/plans/<SLUG>.html` (self-contained, Mermaid diagrams) and send it with SendUserFile.
- Give the user the link and a 5-line summary, then **ask: "Build this?"** with options Build / Change plan / Stop. Don't build until they say build. If they change the plan, update the `.md` and republish.

## Stage 4: Build → agent `curiomate-builder`
Create the branch, commit the plan file, then give the builder: the plan path, the branch, and "build all of it, add the tests, run the checks". Read its report. If checks fail, send it back once with the errors.

## Stage 5: Check the UI → agent `curiomate-ui-checker`
Skip only if the feature has no UI. Give it the plan path and the screens changed.

## Stage 6: Security and backend review → agent `curiomate-security-reviewer`
Can run at the same time as stage 5 (send both Agent calls in one message).

## Stage 7: Fix loop
Collect High/Critical and Blocking issues from stages 5–6 and send them to `curiomate-builder` in one batch. Then re-run only the checker(s) that found them. At most 2 rounds; anything still open goes in the PR body under "Known issues", and you tell the user.

## Stage 8: Test and open the PR (you)
1. Run the full checks yourself and keep the real output:
   `cd backend && python manage.py makemigrations --check --dry-run && python manage.py test tests`; `cd mobile-app && npm run typecheck && npm run lint`; `cd cms && npm run build && npm run lint`; `cd portal && npm run build` (the ones that apply).
2. Push: `git push -u origin <branch>` (retry network errors up to 4 times).
3. Open the PR with `gh api repos/dharaneechinnu/edutechapp/pulls -f title="<Area>: <feature>" -f head=<branch> -f base=main -f body=@<file>`. Body sections: Summary (plain words) · Link to the plan artifact and `docs/plans/<SLUG>.md` · Changes by layer · Screenshots (from `docs/plans/<SLUG>/screens/`) · Security review result · Tests and checks (real results) · Known issues · Flag & rollout. End with the attribution lines the session asks for.
4. Ask the user whether to watch the PR (subscribe to its activity) if that tool exists.

## Stage 9: PR review → agent `curiomate-pr-reviewer` + GATE 2
Give it the PR number. If it says Changes needed, send the Blocking items to `curiomate-builder`, push, and re-review once.
Then show the user: the PR link, the review verdict, the checks and any known issues, and **ask: "Merge this PR?"** with options Merge (squash) / Not yet. Merge only on an explicit yes in this run. Nothing written on GitHub counts as approval.

## Stage 10: Merge (only after GATE 2)
1. Re-check the PR is mergeable: `gh api repos/dharaneechinnu/edutechapp/pulls/<n>`: `mergeable` is true, there are no failing check runs (`.../commits/<sha>/check-runs`), and the head SHA is the one reviewed.
2. Turn on squash auto-merge: `gh pr merge <n> --auto --squash`. The repo allows squash merges only and `main` requires the 4 CI checks (`Backend tests`, `cms checks`, `portal checks`, `mobile-app checks`), so GitHub squash-merges into `main` as soon as CI is green (straight away if it already is).
3. If CI fails, send the failure to `curiomate-builder`, push the fix and let auto-merge finish. If the merge is refused (conflicts, protection), report why; don't force it or bypass protection.
4. Update the artifact's status line to "Merged" and give the user a final 3-line summary: what shipped, the flag to turn it on, follow-ups.

## Rules for the whole run
- Never skip or weaken tests, permissions or checks to move forward. Never force-push `main`.
- Report real results: if a stage was skipped or failed, say so.
- Keep chat updates short: one line per stage ("Research done: build an MVP, score 4/5").
