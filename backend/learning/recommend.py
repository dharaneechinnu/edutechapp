"""Which suggestions a student sees, by simple rules (no machine learning).

The app runs the same rules offline (mobile-app/src/store/nextSteps.ts); both are checked against the cases in
fixtures/next_steps_cases.json.

1. Only relations that fit the place (SURFACE_RELATIONS). A "before this" link shows only while it isn't done.
2. Hidden targets are dropped (unpublished, or closed for this student).
3. Not-done items come first, then the order staff set. At most 3.
"""

SURFACE_RELATIONS = {
    "reel": ("next", "related", "practice"),
    "lesson": ("prerequisite", "related", "practice"),
    "quiz_fail": ("alternative", "practice"),
    "quiz_pass": ("next", "advanced"),
    "course_done": ("next", "advanced"),
}
LIMIT = 3


def next_steps(links, surface, *, done=frozenset(), hidden=frozenset(), limit=LIMIT, preferred=frozenset()):
    """links: dicts with relation, order, target (a hashable key, e.g. "activity:<slug>"). Returns the chosen links.

    preferred: targets to lift above staff order (after not-done), e.g. items on the topic of a missed question.
    """
    allowed = SURFACE_RELATIONS.get(surface, ())
    seen, rows = set(), []
    for i, link in enumerate(links):
        target = link["target"]
        if link["relation"] not in allowed or target in hidden or target in seen:
            continue
        if link["relation"] == "prerequisite" and target in done:
            continue
        seen.add(target)
        rows.append((target in done, target not in preferred, link.get("order", 0), i, link))
    rows.sort(key=lambda r: r[:4])
    return [r[4] for r in rows[:limit]]
