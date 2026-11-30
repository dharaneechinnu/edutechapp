# Curiomate

Bite-size tech learning for school and college students: C++ & DSA, Data Science, Data Analysis, Full Stack and AI Engineering. Built with Expo SDK 57, Expo Router and TypeScript. It runs in **Expo Go**, with no native build needed.

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). Press `w` to open the web preview.

Demo login: any 10-digit number (or tap **Use demo number**), then **Paste code from SMS** on the OTP screen.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
```

## What's inside

| Area | Screens |
| --- | --- |
| Sign in | Splash, mobile number, OTP (no registration) |
| Onboarding | Name, stage, interests, daily goal and reminder, then plan ready |
| Tabs | Home, Library, Practise (centre button), Reels, Settings |
| Library | Video, Notes (offline download), Reels, My List, Activity (exercises, flashcard) |
| Learning | Course, Video player (speed, seek, Ask a doubt, Try the code), Note reader (text size, highlights, Ask AI), Exercise (MCQ, fill-in, true/false), Result |
| More | Notifications, Streak, Privacy, Search |

Theme switching (Light, Dark, System) lives in **Settings › Appearance**.

## Project layout

```
src/
  app/          routes (Expo Router): every file is a screen, _layout.tsx files are navigators
  components/   shared UI kit (Txt, Button, Card, Sheet, Toast, …)
  data/         sample content and images (swap for API data later)
  store/        app state with AsyncStorage persistence
  theme/        colour tokens (light/dark), fonts, radii
```

All sample content is in `src/data/content.ts`. App state such as login, saved items, XP and theme persists on the device under the key `curiomate:state:v1`. Video playback and the OTP check are simulated, so the prototype needs no backend.

## Building for the stores

```bash
npx eas-cli@latest build --profile development   # dev client
npx eas-cli@latest build --platform all          # store builds
```
