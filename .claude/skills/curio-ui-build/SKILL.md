---
name: curio-ui-build
description: Implement or rework a Curiomate UI (student app, web app, CMS) so it looks and feels real. Gather full context first, ask only the decisions that change the result and choose the rest, research live references, official docs and icons online, show mockup variants before building, then build to DESIGN.md and check it in the browser at phone and desktop sizes. Use when the user asks to build, implement, design, redesign, animate or polish a screen, tab, component, bar, card, flow or animation, e.g. "make the Games tab look like this", "add a celebration", "build the leaderboard UI".
---

# Curio UI build

A UI request is done when it feels like a real product screen: the right pattern, real copy, real icons, every state, smooth motion, checked on a phone-sized screen. Work through the steps in order and keep the task list current.

**First read** `DESIGN.md` (wins over `docs/design.md`), `.claude/rules/ui-ux.md`, `.claude/rules/product-experience.md` and `.claude/skills/_shared/lms-context.md`. Curiomate is an LMS for school and college students across every subject, many of them under 18.

## 1. Get the full context

Read the code before asking anything:
- **The screen:** the files you will change (`mobile-app/src/app/...`, `mobile-app/src/components/...`, `cms/src/pages/...`), and how the data reaches them (`store/ContentStore.tsx`, `store/AppStore.tsx`, `api/endpoints.ts`; in the CMS `api/client.ts`).
- **What to reuse:** the primitives in `mobile-app/src/components/ui.tsx` (Txt, Button, Card, TopBar, Screen, Runner, useReducedMotion…), `components/lists.tsx`, tokens in `mobile-app/src/theme/tokens.ts`, and `cms/src/components/ui.tsx`. Never hand-roll a primitive the repo already has.
- **The rules around it:** feature flags (`flags/`, `docs/feature-flags.md`), roles, and whether the screen works with no server (`EXPO_PUBLIC_API_URL` empty: sample data in `mobile-app/src/data/`).

Then sort what you still don't know into two lists:
- **Needed:** decisions that change what gets built, such as which screens, what data shows, who sees it, or what tapping does. Ask these with `AskUserQuestion`: at most 4 questions, each with a recommended first option and a one-line reason per option.
- **Optional:** everything you can decide well yourself, such as spacing, icon choice, copy tone, motion timing or empty-state wording. Decide these, follow DESIGN.md, and say in one line what you chose so the user can overrule it.

If the user has already said what they want, don't ask again. Build it and list your assumptions.

## 2. Research it online

Look before you design. Use `WebSearch` (standard mode first) and the `web-fetch` agent or the browser pane to read pages. Cite every source you used at the end, as markdown links.

- **Patterns:** how 2–3 known products solve the same screen. For learning apps, look at Duolingo, Khan Academy, Google Classroom, Brilliant, Quizlet and Physics Wallah; for game UI, mobile games. [Mobbin](https://mobbin.com) and Dribbble collections help with layout. Borrow patterns students already know, and never copy another product's art or branding.
- **Official docs:** [Expo SDK 58](https://docs.expo.dev) (only modules that run in Expo Go; add packages with `npx expo install`), [React Native](https://reactnative.dev/docs/getting-started), [Expo Router](https://docs.expo.dev/router/introduction/), [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/), [Reanimated](https://docs.swmansion.com/react-native-reanimated/) if motion needs it, [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [Material 3](https://m3.material.io) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- **Motion that must look real** (a person climbing, running, celebrating): find a reference for the real movement first (sports coaching, animation tutorials), then build the motion from it. Check that limbs never stretch past their length.
- **Icons:** the app uses Feather through `@expo/vector-icons`, so search names at [icons.expo.fyi](https://icons.expo.fyi) and keep to the `Feather` set. The CMS uses [Lucide](https://lucide.dev/icons) (`lucide-react`). Never use emoji as icons. Draw a custom shape as inline SVG (`react-native-svg`) only when no icon fits.

## 3. Mockup before you build

Skip this step only for a small change, such as a colour, a label or a spacing tweak.

- Build the mockup as an artifact the user can click. Follow the guide for the Design type, call `create_from_type`, and give it one board per variant plus a floating bottom bar that switches variant and state.
- Show **2–3 variants** and every state the screen can be in (first use, empty, loading, partly filled, full, error, offline, flag off), in light and dark, at 390×844.
- Make the mockup feel real: real copy in the repo's voice, real icons, real proportions, and live animation where motion is part of the ask.
- Recommend one variant with a one-line reason, then **wait for the user's pick** before writing app code.

## 4. Build it

- **Where:** work in the main folder on a `feature/<slug>` branch, and never create a git worktree (see `CLAUDE.md`). Before switching branches, check `git status`: if another session has uncommitted work or recent commits on the current branch, stop and ask.
- **Design system:** take colours, type and radii from `theme/tokens.ts` and `DESIGN.md`, never raw values scattered in a screen. Use `Txt` variants for text. Touch targets are at least 44 px. White on brand green passes contrast, so don't put text on the flame or LED amber.
- **States:** build every state from step 3. Offline shows the saved copy, and flag-off hides the feature cleanly.
- **Motion:**
  - Use `Animated` with `useNativeDriver`.
  - Hold animated values with `useState(() => new Animated.Value(0))[0]`, not by reading `useRef().current` during render, which the React lint rule rejects.
  - Under `useReducedMotion()`, loops stop and big moments become a simple fade.
  - Add haptics with `expo-haptics`, matched to the animation's beats.
- **Words:** the app's labels are English only (`i18n/strings.ts` has `en`). Copy is short, warm and never shaming (`PRODUCT.md`).
- **Accessibility:** use real buttons with `accessibilityRole` and labels, `accessibilityViewIsModal` on overlays, and announce big moments with `AccessibilityInfo.announceForAccessibility`.
- **CMS:** match `cms/src/components/ui.tsx`, use Lucide icons, and keep pages working at 1280 px and on a narrow window.

## 5. Check it for real

- **App:** run `npm run typecheck && npm run lint` in `mobile-app`. Lint must show 0 errors, and no new warnings in the files you touched.
- **CMS:** run `npm run build && npm run lint` in `cms`.
- **Browser:**
  - Start `learner-web` (or `cms`) from `.claude/launch.json` with `preview_start`.
  - Check at 375 px in light and dark, then at desktop size. Confirm there's no sideways scroll (`document.documentElement.scrollWidth`).
  - Screenshot each state you built. For animations, capture several moments, and for SVG animations pause them at set times.
  - If the page shows Expo's "Welcome" screen, Metro's cache points at an old path: restart Expo with `--clear`.
  - For a moment that needs server data (a badge, a rank), add a development-only trigger behind `__DEV__` rather than faking data in the database.
- **Phone:** tell the user to reload Expo Go (shake, then Reload). If Expo Go can't connect, check that Metro and the API listen on the PC's Wi-Fi address, and that Windows Firewall allows ports 8081 and 8000.

## 6. Hand off

- Commit on the feature branch in `Area: what changed` style. Open the PR only when the user asks, then turn on `gh pr merge <n> --auto --squash`.
- After the PR merges, pull `main` in the main folder (`git pull --ff-only origin main`). Then tell the user how to see it: restart Expo with `--clear`, run migrations if there were any, and switch on any new flag.
- Update `docs/` for anything a teacher or staff member would notice, and `DESIGN.md` if you added a new pattern.
- In your report, say what you built, the decisions you took, what you checked (with screenshots), what you could not check (for example haptics on a real phone), and your sources.
