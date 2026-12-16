# Learning paths

A **learning path** is a route through items from any course: reels, videos, notes, quizzes, custom activities, whole courses, even other paths. Courses stay as they are. A path is a layer across them. Teachers use paths for things like a revision route before an exam, a bridge between two courses, or catch-up work for one batch.

Students see a path when three things are true:

1. The path is **published**.
2. It is **assigned** to them, either to a cohort they belong to or to them alone.
3. The **`learning_paths`** flag is on ([feature flags](feature-flags.md)). It is off on servers until you switch it on.

## Making a path (CMS › Content › Learning paths)

1. Select **New path**. It starts as a draft, so students can't see it yet.
2. Give it a title and a one-sentence description: what students reach by the end.
3. Under **Steps**, select **Add step** and search by title. Any course, activity, reel or other path can be a step. Each item can appear once in a path.
4. Put the steps in order with the arrows. For each step you can set:
   - **Required or Optional.** Optional steps never hold later steps back, and they don't count toward finishing.
   - **Waits for.** A step opens when the step before it is done. Pick an earlier step here to let the path branch, for example two steps that both open after step 1.
   - **Pass mark %** (quizzes and custom activities only). The step counts as done only once the student's best score reaches it.
5. Choose when the path is **finished**: when every required step is done, or when a share of the steps is done (for example 80%).
6. Select **Save**, then **Publish**.

Publishing stops and says why when the path:
- has no steps;
- has a step whose item is a draft or was deleted;
- contains itself through a nested path.

## Assigning

In the editor's right-hand panel, pick a cohort and select **Assign**. Everyone in that cohort sees the path in the app.

To assign one learner, use the API with Learners access: `POST /api/cms/paths/<id>/assign/ {"user": <id>}`. Content admins don't have Learners access by default, so they assign cohorts. The CMS shows a learner only by name, never by phone number.

Removing an assignment or unpublishing hides the path at once. Students keep their progress in every item.

## What counts as done

The app's existing records decide this, so nothing new is asked of students:

| Step | Done when |
|---|---|
| Quiz or custom activity | Any attempt, or a best score at the pass mark when one is set |
| Notes | Marked as read |
| Video | Watched to 90% |
| Any lesson in a course | Marked done in the course |
| Reel | Watched to the end, or its quick check answered |
| Course | Every lesson in it done |
| Path | That path finished (nested paths go at most 3 deep) |

## In the app

- **Home** shows **Your path**: the first unfinished path, how far along the student is, and the next step. Tapping it opens the path.
- The path screen lists every step:
  - done steps are ticked;
  - the next step is highlighted;
  - locked steps say what opens them, for example "Finish “Loops quiz” first."
- When a path is finished, the app says so once, and the path screen shows **Path finished**.
- It works offline from the last saved copy. New progress shows the next time the app connects.

## Deleting

- Deleting an activity, reel, course or path removes it from every path it was in.
- Deleting a path removes it for students at once. Their progress in each item stays.

## For developers

- Models: `learning/models.py` (`LearningPath`, `PathStep`, `PathAssignment`, `LearningPathTranslation`).
- Progress: `learning/progress.py`. API: `learning/paths.py`.
- CMS: `GET/POST /api/cms/paths/`, `GET/PATCH/DELETE /api/cms/paths/<id>/` (PATCH `steps` replaces the list), `POST /api/cms/paths/<id>/assign/`, `DELETE /api/cms/paths/<id>/assign/<aid>/`.
- Students: `GET /api/paths/`, `GET /api/paths/<slug>/`. Bootstrap carries `me.paths`.
- Paths are also a link kind (`path:<uid>`), so a **Next steps** link can point to a path.
