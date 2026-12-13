import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Note reads and video progress get a link to the new Activity rows (filled in content 0012)."""

    dependencies = [("engagement", "0002_reel_views"), ("content", "0011_activity_table")]

    operations = [
        migrations.AddField(model_name="noteread", name="activity", field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.CASCADE, related_name="reads", to="content.activity")),
        migrations.AddField(model_name="videoprogress", name="activity", field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.CASCADE, related_name="progress", to="content.activity")),
    ]
