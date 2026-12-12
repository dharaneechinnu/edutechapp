# Course structure and when lessons open

A course is made of **sections**, and each section holds **lessons**. A lesson opens a video, a note or a practice set (including an interactive activity). Staff build all of this in **CMS → Courses → the course → Lessons**.

## How lessons open

Each course has a setting, **How lessons open**:

| Setting | What learners see |
| --- | --- |
| **One after another** (the default) | A lesson opens once the lesson before it is finished. This is how every course worked before the setting existed. |
| **All open** | Every lesson is open from the start. Only the rules below hold a lesson back. |

## Rules on a lesson or section

Click the lock beside a lesson or section to open its rules. They work in both settings.

- **Opens on** (lesson or section). It stays closed until that date and time. A section's date closes every lesson in it. Times are in India time.
- **Finish first** (lesson). The learner must finish another lesson **from the same course** before this one opens.
- **Minimum score** (lesson, needs "Finish first"). The learner must reach this percent on that lesson's practice set. The best of their tries counts. If that lesson has no practice set (a video or note), finishing it counts as 100%.

A lesson that shows a rule has a chip under it ("Opens 14 Dec, 9:00 am", "After “Variables” with 70%+").

With **One after another**, a rule adds to the order; it doesn't replace it. A lesson with "Finish first" still waits for every lesson before it.

### What the learner sees

A closed lesson shows a lock and the reason on the course screen: "This lesson opens on 14 Dec 2026, 9:00 am.", "Finish “Variables” first.", "Score at least 70% on “Quiz 1” first." A section with a date shows "Opens 14 Dec" under its name.

Finished lessons always stay open, even if you add a rule later.

The API enforces the rules too: finishing a closed lesson is refused, so a learner can't skip ahead.

### What the CMS stops you doing

- A lesson can't need itself, a lesson from another course, or a lesson that needs it back (a loop).
- A minimum score needs a lesson to score on.
- Pick "Finish first" from lessons that are already saved. A lesson you just added appears in the list after you save the course.
- Deleting a lesson clears the rules that pointed at it. Deleting a section with lessons asks first and says what is lost.

## For developers

- `backend/content/unlock.py` holds the rules once. `course_gates()` returns an open or closed answer, with a reason and a message, for every lesson in a course.
- The course API (`/api/bootstrap/`, courses) adds `locked_reason` (`order`, `date`, `prerequisite`, `score`), `unlock_message` and `opens_on` to each lesson, and `opens_on` to each section. `state` stays `done`, `current` or `locked`, so older apps keep working: an open lesson is `current`.
- `engagement.views.unlocked()` calls the same code, so the API refuses to finish a closed lesson.
- Fields: `Course.unlock_mode`, `Module.available_from`, `Lesson.available_from`, `Lesson.required_lesson`, `Lesson.required_min_score` (migration `content 0004`).
- CMS: `cms/src/components/LessonRules.tsx` and `cms/src/lib/lessonRules.ts`. The course serializer validates the rules in `_save_prerequisites`.
- Tests: `backend/tests/test_unlock.py`.
