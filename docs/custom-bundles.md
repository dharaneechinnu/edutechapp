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

## Scores and leaderboards

Every game keeps each student's **best score**. The Games tab shows it on each game ("Best 3,450 points"), and the result screen says when a student beats it. A game can also have a **leaderboard**: a ranked list of best scores.

### How a bundle scores

Add an optional `scoring` block to `manifest.json`. Without one, a game scores out of 100, as before.

```json
"scoring": { "type": "points", "max": 5000, "label": "points", "better": "higher", "leaderboard": true }
```

| Field | What it means |
|---|---|
| `type` | `percent`: `rawScore` is 0–100 (the default). `points`: `rawScore` is the game's own points, from 0 to `max` |
| `max` | Points games only: the highest possible score, a whole number up to 1,000,000. Higher scores are capped |
| `label` | The word after the number in the app: `points`, `stars`, `moves`, `seconds` |
| `better` | `higher` (most wins, the default) or `lower` (fewest moves or fastest time wins) |
| `leaderboard` | `false` for a game where ranking makes no sense. The default is `true` |

The game reports the score in its usual `submit` call, for example `LMSBridge.submit({ status: 'completed', rawScore: 3450 })`. It also gets `scoring` in `lms:init` (`e.detail.scoring`), so it can show "out of 5,000" itself. The upload check (code B30) reports a scoring block it can't read.

Rules the server follows:
- Only a **finished** play (`status: 'completed'`) can set a best score. A timed-out or quit play still counts as an attempt.
- Each student has one best score per game.
- For a points game, the score out of 100 that the CMS stats use is points ÷ max. For a "fewest wins" game, a finished play counts as full marks.
- Older app versions can't send points. For a points game they still get XP, but no best score.
- The game runs on the student's phone, so the server can't check its score. Leaderboards are for fun and never count towards marks.

### Leaderboards

- Turn on the **`game_leaderboards`** flag ([feature flags](feature-flags.md)). Until then, students see their best scores but no rankings.
- Each custom activity has a **Leaderboard** switch, under **Show in Games**. It is on by default, and it is greyed out when the bundle has no leaderboard or the activity isn't in Games.
- The board shows the **top 20** best scores. Equal scores share a rank, and whoever got there first is listed first. A student always sees their own best and rank, even outside the top 20.
- Only a **first name and last initial** show, never phone numbers. Students can hide themselves in **Settings › Privacy › Show me on leaderboards**: they then still see their own rank, but nobody else sees them. Staff accounts never appear.
- Students reach a board from the chart button on a game in the Games tab, or from **Leaderboard** on the result screen.

### Rank and badges (the mountain)

With `game_leaderboards` on, the top bar on the **Games tab** shows each student's **overall rank** as a small man climbing a mountain on a rope. Tapping it opens **My rank**. Home keeps the streak flame in its top bar, and the other tabs show neither.

- **How the rank is worked out:** every game with a leaderboard counts its best score on a 0–100 scale (a points game is points ÷ max, and a "fewest wins" game is how far under the max the student got), and the scales add up. A student who has played more games can climb higher, and the rank compares everyone who shows on leaderboards. Students who hid themselves still see their own place.
- **The mountain:** the upper half of the slope is the **top 20**, one step per place, and the summit is **#1**, marked with a flag. The lower half is everyone below 20. With 20 players or fewer the whole slope is shared. The first time the bar shows in a session the man walks up from the foot to his place. When the place improves he climbs on at a brisk pace and the number pops. A place that drops just moves him back, with no sad animation. With Reduce Motion he stands still.
- **Badges:** reaching a place earns a badge, kept for good even if the place changes. Each badge needs enough players behind it, so it means something:

  | Badge | Place | Fewest players |
  |---|---|---|
  | Top 20 | 20 or better | 40 |
  | Top 10 | 10 or better | 20 |
  | Top 5 | 5 or better | 10 |
  | Podium | 3 or better | 6 |
  | Champion | #1 | 2 |

  A pop-up says "Badge earned: Top 10!" once. **My rank** shows the five badges, locked or earned, and how many places away the next one is. The pegs on the rope in the top bar fill in as badges are earned.
- The ranking is worked out from every student's best scores and kept for up to a minute, so it can lag a little behind other students' games. It has not been load-tested with very large numbers of students.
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
