# Learning agenda: what's coming and what to do next

Students told us two things: they can't see what is coming up, and after each step they aren't sure what to do next. This update puts **one clear next step and the road ahead** on Home, Courses, Saved and Reels. It never uses guilt or fake urgency: progress is shown as a date and a next stop, not a warning.

Switch it on or off with the **`learning_agenda`** flag (CMS › Feature flags). It is **on** for everyone by default. With it off, Home keeps its old layout, Courses shows the plain list, and Saved stays under Settings.

## What students see

| Where | What changed |
| --- | --- |
| **Home** | A **Coming up** section under the route: the live class of their cohort (set in [Cohorts](cohorts.md)), the next step of a [learning path](learning-paths.md) a teacher assigned, and **Finish by 13 Jan**, worked out from the course length and the student's daily goal (**Change** opens Settings). Today's ticket now asks for a practice set from the **same course** as the route. When every step is punched, the board says **Tomorrow starts here**, the screen says well done, and one more stop is offered but optional. |
| **Courses** | A **Continue** card on top opens the next stop of the course furthest along. Rows say **what comes next and how long it takes**, how much time is left and the finish date. Courses are grouped under **In progress** and **More courses**. |
| **Saved and Notes** | **Saved** (bookmarks) is now a tab beside Courses, with the next unread saved note on top as **Read now**. **Notes** still follows the `notes` flag. |
| **Reels** | A quiet **Today 6 of 10 min** chip shows progress toward the daily goal. After a reel's quick check, a reel from a course the student has started offers **Up next on your route**. |
| **Games** | The first game the student hasn't played sits on top as **Play next** (the same board as Home and Courses), with the rest under **More to play** and **Played**. Rows use their course's ticket colour, and a played game shows its best score in LED digits with the unit under it. With no games, the screen offers **Practise instead**. Games are still added in the CMS ([custom bundles](custom-bundles.md)); the `games` flag still hides the tab. |
| **Bottom bar** | Tapping a tab slides a marker to it, grows a pill behind the icon and plays a short animation on it (Home's arrow launches, the book flips, the film strip tilts and a play button pops in, the Games target grows while an arrow lands in it). Tab names: **Home**, Courses, Practise, Reels, Games. On wide screens the sidebar is used and the bottom bar is hidden. |

Reduce Motion (phone accessibility setting) turns the animations off: tabs just show their selected look.

## What teachers and staff need to know

- **Finish dates** need each course's **length** (hours) in the CMS. A course without a length shows no finish date.
- **The live class** shows once a student has joined a cohort that has a session scheduled.
- **The daily goal** is the student's own (Settings). The Reels chip counts time watching reels on that phone today.
- Nothing here needs staff action. To hide the new pieces, turn off `learning_agenda`.

## For developers

- Flag: `learning_agenda` (`backend/flags/migrations/0009_learning_agenda_flag.py`). The app reads it with `flag('learning_agenda', true)`.
- `mobile-app/src/lib/progress.ts`: time-left, finish date and next-lesson helpers.
- `AppState.today` (`steps`, `sec`, reset each day) is saved on the phone. `lessonDone` adds a step; Reels adds seconds while a reel plays.
- `mobile-app/src/components/TabBar.tsx` and `TabIcons.tsx`: the animated bar. All motion uses the native driver and checks `useReducedMotion`.
- Checks: `npm run typecheck && npm run lint` in `mobile-app`; `python manage.py makemigrations --check --dry-run && python manage.py test tests` in `backend`.
