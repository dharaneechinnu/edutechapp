"""Where a student is on a learning path: which steps are done, open or locked, and whether the path is finished.

A step is done when the student has finished its item, using the records the app already sends:
- activity: a quiz or custom attempt (at least `min_score` percent when set), a note read, a video watched to 90%,
  or the lesson marked done in a course;
- reel: watched to the end, or its quick check answered;
- course: every lesson in it done;
- path: that path finished (nested paths go at most 3 deep, so a loop can never hang).

A step opens when the step before it is done, or the step it names in `requires_step`. Optional steps never hold
anything back. Everything for one student is read in a few queries, however many paths there are.
"""

from dataclasses import dataclass, field

from django.db.models import Max

VIDEO_DONE = 90
MAX_DEPTH = 3


@dataclass
class Facts:
    """What one student has finished, read once per request."""

    activities: set = field(default_factory=set)
    best: dict = field(default_factory=dict)  # activity id -> best percent
    reels: set = field(default_factory=set)
    lessons: set = field(default_factory=set)
    course_lessons: dict = field(default_factory=dict)  # course id -> lesson ids


def facts_for(user, course_ids=()) -> Facts:
    from content.models import CourseSection, SectionActivity
    from engagement.models import Attempt, LessonDone, NoteRead, QuizAnswer, ReelView, VideoProgress

    f = Facts()
    if not (user and user.is_authenticated):
        return f
    for row in Attempt.objects.filter(user=user, total__gt=0).values("exercise_id").annotate(best=Max("score"), total=Max("total")):
        f.best[row["exercise_id"]] = round(100 * row["best"] / row["total"])
    f.activities |= set(f.best)
    f.activities |= set(NoteRead.objects.filter(user=user).values_list("activity_id", flat=True))
    f.activities |= set(VideoProgress.objects.filter(user=user, percent__gte=VIDEO_DONE).values_list("activity_id", flat=True))
    done = LessonDone.objects.filter(user=user)
    f.lessons = set(done.values_list("lesson_id", flat=True))
    f.activities |= set(done.values_list("lesson__activity_id", flat=True))
    f.reels = set(ReelView.objects.filter(user=user, completed=True).values_list("reel_id", flat=True))
    f.reels |= set(QuizAnswer.objects.filter(user=user).values_list("reel_id", flat=True))
    if not course_ids:
        return f
    modules: dict[int, list[int]] = {}
    for course_id, module_id in CourseSection.objects.filter(course_id__in=course_ids).values_list("course_id", "module_id"):
        modules.setdefault(course_id, []).append(module_id)
    by_module: dict[int, set] = {}
    wanted = {m for ms in modules.values() for m in ms}
    for module_id, lesson_id in SectionActivity.objects.filter(module_id__in=wanted).values_list("module_id", "id"):
        by_module.setdefault(module_id, set()).add(lesson_id)
    f.course_lessons = {c: set().union(*(by_module.get(m, set()) for m in ms)) for c, ms in modules.items()}
    return f


class Progress:
    """Step states for any number of paths, for one student."""

    def __init__(self, user):
        self.user = user
        self.facts = Facts()
        self.rows: dict = {}  # (kind, uid) -> model row, filled by load()
        self._paths: dict = {}

    def load(self, paths):
        """Read every item the paths point at (one query per kind), nested paths included."""
        from .models import LearningPath
        from .refs import load

        todo = list(paths)
        seen = set()
        for _ in range(MAX_DEPTH + 1):
            refs = []
            nested = []
            for p in todo:
                if p.id in seen:
                    continue
                seen.add(p.id)
                self._paths[p.uid] = p
                for s in p.steps.all():
                    refs.append((s.kind, s.uid))
                    if s.kind == "path":
                        nested.append(s.uid)
            self.rows.update(load(refs))
            todo = [p for p in LearningPath.objects.filter(uid__in=nested).prefetch_related("steps") if p.uid not in self._paths]
            if not todo:
                break
        # Only the courses these paths use need their lesson lists.
        self.facts = facts_for(self.user, [row.id for (kind, _), row in self.rows.items() if kind == "course"])
        return self

    def for_user(self, user) -> "Progress":
        """The same loaded paths and items, with another student's facts: for totals across many learners."""
        other = Progress(user)
        other.rows, other._paths = self.rows, self._paths
        other.facts = facts_for(user, [row.id for (kind, _), row in self.rows.items() if kind == "course"])
        return other

    def item_done(self, kind, uid, min_score=None, depth=0) -> bool:
        row = self.rows.get((kind, uid))
        if row is None:
            return False
        f = self.facts
        if kind == "activity":
            if min_score and row.type in ("quiz", "custom"):
                return f.best.get(row.id, 0) >= min_score
            return row.id in f.activities
        if kind == "reel":
            return row.id in f.reels
        if kind == "course":
            lessons = f.course_lessons.get(row.id, set())
            return bool(lessons) and lessons <= f.lessons
        if kind == "path":
            path = self._paths.get(uid)
            return bool(path) and depth < MAX_DEPTH and self.state(path, depth + 1)["complete"]
        return False

    def state(self, path, depth=0) -> dict:
        """{"steps": [{step, done, open, reason}], "done", "total", "percent", "complete", "next"}"""
        steps = [s for s in path.steps.all() if (s.kind, s.uid) in self.rows and getattr(self.rows[(s.kind, s.uid)], "is_published", False)]
        done = {s.id: self.item_done(s.kind, s.uid, s.min_score, depth) for s in steps}
        out, prev = [], None
        for s in steps:
            gate = s.requires_step_id if s.requires_step_id in done else (prev.id if prev else None)
            is_open = done[s.id] or gate is None or done.get(gate, True)
            reason = ""
            if not is_open:
                before = next((x for x in steps if x.id == gate), None)
                reason = f"Finish “{self.title(before)}” first." if before else "Finish the step before this one first."
            out.append({"step": s, "done": done[s.id], "open": is_open, "reason": reason})
            if s.required:
                prev = s
        required = [x for x in out if x["step"].required] or out
        finished = sum(1 for x in required if x["done"])
        total = len(required)
        percent = round(100 * finished / total) if total else 0
        if path.completion == "percent":
            complete = total > 0 and percent >= max(1, min(100, path.completion_percent))
        else:
            complete = total > 0 and finished == total
        nxt = next((x for x in out if x["open"] and not x["done"]), None)
        return {"steps": out, "done": finished, "total": total, "percent": percent, "complete": complete, "next": nxt}

    def title(self, step) -> str:
        row = self.rows.get((step.kind, step.uid))
        return getattr(row, "title", "") if row else ""
