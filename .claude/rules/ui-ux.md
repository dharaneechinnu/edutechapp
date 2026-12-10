---
paths:
  - "mobile-app/src/**"
  - "mobile-app/app.json"
  - "cms/src/**"
  - "portal/src/**"
---

# UI and UX standards

**Source of truth: `DESIGN.md`** (Route Board: route green, board black, LED amber, ticket colours, Mukta Malar). Follow its Do's and Don'ts. `docs/web-app.md` covers the desktop layout. These rules add industry standards on top.

## Design system
- Colours, type, spacing and radii come only from tokens (`mobile-app/src/theme/`, CMS `lib/theme.ts` and `styles.css`). No hard-coded hex values or ad-hoc font sizes.
- Reuse shared components (`mobile-app/src/components/`: `Txt`, `Button`, `Card`, `Sheet`…; CMS `components/ui.tsx`) before making new ones. A new component goes into the shared folder if a second screen could use it.
- Light, dark and system themes must all read well. Check both.

## Accessibility: WCAG 2.2 level AA
- Contrast: body text at least 4.5:1, large text and icons/controls at least 3:1, in both themes.
- Touch targets at least 44×44pt on iOS and 48×48dp on Android (Apple HIG, Material). Never below 24×24 CSS px on web.
- Every icon-only button and image has an accessible label (`accessibilityLabel`, `aria-label`, `alt`). Form fields have visible labels, not placeholder-only.
- Respect the system font size (dynamic type) up to 200% without clipping; don't fix text heights.
- Don't use colour alone to show meaning (right/wrong answers need an icon or text too).
- Respect reduced motion. No flashing content.
- Web and CMS: full keyboard use, visible focus, logical tab order, `Esc` closes dialogs, focus returns to the trigger.
- Screen readers: test key flows with TalkBack/VoiceOver labels in mind; group related text; announce results (correct/incorrect, saved).

## Usability (Nielsen's 10 heuristics, applied)
- Show system status: loading, saving, saved, offline, syncing.
- Speak the student's language: plain words, short sentences, readable for a Class 6 student. No jargon or internal names.
- Undo over confirm where possible; confirm destructive actions and say exactly what will be lost.
- Consistent: same action, same word, same place, across app and CMS.
- Prevent errors: validate as people type, disable impossible actions with a reason, keep entered data after an error.
- Error messages say what happened and what to do next. Never show raw server errors.

## Mobile app
- One main action per screen, reachable with the thumb (bottom half). Use Expo Router stacks, tabs and sheets as `mobile-app/AGENTS.md` describes.
- Works on budget Android phones: fast first paint, lists virtualised (`FlatList`), images sized and cached, no heavy work on the JS thread during scroll.
- Offline: show the last saved copy, mark it, and queue actions to sync later.
- Handle safe areas, the keyboard covering inputs, Android back, and 360px-wide screens.
- Haptics and motion are small and purposeful.

## Web app and CMS
- Responsive from 360px to wide desktop (`src/layout/`). No sideways page scroll; wide tables scroll inside their own box.
- CMS lists: search, filters kept in the URL, count tiles, pagination or virtualisation, bulk actions where staff handle many items.
- CMS editors: unsaved-changes guard (`useDirty`), clear save state, previous/next record, keyboard shortcuts documented in `docs/cms-guide.md`.
- Hide or disable controls a role can't use, with a reason on hover. The server still enforces it.

## Language and content
- Every string can be translated. No text baked into images. Layouts must hold Tamil, which runs longer and taller than English.
- Dates, times and numbers in Indian formats (DD MMM YYYY, 12-hour time, lakh grouping where staff expect it).
- Sentence case for labels and buttons. Buttons say what they do ("Submit homework", not "OK").

## Checking
Run `/curio-ux-review` on changed screens, or the `curiomate-ui-checker` agent for screenshots in the real app. The `impeccable` plugin's detector (see `.impeccable/`) also flags design-system drift.
