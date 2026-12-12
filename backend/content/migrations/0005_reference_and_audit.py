"""Give every content item a permanent UUID reference and record who created and last changed it.

Adding a unique UUID to rows that already exist needs three steps, or every old row would get the same
value: add the column empty, give each row its own UUID, then make it required and unique.
"""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

WITH_UID = ["course", "video", "note", "reel", "exerciseset", "module", "lesson"]
AUDITED = ["course", "video", "note", "reel", "exerciseset"]


def give_each_row_a_uid(apps, schema_editor):
    for name in WITH_UID:
        model = apps.get_model("content", name)
        rows = list(model.objects.filter(uid__isnull=True))
        for row in rows:
            row.uid = uuid.uuid4()
        model.objects.bulk_update(rows, ["uid"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("content", "0004_unlock_rules"),
    ]

    operations = (
        [migrations.AddField(model_name=m, name="uid", field=models.UUIDField(null=True, editable=False)) for m in WITH_UID]
        + [migrations.RunPython(give_each_row_a_uid, migrations.RunPython.noop)]
        + [
            migrations.AlterField(model_name=m, name="uid", field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True, help_text="Permanent reference. Never changes"))
            for m in WITH_UID
        ]
        + [
            migrations.AddField(
                model_name=m,
                name=f,
                field=models.ForeignKey(blank=True, editable=False, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL),
            )
            for m in AUDITED
            for f in ("created_by", "updated_by")
        ]
        + [
            migrations.AlterField(model_name="lesson", name=f, field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.RESTRICT, related_name="lessons", to=f"content.{target}"))
            for f, target in (("video", "video"), ("note", "note"), ("exercise", "exerciseset"))
        ]
    )
