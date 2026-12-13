from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 1 of 3: add the permanent id as an empty column, so existing rows don't all get the same value."""

    dependencies = [("content", "0007_custom_bundles")]

    operations = [
        migrations.AddField(model_name="notification", name="uid", field=models.UUIDField(null=True, editable=False)),
    ]
