import uuid

from django.db import migrations


def fill(apps, schema_editor):
    Model = apps.get_model("content", "notification")
    for row in Model.objects.filter(uid__isnull=True).only("pk"):
        row.uid = uuid.uuid4()
        row.save(update_fields=["uid"])


class Migration(migrations.Migration):
    """Step 2 of 3: give every existing row its own id."""

    dependencies = [("content", "0008_notification_uid_add")]

    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
