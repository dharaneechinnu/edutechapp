# Connected learning: next steps

After a student finishes something, the app suggests what to do next: a quiz after a reel, an easier video after a failed quiz, the next course after a finished one. **Staff choose these links in the CMS.** Nothing is guessed by the app, and no AI is involved yet.

Plan and later phases: [plans/connected-learning](plans/connected-learning/README.md).

## Turning it on

The feature is behind the `connected_learning` flag (see [feature flags](feature-flags.md)). It ships **off** on servers. Add a few links first, check them with the preview, then switch the flag on in the CMS (**Feature flags**). Turning it off hides every suggestion at once; your links are kept.

The app without a server (sample mode) shows sample suggestions, so the team can see the feature without setting anything up.

## Adding links in the CMS

Open an activity, a reel or a course and scroll to **Next steps** at the bottom of the editor. (A new item has to be saved first.)

1. Select **Add link**.
2. Choose the **link type** (table below).
3. Search for the item to link to by title. You can narrow the search to activities, reels or courses.
4. Optional: add a short **note** (up to 120 characters, plain text) that the student sees under the suggestion, e.g. "Watch this first if loops feel new".
5. Select **Add link**. It saves straight away. You don't need to save the editor.

Use the arrows to change the order (the first fitting link becomes the main suggestion) and the bin to remove a link. **Linked from** lists the items that point to this one.

People with view-only access see the links and the preview, without the controls.

### Link types

| Type | Means | Shown |
| --- | --- | --- |
| **Next** | What to do after this | After a reel, after a passed quiz or finished activity, after a finished course |
| **Practice** | Try it yourself | After a reel, on a video or notes lesson, after a failed quiz |
| **Related** | Same idea, another way in | After a reel, on a video or notes lesson |
| **Before this** | What to know first | On a video or notes lesson, **only until the student has done it** |
| **Another way** | Explains it differently | After a failed quiz (under half right) |
| **Go further** | Harder, for after a pass | After a passed quiz or finished activity, after a finished course |

### Where students see them

| Place in the app | Comes from links on |
| --- | --- |
| Reel, after the quick-check answer | the reel |
| Video player and notes, under the lesson | the video or notes activity |
| Result screen after a quiz or activity | the quiz or activity (pass and fail show different types) |
| Course page, once every lesson is done | the course |

### Rules the app follows

- **At most 3** suggestions at a time. The first is a big button, the others are quiet rows.
- Items the student hasn't done come first. Done items can still show, marked "done".
- Items that aren't published, and lessons still locked for the student, never show.
- The same item never shows twice in one place.
- Everything works offline: links arrive with the rest of the content.

The **What a student sees** box in the editor applies these same rules, so you can check the result for each place before you turn the flag on.

## Deleting items

Deleting an activity, reel or course also deletes its links, both ways. The delete check in the CMS says how many links go with it.

## What we measure

Each time suggestions appear, the server adds to a **daily count** per link and place. It stores no list of who saw what. When a student taps a suggestion, it stores an **opened** event. If they then finish that item, it stores a **completed** event. Signed-out students are counted by device, not by name. A CMS report on these numbers comes in a later phase.

## For developers

- Backend: `backend/learning/`. The rules are in `recommend.py`, and the shared test cases in `fixtures/next_steps_cases.json`.
- App: `mobile-app/src/store/nextStepRules.ts`, `nextSteps.ts` and `components/NextSteps.tsx`. Run `node --experimental-strip-types scripts/check-next-steps.mjs` in `mobile-app/` to check the app's copy of the rules against the same cases.
- API: `GET/POST /api/cms/links/`, `/api/cms/links/<id>/`, `/api/cms/links/reorder/`, `/api/cms/links/preview/<kind>/<uid>/`, `/api/cms/search/`. The app receives `links` in `/api/bootstrap/` and sends events to `POST /api/recs/events/`.
