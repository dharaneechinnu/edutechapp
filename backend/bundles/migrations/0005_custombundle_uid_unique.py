import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 3 of 3: every row has an id now, so make it required and unique."""

    dependencies = [("bundles", "0004_custombundle_uid_fill")]

    operations = [
        migrations.AlterField(
            model_name="custombundle",
            name="uid",
            field=models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes"),
        ),
    ]
