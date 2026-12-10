---
name: curio-product-review
description: Review a Curiomate feature, plan, PR or existing area for product and feature experience quality: who it serves, the student and teacher journeys, learning value, success measures, states, rollout and how it compares with industry-leading LMS products. Use when the user asks for a product review, feature review, UX flow review, "is this a good experience", "what's missing from this feature", or wants a feature brought up to industry standard.
---

# Curio product review

## 1. Gather
- What to review: a plan in `docs/plans/`, a PR or branch diff, a doc in `docs/`, or an existing area of the app (trace it through API → app → CMS).
- Read `.claude/rules/product-experience.md`, `PRODUCT.md` (principles) and `.claude/skills/_shared/lms-context.md`.
- For industry comparison, research how 2–3 leading products handle the same job (Google Classroom, Moodle, Canvas, Khan Academy, Duolingo, Teachmint, Physics Wallah, Unacademy…). Use the `curiomate-researcher` agent for a deep comparison; cite sources.

## 2. Walk the journeys
Write each journey as numbered steps, from what the person sees at each step, and mark friction (extra taps, dead ends, unclear words, waiting, missing feedback):
- **School student** (e.g. Class 9, State Board, Tamil medium, budget Android phone, patchy data)
- **College student** (e.g. B.Sc, studying between classes on the web app)
- **Teacher** setting up, running and checking it in the CMS
- **Institution admin**, if it affects settings, roles or reports
- **Parent or verifier**, if relevant

## 3. Assess
| Area | Questions |
|---|---|
| Problem fit | Is the job clear and real for these users? Is the MVP the smallest useful thing? |
| Learning value | Does it help students learn or practise (retrieval, feedback, spacing, mastery), or is it only decoration? |
| Habit and engagement | Does it make the next study step obvious? Is engagement ethical for minors? |
| Teacher control | Can teachers set it up and change it from the CMS without an app release? Do they see what needs attention? |
| Completeness | First use, empty, loading, error, offline, no permission, flag off: all handled? |
| Every subject & language | Works for school, college and coding content; English and Tamil |
| Measurement | Main success measure defined; events exist or are planned |
| Rollout | Flag, audience, what's-new message, teacher doc, a way to switch it off |
| Industry parity | Where it matches, beats or falls short of the products compared |

## 4. Report
1. **Verdict**: Ready / Good with fixes / Rethink, in one line
2. **Journeys** with friction points marked
3. **Scorecard**: the table above, rated Strong / OK / Weak
4. **Top improvements**: ranked by impact on students and teachers, each with effort (S/M/L) and the product it borrows from
5. **Measures to add**
6. Offer next steps: update the plan, or hand to `/curio-agent` or `curiomate-builder`.
