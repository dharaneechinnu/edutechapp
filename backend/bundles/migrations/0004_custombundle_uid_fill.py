import uuid

from django.db import migrations


def fill(apps, schema_editor):
    Model = apps.get_model("bundles", "custombundle")
    for row in Model.objects.filter(uid__isnull=True).only("pk"):
        row.uid = uuid.uuid4()
        row.save(update_fields=["uid"])


class Migration(migrations.Migration):
    """Step 2 of 3: give every existing row its own id."""

    dependencies = [("bundles", "0003_custombundle_uid_add")]

    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
