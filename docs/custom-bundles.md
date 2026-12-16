# Custom bundles (reusable activity templates)

A **custom bundle** is a game or activity made once and reused for many topics. Upload it to the catalog in **CMS → Bundles**, then make activities from it in **Activities → New activity → Custom bundle**. Each activity gives the bundle its own topic: its own text (in every language) and its own content (questions, cards, steps). Learners play it in the app on Android, iOS and the web. No app release is needed.

A bundle is a folder with a `manifest.json` and web files that talk to the app through `LMSBridge` calls.

Custom bundle or Interactive activity?
- **Custom bundle**: one game, many topics. Example: a flashcard game used for "Parts of a plant", "Newton's laws" and "SQL joins". Change the content, not the code.
- **Interactive** (`docs/interactive-activities.md`): a one-off page made for a single activity.

## What a bundle is

A folder (or a .zip of it), up to 30 MB:

```
manifest.json   what the bundle is (required)
index.html      the page (or the file named in "entry")
main.js, styles.css, images, fonts…
```

The smallest `manifest.json`:

```json
{ "id": "plant-match", "version": "1.0.0", "name": "Plant parts match", "entry": "index.html", "minPlayerVersion": "1.0.0" }
```

Optional fields make it reusable:
- `activityTranslationKeys`: words each activity sets, e.g. `["title", "instructions"]`.
- `bundleTranslationKeys`: words every activity shares, e.g. button labels. These are translated once, on the bundle.
- `payloadSchema`: the content fields (a JSON Schema). Fields listed under `required` must be filled before an activity saves.
- `sampleData`: `{ "text": {...}, "payload": {...} }`. The preview plays this, and staff can start a new activity from it.

The upload check says what is wrong before anything is saved. Errors block the upload: a missing manifest or entry page, a bad id or version, a file that is too big, or `localStorage`/`sessionStorage`/cookies. Warnings don't block it: no `LMSBridge.submit()` (the learner gets no XP), no `lms:init` listener (the bundle can't read the CMS content), links to outside sites (they fail offline).

## How the bundle talks to the app

The app adds `LMSBridge` to the page. The page:

```js
window.addEventListener('lms:init', (e) => {
  const { text, payload, theme, language, mode } = e.detail;
  // draw the activity from payload, using text for every word
});
LMSBridge.updateProgress(3, 10);                 // fills the bar in the app header
LMSBridge.submit({ status: 'completed', rawScore: 80, timeSpentMs: 0, responses: [] }); // 0–100; ends the activity
```

Also available: `LMSBridge.haptic('selection')`, `playSound('correctAnswer')` (a vibration in the app for now), `exitReview()`, and the events `lms:reset`, `lms:pause` and `lms:resume`. `ready()` is sent automatically when the page loads.

`submit` sends the score to the server as a score out of 100. The learner gets the activity's XP once, and the lesson is marked done if it is open.

## Change the topic of an activity

Open the activity and go to **Content for this topic → Write with AI**:
1. Enter the topic and copy the prompt. It includes the bundle's content fields and sample data.
2. Paste the AI's JSON reply into the box.
3. Select **Use this content**, check it in the preview, then save.

You can also edit the content JSON by hand, or press **Use sample** to start from the bundle's sample.

## New versions

Open the bundle and upload the new folder. It needs the same `id` and a higher `version` (for example 1.0.0 → 1.1.0). Every activity using the bundle moves to the new version, and learners get it on their next refresh. A bundle that an activity uses can't be deleted.

## In the app

Each course has an **Activities** tab next to Lessons, Notes and About. It lists every activity in the course: those placed as lessons, in lesson order, then any activity tied to the course in the CMS that no lesson uses yet. Learners can open them for practice **whatever the lesson order or dates say**. Practising a closed lesson's activity gives XP but doesn't mark the lesson done. That still follows the course's unlock rules.

## Games

Every custom activity is also a game: it shows in the app's **Games** tab. To keep one out, open it in the activity editor and, under **Bundle**, switch off **Show in Games**.

- The Games tab (bottom bar) groups games by course, so learners can find and replay them there.
- It stays a normal activity: it can still sit in its course's sections as a lesson. XP is given once, wherever it is played. Like the course's Activities tab, playing it from Games doesn't mark the lesson done; that still follows the course's unlock rules.
- Pick the course in the activity's **Course** field so the Games tab can filter by course.
- Staff can hide the whole tab with the `games` feature flag (see [feature flags](feature-flags.md)).

## Safety

Bundles run in a sandbox with no access to the learner's account, the app's storage or cookies (`allow-scripts` without `allow-same-origin`). Their files are served with a strict security policy, and each upload gets a new address, so a new version never mixes with old cached files.
