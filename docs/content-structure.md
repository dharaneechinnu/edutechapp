# How courses, sections and activities fit together

Everything a learner opens is built from three things: a **course**, its **sections**, and the **activities** inside each section. Each is made once and can be used in many places.

```
Course ──< Course section >── Section ──< Placement >── Activity
 (many)       (the link)       (many)     (order, rules)   (video, quiz, notes or custom bundle)
```

- **Course**: what learners enrol in.
- **Section**: a titled group of activities, like "Fractions" or "Loops". **One section can be in many courses**; each course keeps its own order of sections.
- **Activity**: one thing a learner opens. There are exactly four kinds:

| Kind | What it is |
|---|---|
| **Video** | A video link or upload, with its length |
| **Quiz** | Questions with answers and a "why" for each |
| **Notes** | Short reading: sections, a highlight, a takeaway |
| **Custom bundle** | A mini-game made from a bundle on the Bundles page, with its own topic and content |

An activity is made once on the Activities page and can be placed in any number of sections. Its place in a section (its order, opening date and "finish this first" rule) belongs to that section.

The old kinds (code exercises, flashcard decks, web exercises) and **certificates** were removed, along with the public certificate check site.

## In the CMS

### Courses
Open a course and go to the **Activities** tab. You see the course the way learners do: each section, with its activities listed under it.

- Add a new section or use an existing one, reorder sections, or take one out.
- **Edit section and its activities** opens the section editor. If the course has unsaved changes, the CMS asks before leaving.
- Course details (title, cover, outcomes, languages) are on the **Details** and **About** tabs.

### Sections
The list of every section, where it is used and how many activities it has. Open one to:

- Change its **title** and **opening date**.
- **Choose its courses**: tick every course that should show it. A newly ticked course gets it at the end; reorder it from that course. Unticking a course takes it out of that course only. The section, its activities and learner progress are kept, and adding it back brings everything back.
- **Put its activities in order**: add from the activity library (grouped by kind, drafts marked), move up or down, take one out, and use the lock to set an opening date or an activity to finish first.

### Activities
One list for all four kinds. Use the tabs (**All, Video, Quiz, Notes, Custom bundle**), search, or filter by course. **New activity** asks which of the four kinds to make.

The editor's breadcrumb reads *Activities › Quiz › Pointers practice*. Click **Quiz** to go back to the list of quizzes.

### Reels
The reel editor shows a **live phone preview** on the right: the video full screen, the like, comment, share and save buttons, and the course, topic, title and caption, as the Reels tab shows them. Switch between **iPhone** and **Android**. If the reel has a quick check, switch to **Quick check** to see the question card. Learners only see which answer is right after they answer.

### In-app messages
**Button opens** appears once the button has text. Pick where it goes:

1. The kind of place: **App screen, Course, Practice, Notes** or **Website**.
2. The exact item from the list (drafts are marked). A website needs a full `https://` link.

A saved link that no longer matches anything (an item renamed or deleted) is flagged so you can choose again.

### Bundles
Upload a bundle (.zip or a folder with a `manifest.json`), check it, and upload new versions. The bundle's details (id, version, files, where it is used, download) are at the end of the form.

### Previews stay in view
In editors with a phone preview (reels, bundles, in-app messages, notifications), the preview stays on screen while you scroll the form. On a short screen the phone shrinks to fit.

### Simpler editors
Editors no longer have the side panel with status and details, the "1 of 14" pager, or a permanent ID field. The save bar at the bottom shows whether the item is live or a draft.

## Good to know

- **Editing a shared section changes it in every course that uses it.** The course editor marks shared sections.
- **Taking a section out of a course never deletes it** or its activities.
- **Deleting a course** deletes only the sections no other course uses.
- A section that a course uses can't be deleted; the message names the courses. An activity placed in a section can't be deleted either; the message names the section and course.
- **An activity can't change kind** after it is made. Make a new one instead.
- **Progress is per activity.** Finishing a shared activity counts in every course that has it. Opening rules come from the course the learner is in.
- A "finish this first" rule can point at an activity in the same section, or in another section that shares a course with it.

## Permanent references

Every course, section, activity and reel still has a **uid** that never changes, used in editor links such as `/activities/3f2a…/edit`. Staff don't need to see it, so the editors no longer show it.

## For the person running the server

After pulling this change, update the database once, then restart:

```
python manage.py migrate
```

The update moves every old video, note and exercise into the one activity list and keeps each one's place, order and rules. Take a backup first. Until it runs, the API answers "the database needs updating" (503) instead of failing.

On GitHub, the **portal checks** CI job no longer exists. Untick it under the branch protection rule's required status checks for `main`, or pull requests will wait for it forever.
