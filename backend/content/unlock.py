"""Which lessons a learner may open now, and why a closed one is closed.

A lesson here is one activity placed in a section (SectionActivity); the app calls it a lesson.

Two layers decide it:

1. The course's unlock mode.
   in_order  a lesson opens once every lesson before it is finished (the default, and how courses always worked).
   open      nothing is closed by position.
2. Rules on a section or lesson, which apply in both modes:
   - a section's or lesson's "opens on" date has not come yet
   - the lesson needs another lesson finished first
   - the lesson needs a minimum percent on that lesson's practice set (a lesson with no practice set counts as 100%)

A lesson the learner already finished is always open. The app only displays this: the API refuses to finish a
closed lesson (see engagement.views.complete), so a modified client cannot skip ahead.
"""

from dataclasses import dataclass
from datetime import datetime

from django.utils import timezone

IN_ORDER, OPEN = "in_order", "open"


@dataclass(frozen=True)
class Gate:
    open: bool
    reason: str | None = None  # order | date | prerequisite | score
    opens_on: datetime | None = None
    message: str = ""


OPEN_GATE = Gate(True)


def when(moment: datetime) -> str:
    """"14 Dec 2026, 9:00 am" in the server's time zone."""
    return timezone.localtime(moment).strftime("%d %b %Y, %I:%M %p").lstrip("0").replace("AM", "am").replace("PM", "pm")


def _percent_by_lesson(user, lessons, wanted: set[int]) -> dict[int, int]:
    """The percent each wanted lesson counts for: its best quiz score, or 100 when it isn't a quiz."""
    from engagement.models import Attempt

    out: dict[int, int] = {}
    scored = {l.id for l in lessons if l.activity.type in ("quiz", "custom")}
    by_exercise = {l.activity_id: l.id for l in lessons if l.id in wanted and l.id in scored}
    for l in lessons:
        if l.id in wanted and l.id not in scored:
            out[l.id] = 100
    if by_exercise and user is not None:
        for exercise_id, score, total in Attempt.objects.filter(user=user, exercise_id__in=by_exercise).values_list("exercise_id", "score", "total"):
            if total:
                lesson_id = by_exercise[exercise_id]
                out[lesson_id] = max(out.get(lesson_id, 0), round(score * 100 / total))
    return out


def course_gates(user, course, modules, done: set[int], now: datetime | None = None) -> dict[int, Gate]:
    """A Gate for every lesson in the course. `modules` are the course's sections in order, each with its lessons."""
    now = now or timezone.now()
    ordered = [(m, l) for m in modules for l in m.items.all()]
    lessons = [l for _, l in ordered]
    by_id = {l.id: l for l in lessons}
    needs_score = {l.required_item_id for l in lessons if l.required_item_id and l.required_min_score}
    percent = _percent_by_lesson(user, lessons, needs_score) if needs_score else {}

    in_order = course.unlock_mode == IN_ORDER
    chain_open = True  # every lesson before this one is finished
    gates: dict[int, Gate] = {}
    for module, lesson in ordered:
        if lesson.id in done:
            gates[lesson.id] = OPEN_GATE
            continue
        gate = OPEN_GATE
        if in_order and not chain_open:
            gate = Gate(False, "order", None, "Finish the lessons before this one first.")
        elif module.available_from and module.available_from > now:
            gate = Gate(False, "date", module.available_from, f"This section opens on {when(module.available_from)}.")
        elif lesson.available_from and lesson.available_from > now:
            gate = Gate(False, "date", lesson.available_from, f"This lesson opens on {when(lesson.available_from)}.")
        elif lesson.required_item_id:
            required = by_id.get(lesson.required_item_id)
            name = f"“{required.activity.title}”" if required else "the lesson before it"
            if lesson.required_item_id not in done:
                gate = Gate(False, "prerequisite", None, f"Finish {name} first.")
            elif lesson.required_min_score and percent.get(lesson.required_item_id, 0) < lesson.required_min_score:
                gate = Gate(False, "score", None, f"Score at least {lesson.required_min_score}% on {name} first.")
        gates[lesson.id] = gate
        if in_order:
            chain_open = False  # the first lesson not finished holds back everything after it
    return gates


def gates_for(user, course) -> tuple[dict[int, Gate], list]:
    """Gates for a course read from the database (the lesson-done check). Also returns the sections."""
    from engagement.models import LessonDone

    modules = [p.module for p in course.course_sections.select_related("module").prefetch_related("module__items__activity")]
    # A finished lesson counts wherever it is shown: a lesson can sit in sections of several courses.
    done = set(LessonDone.objects.filter(user=user).values_list("lesson_id", flat=True))
    return course_gates(user, course, modules, done), modules


def is_open(user, lesson, course=None) -> bool:
    """May this learner open the lesson? Asked for one course, or (when a lesson is shared) any course that has it."""
    from .models import Course

    courses = [course] if course is not None else list(Course.objects.filter(modules=lesson.module_id).distinct())
    if not courses:
        return True  # in no course, nobody can reach it anyway
    return any(gates_for(user, c)[0].get(lesson.id, OPEN_GATE).open for c in courses)
