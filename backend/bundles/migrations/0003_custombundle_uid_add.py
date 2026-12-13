from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 1 of 3: add the permanent id as an empty column, so existing rows don't all get the same value."""

    dependencies = [("bundles", "0002_custom_bundles")]

    operations = [
        migrations.AddField(model_name="custombundle", name="uid", field=models.UUIDField(null=True, editable=False)),
    ]
