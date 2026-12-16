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
- After a missed quiz, items on the **topic of the missed questions** come before the others, if you gave those questions a topic (see below).
- Everything works offline: links arrive with the rest of the content.

The **What a student sees** box in the editor applies these same rules, so you can check the result for each place before you turn the flag on.

## Subjects, topics and tags

Each activity, reel and course editor also has a **Subject and tags** section. In it, say what the item is about and who it suits:

- **Subject, topic and subtopic**: chosen from lists. Edit the lists under **Content › Subjects & tags**. Topics go two levels deep: a topic, then its subtopics.
- **Tags**: free words, separated by commas. They are always stored in lower case, so "Loops" and "loops" are one tag. Renaming a tag to one that already exists merges the two.
- **Short description**: one or two sentences.
- **What learners can do after it**: up to 8 short lines.
- **Difficulty**: intro, core or stretch.
- **Suits**: anyone, school students or college students. For school students you can add a class range, such as 6 to 8.
- **Minutes**: about how long it takes.

Select **Save details** to save this section. It saves separately from the editor's **Save**. The app receives this information with the rest of the content. Later phases use it for topic-aware suggestions and search.

## Quality check

While the `connected_learning` flag is on, the content quality report lists published items that have **no next step** linked. This is a "should": nothing is broken, but students get no suggestion after that item.

## Question topics and "Worth another look"

In the activity editor, each quiz question has an optional **Topic** (from **Subjects & tags**). It says what the question checks. Giving questions a topic turns on three things:

- **Better next steps.** After a missed quiz, the next steps on the same topic as the missed questions come first.
- **"Worth another look" for the student.** It appears under **Profile › My learning › Paths and refreshers** when questions on a topic were missed in **2 or more quizzes in the last 14 days**. Each topic gets one short refresher: an item with that topic in its **Subject and tags**, intro difficulty first, never a stretch item. The topic disappears when the student passes the same quiz again with nothing wrong. The wording is always encouraging, and only the student sees it.
- **"Topics students find hard"** on the dashboard (below).

The server works out which answers were wrong when it marks the quiz, so older versions of the app count too. Correct answers still never reach the app before the student answers.

## Search

App search also matches an item's subject, topic, subtopic and tags, not only its title. It shows results in groups (paths, courses, videos, practice, notes, reels). When a result matched on a topic or tag, the row says which one.

## Deleting items

Deleting an activity, reel or course also deletes its links, both ways, and its subject and tags. The delete check in the CMS says how many links go with it.

## What we measure

Each time suggestions appear, the server adds to a **daily count** per link and place. It stores no list of who saw what. When a student taps a suggestion, it stores an **opened** event. If they then finish that item, it stores a **completed** event. Signed-out students are counted by device, not by name. Tap events are kept for **180 days**. Each day, older events are added to the daily totals and then deleted (the `jobs` service in `deploy/` runs `python manage.py prune_rec_events`). On phones, events wait while the phone is offline and are sent when the app next opens.

### The Connected learning dashboard

Open **Dashboard › Connected learning**. Anyone who can see the dashboard can open it. It shows totals only and never names a student. Filter by days (7, 14 or 30), cohort, and the kind of item the suggestion came after. It shows:

- **Suggestions shown, opened, and finished after opening**, with the open rate (opened ÷ shown).
- **Most shown suggestions**, with each one's numbers, and how each place performs (after a reel, after a missed quiz…).
- **Shown often, rarely opened**: shown 20 times or more with fewer than 1 in 20 opened. Try a clearer note, or link a different item.
- **Learning paths**: for each assigned path, how many learners have it, started it and finished it. Progress is worked out for up to 150 learners per view in total; a path past that is marked "counted for some learners only".
- **Topics students find hard**: missed questions per topic. A topic shows only once **3 or more learners** have missed it, so no one can be picked out.

With a cohort chosen, the opens, finishes, paths and topics are for that cohort. "Shown" stays a count for everyone, because it is stored as a daily total and not per student, so the open rate is hidden. Numbers refresh every 5 minutes.

## For developers

- Backend: `backend/learning/`. The rules are in `recommend.py`, and the shared test cases in `fixtures/next_steps_cases.json`.
- App: `mobile-app/src/store/nextStepRules.ts`, `nextSteps.ts` and `components/NextSteps.tsx`. Run `node --experimental-strip-types scripts/check-next-steps.mjs` in `mobile-app/` to check the app's copy of the rules against the same cases.
- Taxonomy and metadata API: `GET /api/cms/taxonomy/`, `subjects/`, `topics/`, `tags/`, `GET/PUT /api/cms/meta/<kind>/<uid>/`. The app receives `meta` in `/api/bootstrap/`.
- API: `GET/POST /api/cms/links/`, `/api/cms/links/<id>/`, `/api/cms/links/reorder/`, `/api/cms/links/preview/<kind>/<uid>/`, `/api/cms/search/`. The app receives `links` in `/api/bootstrap/` and sends events to `POST /api/recs/events/`.
