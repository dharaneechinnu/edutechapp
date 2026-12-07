# Interactive activities (HTML, CSS, JS)

Make an activity with your own web code in the CMS. Learners open it in the app on **Android and iOS** (and the web build). No app release is needed.

Curiomate is for people learning to code, so interactive activities are where hands-on practice goes beyond multiple choice. Ideas:
- put lines of code in order
- drag an array through a sorting algorithm step by step
- fix the bug in a small program
- build a SQL query from parts
- step through what a loop prints
- a mini code playground

## Make one

1. CMS → **Activities** → **New activity** → Type **Interactive (HTML, CSS, JS)**.
2. Add the files in one of two ways:
   - **Write code**: HTML, CSS and JS boxes. **Start from example** gives a working coding exercise (put the lines of a Python function in order) to change.
   - **Upload files**: a `.zip`, a whole folder, or loose files. It needs an `index.html` at the top, or inside one folder.
3. Check it in the **phone preview** beside the editor. Under it, **What the activity tells the app** shows each message the activity sends.
4. Turn on **Show in app** and **Save**. Learners get it on their next refresh. Each save is a new version with a new address, so phones never mix old and new files.

You can link it to a course lesson (type **Activity**) like any other activity, and it shows in **Practise**.

## Talk to the app

Every page gets a `Curiomate` object. You don't need to include anything.

| Call | What happens in the app |
| --- | --- |
| `Curiomate.ready()` | Hides the loading spinner (it also hides when the page loads) |
| `Curiomate.progress(0.5)` | Fills the progress bar at the top (0 to 1) |
| `Curiomate.complete({ score: 3, total: 4 })` | Opens the result screen. Gives the activity's XP the first time. Marks the linked lesson done |
| `Curiomate.close()` | Leaves the activity without finishing |
| `Curiomate.user.name`, `Curiomate.user.language` | The learner's name and app language (`en`, `ta`, …) |
| `Curiomate.theme` | `light` or `dark`. Also set as `data-theme` on `<html>` |

```html
<button onclick="Curiomate.complete({ score: 1, total: 1 })">I'm done</button>
```

The score is the activity's own count. It's shown to the learner and in CMS stats. XP is for finishing, so a page can't award itself extra.

## Rules

- **Size:** up to 30 MB, 400 files, 15 MB per file.
- **File types:** html, css, js, mjs, json, txt, md, csv, xml, svg, png, jpg, gif, webp, avif, ico, bmp, woff, woff2, ttf, otf, mp3, wav, ogg, m4a, mp4, webm, wasm, map. Anything else (for example `.exe`, `.py`, `.php`) is refused.
- **Paths:** relative links only (`css/app.css`, `./data.json`). ES modules (`<script type="module">`) and `fetch('data.json')` work.
- **Sandbox:** the page runs in a locked sandbox with its own blank origin.
  - It can't read the app's or the CMS's logins, cookies or storage.
  - `localStorage` isn't available, so keep state in variables.
  - Pop-up windows don't open.
  - Links to other websites open in the phone's browser.
- **Network:** scripts, fonts and images from `https://` sites load (for example a library from a CDN). The activity needs the internet to open.

## How it works (for developers)

- **Backend:** the `backend/bundles` app.
  - `builder.py` checks uploads: zip-bomb and path-escape checks, allowed types, `index.html`.
  - Files are stored under `media/bundles/<key>/`. `views.serve` sends them with `Content-Security-Policy: sandbox allow-scripts …`, and adds `__curiomate.js` (`sdk.js`) to every HTML page.
- **Production:** set `BUNDLE_BASE_URL` to serve activity files from their own domain (for example `https://play.curiomate.app` pointing at the same API). This keeps them fully apart from the API. Add that domain to `DJANGO_ALLOWED_HOSTS` too.
- **App:**
  - `mobile-app/src/activity/ActivityFrame.tsx` uses `react-native-webview`. It locks navigation to the activity's files and sends other links to the browser.
  - `ActivityFrame.web.tsx` uses a sandboxed `<iframe>`.
  - Messages are checked in `bridge.ts`.
- **Native builds:** `react-native-webview` is a native module. It is included in Expo Go, but the APK and iOS builds need one new build (`npx eas-cli@latest build`) to include it.
