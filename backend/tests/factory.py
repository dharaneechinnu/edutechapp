"""Small helpers that make content rows the way the CMS would, for tests."""

from content.models import Activity, ActivityNote, ActivityVideo, Question


def activity(slug, type="quiz", title=None, *, questions=0, **fields):
    """An activity of any kind, with the part that kind needs (video details, notes, or quiz questions)."""
    fields.setdefault("is_published", True)
    a = Activity.objects.create(slug=slug, type=type, title=title or slug, **fields)
    if type == "video":
        ActivityVideo.objects.create(activity=a, duration="5:00")
    elif type == "notes":
        ActivityNote.objects.create(activity=a, sections=[{"heading": "One", "text": "Text"}])
    for i in range(questions):
        Question.objects.create(exercise=a, order=i, kind="mcq", prompt=f"Q{i + 1}", options=["a", "b"], answer=0)
    return a
