---
name: curio-ux-review
description: Audit Curiomate screens (student app, web app, CMS, portal) for UI and UX quality against DESIGN.md and industry standards (WCAG 2.2 AA, Nielsen's heuristics, Material and Apple HIG, mobile and LMS usability), then optionally fix what's found. Use when the user asks to review, audit, polish or improve the UI/UX, design, accessibility or usability of a screen, a flow, a branch's changes or the whole app.
---

# Curio UX review

## 1. Scope
- A named screen or flow, the current branch's changed screens (`git diff --name-only origin/main...HEAD -- mobile-app/src cms/src portal/src`), or the whole app if asked.
- Read `DESIGN.md`, `.claude/rules/ui-ux.md`, `.claude/rules/product-experience.md` and `.claude/skills/_shared/lms-context.md`.

## 2. Look at it for real
Read the code, then see it running. For screenshots across phone and desktop, light and dark, and each CMS role, use the `curiomate-ui-checker` agent, or follow its set-up steps yourself (API with `seed_demo`, `npx expo start --web`, `npm run dev` in `cms/`, Playwright). Look at every screenshot. Don't review from code alone if the app can run.

## 3. Score against the standards
Rate each area Pass / Needs work / Fail, with evidence (file:line or screenshot):

| Area | What to check |
|---|---|
| Design system | Tokens only, shared components, Route Board look per `DESIGN.md` Do's and Don'ts, both themes |
| Accessibility (WCAG 2.2 AA) | Contrast 4.5:1 / 3:1, targets 44pt / 48dp, labels on icons and inputs, font scaling to 200%, not colour alone, reduced motion, keyboard and focus on web/CMS |
| Usability (Nielsen) | System status, plain words, undo/confirm, consistency, error prevention, helpful errors, recognition over recall |
| States | First use, empty, loading (skeleton), error, offline, no permission, flag off |
| Mobile | Thumb reach, one main action, safe areas, keyboard, Android back, 360px, list performance |
| Web & CMS | Responsive, URL-kept filters, bulk actions, unsaved-changes guard, role-aware controls |
| Learning UX | Next study step obvious, feedback explains answers, short chunks, works for non-coding subjects |
| Language | Tamil fits, Indian date and number formats, sentence case, buttons say what they do |
| Ethical engagement | No shaming streak copy, no dark patterns, sensible notifications, safe for minors |

Also run the impeccable detector if the plugin is available, and note its findings.

## 4. Report
1. **Summary**: overall grade and the 3 changes that would help students or teachers most
2. **Scorecard**: the table above with Pass / Needs work / Fail
3. **Issues**: severity (High / Medium / Low) → screen → problem → standard broken → fix → evidence
4. Ask whether to fix them. When fixing, follow `.claude/skills/curiomate-builder/SKILL.md`, fix High first, re-check with screenshots, and run `npm run typecheck && npm run lint` (app) / `npm run build && npm run lint` (CMS).
