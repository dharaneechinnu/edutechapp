# Curiomate app

The learner app for Android, iOS and the web, built with Expo SDK 57, Expo Router and TypeScript. One codebase serves all three platforms; see [docs/web-app.md](../docs/web-app.md) for the wide-screen layout.

## Run it

Start the API first (see [`../backend/README.md`](../backend/README.md)), then:

```bash
cd mobile-app
npm install
cp .env.example .env     # set EXPO_PUBLIC_API_URL to your computer's Wi-Fi IP, e.g. http://192.168.1.20:8000
npx expo start           # add -c to clear the bundler cache
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). Leave `EXPO_PUBLIC_API_URL` empty to run on the built-in sample data.

Web: `npx expo start --web`. Builds: run `eas build` from this folder.

## Checks

```bash
npm run typecheck && npm run lint
npx expo-doctor
```

## Folders

```
src/
  app/          screens (Expo Router): every file here is a route
  api/          API client (tokens in SecureStore) and endpoints
  components/   shared UI (Txt, Button, Card, Sheet, CommentsSheet…)
  layout/       responsive layout: breakpoints, desktop sidebar, web keyboard shortcuts
  data/         built-in sample content and images
  store/        app state, content from the API, and actions that sync to it
  theme/        colours (light/dark), fonts, radii
  activity/ certificates/ cohorts/ mentor/ messages/   feature code
assets/         icons, splash and images
public/         web: HTML template, PWA manifest and icons
```

Coding rules for this app are in [AGENTS.md](AGENTS.md).
