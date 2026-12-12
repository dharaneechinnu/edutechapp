# How courses, sections and activities fit together

Everything a learner opens is built from three kinds of things. Each is made once and can be used in many places.

```
Course ──< Course section >── Section ──< Lesson >── Video, Activity or Note
 (many)       (the link)       (many)      (many)
```

- **Course**: what learners enrol in.
- **Section**: a titled group of lessons. **One section can be in many courses** (for example "Variables" in both a beginner and a refresher course). Each course keeps its own order of sections.
- **Lesson**: one step inside a section. It opens a **Video**, an **Activity** (quiz, code exercise, flashcards, game, bundle) or a **Note**.
- **Video, Activity, Note**: made once, then used by any lesson in any section.

## In the CMS

| Where | What you do |
|---|---|
| **Courses** | Make a course. On the Lessons tab choose **New section** or **Use an existing section**, reorder, or take a section out. |
| **Sections** | The catalog of every section: where it is used, its permanent ID, delete when unused. |
| **Activities** | Three tabs: **Activities**, **Videos**, **Notes**. There are no separate Videos or Notes entries in the sidebar. |

Good to know:

- **Editing a shared section changes it in every course that uses it.** The course editor shows a "Shared · 2 courses" tag so this is never a surprise.
- **Taking a section out of a course never deletes it** or its lessons. It only stops that course showing it.
- **Deleting a course** deletes only the sections no other course uses. Shared ones stay.
- A section used by a course cannot be deleted from the Sections page. The message names the courses.
- **Progress is per lesson.** Finishing a shared lesson counts in every course that has it. Opening rules (in order or all open, opening dates, finish-first) are decided by the course the learner is in.
- A "finish this lesson first" rule can point at a lesson in the same section or in another section that shares a course with it.

## Permanent references

Every course, section, lesson, video, note, activity and reel has a **uid**: a permanent ID that is created with it and never changes, even if the title or slug does. Use it when another system needs to refer to an item. Each one also records who created it and who last changed it.

## Production-readiness checklist

- [x] Permanent uid on every course, section, lesson, video, note, activity and reel
- [x] Created by / last changed by on everything staff edit
- [x] A new item starts as a draft
- [x] Saving an out-of-date copy is refused with a clear message instead of overwriting a colleague
- [x] A course cannot go live while a lesson opens nothing or something hidden
- [x] Deleting something that is in use is refused (or only detaches), never half-deletes
- [x] Existing data is carried over by the database update (each old section keeps its course and position)
- [x] Backend tests cover sharing, ordering, detaching, deleting, progress and certificates

## For the person running the server

After pulling this change, update the database once, then restart:

```
python manage.py migrate
```

Until then the API answers "the database needs updating" (503) instead of failing.
