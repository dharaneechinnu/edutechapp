# Feature flags

Turn parts of the app on or off for everyone, or for some learners, without shipping a new app. Use them to try a new practice screen with 20% of learners first, hide a feature that has a bug, or launch something to Android before iOS.

## Flags the app uses today

| Key | What it controls | Default |
| --- | --- | --- |
| `reel_comments` | Comment button and list on reels | On, everyone |
| `ask_ai` | **Ask AI** on notes and **Ask a doubt** in the video player | On, everyone |
| `offline_downloads` | Download notes and videos (Courses › Notes, player, Settings › Downloads). Notes downloads also need the `notes` flag | On, Android and iOS |
| `streak_freeze` | Protect one missed day on the Streak screen | On, signed-in learners |
| `notes` | The standalone **Notes** list under Courses, the "Read" step on Home and notes in Search. Notes that are lessons inside a course always open | **Off** |
| `games` | The **Games** tab in the bottom bar (where **Me** used to be; profile and settings now open from the avatar in the top bar). It lists every custom bundle activity whose **Show in Games** switch is on (the default) | On, everyone |
| `connected_learning` | **Next steps** suggestions after reels, lessons, quizzes and finished courses, from links staff add in the CMS ([connected learning](connected-learning.md)). The app shows them in sample mode | **Off** on servers until links are added |
| `learning_paths` | **Learning paths** on Home and the path screen, for paths staff assign in the CMS ([learning paths](learning-paths.md)). The app shows a sample path in sample mode | **Off** on servers until paths are assigned |
| `ai_suggestions` | Staff only: the CMS **AI suggestions** (Suggest buttons, review page) and the `/mcp/` endpoint ([AI content assistant](ai-content-assistant.md)). Needs an AI provider | **Off** until an admin turns it on |
| `game_leaderboards` | Ranked best scores for games in the app's Games tab, `/api/games/<id>/leaderboard/`, and the overall rank with badges in the top bar ([custom bundles](custom-bundles.md#scores-and-leaderboards)). Best scores show without it | **Off** until an admin turns it on |
| `learning_agenda` | Home's **Coming up** (live class, path, finish date), the **Continue** card and next stops on Courses, **Saved** beside Courses, and the daily-goal chip on Reels ([learning agenda](learning-agenda.md)) | On, everyone |
| `new_practice_ui` | A trial practice layout (not used by the app yet) | Off, 20% rollout |

`python manage.py seed_demo` creates these.

## Who gets a flag

Rules are checked in this order:

1. **On** switch off → off for everyone.
2. **Testers** (phone numbers) → on for them, whatever the other rules say.
3. **Audience:** everyone, learners only, or staff only.
4. **Platforms:** Android, iOS, web (empty = all).
5. **Minimum app version**, e.g. `1.2.0`. Older apps get it off.
6. **Rollout %:** each person lands in a stable bucket from 0 to 99, so they never flip between on and off. When you raise 20% to 50%, the first 20% stay in.
   - Signed-in learners are bucketed by account.
   - Guests are bucketed by device.

## Change one

- **CMS → Feature flags:** a switch on each row for quick on/off. Click a row to edit the audience, rollout, platforms, version and testers. Admins and Super admins can do this.
- **Django admin → Feature flags:** for Super admins.

The app picks up changes on its next launch or refresh (pull down on Home).

## Use one in app code

```tsx
const { flag } = useContent();
if (flag('reel_comments')) { /* show the comment button */ }
flag('new_feature', false); // second argument = value before the server answers, or if the flag doesn't exist
```

A flag the server doesn't know returns that second argument, which is **on** by default. Pass `false` for anything that should stay hidden until you create the flag.

## For developers

- **Backend:** `backend/flags`. The `FeatureFlag.is_on_for()` model method holds the rules. `GET /api/flags/` returns `{ "flags": { "key": true } }` for the caller, and the same map is inside `/api/bootstrap/`.
- **Request headers:** the app sends `X-App-Platform`, `X-App-Version` and `X-Device-Id`, which the rules use.
- **CMS API:** `/api/cms/flags/`.
