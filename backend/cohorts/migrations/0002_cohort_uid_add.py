from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 1 of 3: add the permanent id as an empty column, so existing rows don't all get the same value."""

    dependencies = [("cohorts", "0001_initial")]

    operations = [
        migrations.AddField(model_name="cohort", name="uid", field=models.UUIDField(null=True, editable=False)),
    ]
