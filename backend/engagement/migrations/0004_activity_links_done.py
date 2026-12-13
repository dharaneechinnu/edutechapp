import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Note reads and video progress now point only at Activity."""

    dependencies = [("engagement", "0003_activity_links_add"), ("content", "0012_activity_data")]

    operations = [
        migrations.RemoveConstraint(model_name="noteread", name="one_read_per_note"),
        migrations.RemoveField(model_name="noteread", name="note"),
        migrations.AlterField(model_name="noteread", name="activity", field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="reads", to="content.activity")),
        migrations.AddConstraint(model_name="noteread", constraint=models.UniqueConstraint(fields=("user", "activity"), name="one_read_per_note")),
        migrations.RemoveConstraint(model_name="videoprogress", name="one_progress_per_video"),
        migrations.RemoveField(model_name="videoprogress", name="video"),
        migrations.AlterField(model_name="videoprogress", name="activity", field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="progress", to="content.activity")),
        migrations.AddConstraint(model_name="videoprogress", constraint=models.UniqueConstraint(fields=("user", "activity"), name="one_progress_per_video")),
    ]
