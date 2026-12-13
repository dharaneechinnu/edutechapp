from django.db import migrations

OLD_KINDS = ["code", "cards", "web"]


def move(apps, schema_editor):
    Activity = apps.get_model("content", "Activity")
    ActivityVideo = apps.get_model("content", "ActivityVideo")
    ActivityNote = apps.get_model("content", "ActivityNote")
    Lesson = apps.get_model("content", "Lesson")
    Video = apps.get_model("content", "Video")
    Note = apps.get_model("content", "Note")
    VideoTranslation = apps.get_model("content", "VideoTranslation")
    NoteRead = apps.get_model("engagement", "NoteRead")
    VideoProgress = apps.get_model("engagement", "VideoProgress")

    # Code, flashcard and interactive activities are no longer offered: remove them, their placements and results.
    old = Activity.objects.filter(type__in=OLD_KINDS)
    Lesson.objects.filter(exercise__in=old).delete()
    old.delete()

    def free_slug(slug):
        base, n, out = slug[:34], 2, slug
        while Activity.objects.filter(slug=out).exists():
            out, n = f"{base}-{n}", n + 1
        return out

    first_meta = {}
    for lesson in Lesson.objects.order_by("order", "id"):
        key = ("v", lesson.video_id) if lesson.video_id else ("n", lesson.note_id) if lesson.note_id else None
        if key and lesson.meta and key not in first_meta:
            first_meta[key] = lesson.meta

    video_map, note_map = {}, {}
    for v in Video.objects.all():
        a = Activity.objects.create(
            uid=v.uid, slug=free_slug(v.slug), type="video", title=v.title, course_id=v.course_id, meta=first_meta.get(("v", v.id), ""),
            is_published=v.is_published, order=v.order, created_by_id=v.created_by_id, updated_by_id=v.updated_by_id, xp=0, from_video=v.id,
        )
        Activity.objects.filter(pk=a.pk).update(created=v.created, updated=v.updated)
        ActivityVideo.objects.create(activity=a, duration=v.duration, video_url=v.video_url)
        video_map[v.id] = a.id
    for n in Note.objects.all():
        a = Activity.objects.create(
            uid=n.uid, slug=free_slug(n.slug), type="notes", title=n.title, course_id=n.course_id, meta=n.meta or first_meta.get(("n", n.id), ""),
            is_published=n.is_published, order=n.order, created_by_id=n.created_by_id, updated_by_id=n.updated_by_id, xp=0, from_note=n.id,
        )
        Activity.objects.filter(pk=a.pk).update(created=n.created, updated=n.updated)
        ActivityNote.objects.create(activity=a, kind=n.kind, read_time=n.read_time, tint=n.tint, sections=n.sections, takeaway=n.takeaway, ai=n.ai)
        note_map[n.id] = a.id

    for lesson in Lesson.objects.all():
        target = lesson.exercise_id or video_map.get(lesson.video_id) or note_map.get(lesson.note_id)
        if target:
            Lesson.objects.filter(pk=lesson.pk).update(activity_id=target)
    # A lesson that opened nothing has nothing to show.
    Lesson.objects.filter(activity__isnull=True).delete()

    for t in VideoTranslation.objects.all():
        VideoTranslation.objects.filter(pk=t.pk).update(activity_id=video_map[t.video_id])
    for r in NoteRead.objects.all():
        NoteRead.objects.filter(pk=r.pk).update(activity_id=note_map[r.note_id])
    for p in VideoProgress.objects.all():
        VideoProgress.objects.filter(pk=p.pk).update(activity_id=video_map[p.video_id])


class Migration(migrations.Migration):
    """Step 2 of 3: copy every video and note into Activity (same slug and uid, so app links and saves still work),
    point lessons, translations, reads and progress at the copies, and drop the code / cards / interactive kinds.
    Going back only rebuilds the empty tables: the copied rows are not split out again."""

    dependencies = [("content", "0011_activity_table"), ("engagement", "0003_activity_links_add"), ("bundles", "0006_remove_interactive")]

    operations = [migrations.RunPython(move, migrations.RunPython.noop)]
