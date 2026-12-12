# Curiomate

A mobile app for people learning to code and building a tech career: school and college students, career switchers and working developers picking up a new skill.

**Tracks:** C++ & DSA · Python for Data Science · Data Analysis (Excel, SQL, Power BI) · Full Stack Web (MERN) · AI Engineering with LLMs.

**How learners learn:**
- Short video lessons and notes with code samples.
- Practice sets: multiple choice, fill in the code, true/false.
- 60-second coding reels with a quick check.
- A streak and XP to keep practising every day.

Content is in English and Tamil.

**How the team runs it:**
- Content is made in a web CMS.
- Features are switched on or off with [feature flags](docs/feature-flags.md), so most changes don't need an app release.

Team guides are in [`docs/`](docs/README.md).

| Part | Folder | Built with |
| --- | --- | --- |
| Mobile app | `mobile-app/` | Expo SDK 57, Expo Router, TypeScript. Runs in **Expo Go** |
| Web app | `mobile-app/` (same code) | The mobile app in the browser, with a desktop layout and PWA install. See [docs/web-app.md](docs/web-app.md) |
| API | `backend/` | Django 5.2 + Django REST Framework, JWT |
| CMS | `cms/` | React + Vite + TypeScript |
| Certificate verify portal | `portal/` | React + Vite, static site (public) |
| Reels studio | `reels-studio/` | React + Remotion. Animated explainer reels rendered to MP4. See [reels-studio/README.md](reels-studio/README.md) |
| Server setup | `deploy/` | Docker Compose + Caddy. See [docs/test-server.md](docs/test-server.md) |
| Team guides | `docs/` | Markdown. Start at [docs/README.md](docs/README.md) |

## Run everything locally

**1. API**: see [`backend/README.md`](backend/README.md)

```bash
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate && python manage.py seed_demo
python manage.py runserver 0.0.0.0:8000
```

**2. CMS**: see [`cms/README.md`](cms/README.md)

```bash
cd cms && npm install && npm run dev     # http://localhost:5173
```

**3. App**: see [`mobile-app/README.md`](mobile-app/README.md)

```bash
cd mobile-app && npm install
cp .env.example .env     # set EXPO_PUBLIC_API_URL to your computer's Wi-Fi IP, e.g. http://192.168.1.20:8000
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). Your phone and computer must be on the same Wi-Fi.

**Login (two paths):**
- **Real users:** enter a mobile number and get a code by SMS. In development the code is printed in the server log and **Paste code from SMS** fills it in. In production it comes from MSG91 or Message Central, switched in the CMS.
- **Demo accounts:** created in Django admin and sent no SMS. `seed_demo` adds `9000000001` (code `1234`) and `9000000002` (any code).

If you already have a local database, run `python manage.py seed_demo` again to add the new reels; nothing else changes.

**No server?** Leave `EXPO_PUBLIC_API_URL` empty. The app then runs on its built-in sample data and any 4-digit code works.

## How the app uses the API

- On launch it shows the last saved copy, then loads fresh content from `/api/bootstrap/`. Pull down on Home to refresh.
- Likes, saves, shares, comments, notes read, video progress, practice results and profile changes are sent to the server. XP and streak come from the server.
- Course progress (done / current / locked lessons) comes from the server.
- Reels have comments: list, add, delete your own. Staff can hide or delete any comment in the CMS.
- Content made in the CMS (courses, reels, activities, videos, notes, notifications) shows in the app on next refresh.
- **Cohorts:** join a batch with a code from your mentor or college, then see live sessions (with a Join button when it's live), updates and a leaderboard. Find it in **Settings › Cohorts** and on Home. See [docs/cohorts.md](docs/cohorts.md).
- **AI mentor:** a floating button (bottom-right) opens Curio, an AI coding mentor that knows which course or note you're on and answers with runnable code. The team sets its instructions and AI provider in the CMS. See [docs/ai-mentor.md](docs/ai-mentor.md).
- **Certificates:** finishing a course that has one gives a certificate (straight away, or after the team reviews a project). See them in **Settings › Certificates**, share the verify link or download the PDF. See [docs/certificates.md](docs/certificates.md).
- **Languages:** pick English or Tamil in Settings. Courses show in that language, and anything untranslated shows in English.
- **Feature flags** from the CMS turn features on or off: reel comments, Ask AI, downloads, streak freeze. See [docs/feature-flags.md](docs/feature-flags.md).

## Checks

```bash
cd mobile-app && npm run typecheck && npm run lint   # app
cd cms && npm run build && npm run lint              # CMS
cd backend && python manage.py test tests            # API
```

## App screens

| Area | Screens |
| --- | --- |
| Sign in | Splash, mobile number, OTP (no registration) |
| Onboarding | Name, stage, interests, daily goal and reminder, then plan ready |
| Tabs | Home, Courses, Practise (centre button), Reels, Settings |
| Courses | The list of courses. Each course holds its own videos, documents, quizzes and interactive activities. A Notes tab appears when the `notes` flag is on |
| Settings | Profile, theme, cohorts, certificates, Saved (bookmarked courses, videos, notes and reels) |
| Learning | Course, video player, note reader (code samples), exercise (MCQ, fill in the code, true/false), result |
| More | Notifications, Streak, Privacy, Search |

Theme (Light, Dark, System) is in **Settings › Appearance**.

## App layout

Inside `mobile-app/`:

```
src/
  app/          screens (Expo Router)
  api/          API client (tokens in SecureStore) and endpoints
  components/   shared UI (Txt, Button, Card, Sheet, CommentsSheet…)
  layout/       responsive layout: breakpoints, desktop sidebar, web keyboard shortcuts
  data/         built-in sample content and images
  store/        app state, content from the API, and actions that sync to it
  theme/        colours (light/dark), fonts, radii
```

## Still simulated

- **Video:** playback is a timer over the cover image. Add video links in the CMS and swap in `expo-video` to play real lessons.
- **SMS:** MSG91 and Message Central are built in, but untested with real keys. Add keys and send a test SMS before launch (see `backend/README.md`).
- **Ask AI** and **Ask a doubt** answers are canned text.
- **Weekly minutes chart** on Home and Streak uses sample numbers.

## Building for the stores

```bash
npx eas-cli@latest build --profile development   # dev client
npx eas-cli@latest build --platform all          # store builds
```

Set `EXPO_PUBLIC_API_URL` to your live API address before a store build.
