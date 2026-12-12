# Web app

Learners can use Curiomate in a browser as well as on Android and iOS. The web app is **the same React codebase** as the mobile app (Expo Router + react-native-web), so every feature works on the web as soon as it ships on mobile: courses, video, notes, practice, reels, cohorts, certificates, the AI mentor and in-app messages.

## Why one codebase

We looked at building a separate React + Vite site, like the CMS and the verify portal. We chose not to:

- **Feature parity.** A second app means rebuilding every screen and keeping two versions in sync. With one codebase, new features reach all three platforms in one PR.
- **Same logic.** Progress, XP, streaks, access rules and API calls live in one place, so web and mobile can't drift apart.
- **Industry practice.** Products like Duolingo, Coursera and Notion use one responsive app with a desktop layout, not a separate "web version".

What the web needs differently is **layout and input** (wide screens, mouse, keyboard). That is what this change adds.

## What changes on a wide screen

Every screen is designed for three sizes:

| Size | Width | Layout |
| --- | --- | --- |
| Phone | under 640px | The mobile app as is: bottom tabs, full-width screens. Same on Android, iOS and a phone browser |
| Tablet | 640–1023px | Mobile layout and bottom tabs, with content centred at 720px instead of stretched |
| Laptop and desktop | 1024px and up | Sidebar, wide layouts, grids, mouse and keyboard support (below) |

From **1024px** wide:

| Area | Phone | Laptop and desktop |
| --- | --- | --- |
| Navigation | Bottom tab bar with the centre Practise button | **Sidebar** with Practise now, Learn (Home, Courses, Reels, Cohorts, Certificates), Ask AI mentor, Notifications (with badge), Settings, and your streak and XP. From 1280px it shows labels; between 1024 and 1279px it is an icon rail with tooltips |
| Page width | Full width | Centred reading column (1120px) |
| Home | One column | Dashboard: plan and weekly chart on the left, courses in progress on the right, recommended courses in a 3–4 column grid |
| Course | Bottom "Continue" bar, About tab | Lessons on the left, a sticky panel on the right with Up next, the Continue button and "You will learn" |
| Video player | Full-width video | Centred video card, capped at 60% of the window height so lesson details stay visible |
| Reels | Full screen | Phone-shaped 9:16 feed in the middle of a dark backdrop, like short-video sites on desktop |
| Notes, search, AI mentor, practice | Full width | Centred column (820–960px) |
| Courses | Stacked list | Courses in 2–3 columns. Videos, documents, quizzes and activities are lessons inside each course. Notes get their own tab when the `notes` flag is on |
| Saved | Stacked list (Settings › Saved) | Saved courses, videos, notes and reels |
| Settings, notifications, privacy, streak, cohorts, a cohort, certificates | Full width | Narrow 760px column, the comfortable width for lists and forms |
| Sign in, OTP, onboarding | Logo, code card and form | Split screen: an ink panel on the left (headline, a code card, the tracks), the form in a 440px column on the right. Type or paste the OTP on the keyboard; the on-screen keypad is for touch screens only |
| Bottom sheets | Slide up from the bottom | Centred dialogs (max 520px) |
| In-app messages | Popup, banner, full page | Popup max 440px; banner in the top-right corner; full page in a 560px column |
| Toasts | Above the tab bar | Centred at the bottom |
| AI mentor button | Above the tab bar | Bottom-right corner |

Sign-in, onboarding, practice and results have no sidebar, so learners can focus.

### Mouse and keyboard

- Cards, buttons and sidebar items respond to hover.
- Keyboard users see a vermilion focus ring; mouse and touch users don't.
- Shortcuts (ignored while typing in a field):

| Keys | Action |
| --- | --- |
| `/` or `Ctrl K` / `⌘ K` | Search |
| `g` then `h` | Home |
| `g` then `c` | Courses |
| `g` then `r` | Reels |

- Slim scrollbars, no grey tap flash on mobile browsers, and reduced motion when the OS asks for it.

### Install as an app (PWA)

The site ships a web app manifest (`mobile-app/public/manifest.webmanifest`) and icons (`mobile-app/public/icons/`). Learners can choose **Install app** in Chrome or Edge on desktop, or **Add to Home Screen** on phones. It then opens in its own window with the Curiomate icon. The manifest also adds shortcuts to Continue learning, Courses and Ask the AI mentor.

There is no service worker yet, so the web app needs a connection. Offline downloads remain a mobile feature.

Look and feel: see [design.md](design.md).

## How it's built

| File | What it does |
| --- | --- |
| `mobile-app/src/layout/useLayout.ts` | Breakpoints (`WIDE` 1024, `FULL` 1280, `CONTENT_MAX` 1120), `useLayout()` and the `cell()` grid helper. Use these, not raw widths |
| `mobile-app/src/layout/Sidebar.tsx` | Desktop navigation |
| `mobile-app/src/layout/AuthFrame.tsx` | Split-screen frame for sign-in and onboarding |
| `mobile-app/src/layout/Grid.tsx` | A list that becomes an N-column grid |
| `mobile-app/src/layout/useWebShortcuts.ts` | Keyboard shortcuts (web only) |
| `mobile-app/src/app/_layout.tsx` | Puts the sidebar next to the screen stack on wide windows; centres screens that draw their own layout |
| `mobile-app/src/components/ui.tsx` | `Screen` centres content on wide windows; `Tap` hover; `Sheet` as a dialog; `Toast` position |
| `mobile-app/public/index.html` | HTML template: manifest link, Apple meta tags, focus ring, scrollbars |
| `mobile-app/app.json` → `expo.web` | Title, description, theme colour, `output: "single"` |

**When you build a new screen:** use `<Screen>` and it is centred for you (add `maxWidth={NARROW}` for list and form pages). If the screen draws its own layout, add `contentStyle: column(<max width>)` to its `Stack.Screen` in `mobile-app/src/app/_layout.tsx`. For grids, wrap the list in `<Grid cols={…} gap={…}>`, or use `const { wide, cols } = useLayout()` with `width: cell(cols, gap)`. Text inputs inside a row need `minWidth: 0` on the web, or they push their neighbours out.

## Run and deploy

```bash
cd mobile-app
EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo start --web     # dev server on http://localhost:8081
EXPO_PUBLIC_API_URL=https://api.curiomate.app npx expo export --platform web   # static build in dist/
```

`mobile-app/dist/` is a static single-page app, so it can go on any static host (Vercel, Netlify, Cloudflare Pages, S3 + CloudFront). Two things to set up:

1. **Send every path to `index.html`** so deep links like `/course/cpp` work. On Vercel: `{"rewrites": [{"source": "/(.*)", "destination": "/index.html"}]}`. On Netlify: `/*  /index.html  200` in `_redirects`.
2. **Allow the web app's origin in the API.** Add it to `CORS_ALLOWED_ORIGINS`, e.g. `CORS_ALLOWED_ORIGINS=https://cms.curiomate.app,https://app.curiomate.app`.

## Before launch

- **Tokens on the web are kept in browser storage** (`localStorage`, through AsyncStorage), because SecureStore only exists on phones. Keep the strict content security policy on the web host. For stronger protection, move the web app to httpOnly refresh-token cookies (a backend change).
- Add a service worker if we want offline support or faster repeat loads.
- Test on Safari (macOS and iOS) as well as Chrome and Firefox.
