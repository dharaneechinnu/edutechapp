import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 3 of 3: lessons become SectionActivity (a placement of an activity in a section) and the separate
    video and note tables go."""

    dependencies = [("content", "0012_activity_data"), ("engagement", "0004_activity_links_done")]

    operations = [
        migrations.AlterField(
            model_name="course",
            name="unlock_mode",
            field=models.CharField(choices=[("in_order", "In order: each activity opens after the one before it"), ("open", "Open: every activity is open unless a rule says otherwise")], default="in_order", help_text="How activities open. Rules on a section or activity (dates, an activity to finish first) apply in both modes", max_length=10),
        ),
        migrations.DeleteModel(name="LessonTranslation"),
        migrations.RemoveField(model_name="lesson", name="title"),
        migrations.RemoveField(model_name="lesson", name="type"),
        migrations.RemoveField(model_name="lesson", name="meta"),
        migrations.RemoveField(model_name="lesson", name="video"),
        migrations.RemoveField(model_name="lesson", name="note"),
        migrations.RemoveField(model_name="lesson", name="exercise"),
        migrations.AlterField(model_name="lesson", name="activity", field=models.ForeignKey(on_delete=django.db.models.deletion.RESTRICT, related_name="placements", to="content.activity")),
        migrations.RenameField(model_name="lesson", old_name="required_lesson", new_name="required_item"),
        migrations.RenameModel("Lesson", "SectionActivity"),
        migrations.AlterField(model_name="sectionactivity", name="module", field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="content.module")),
        migrations.AlterField(
            model_name="sectionactivity",
            name="required_item",
            field=models.ForeignKey(blank=True, help_text="An activity in the same course the learner must finish first", null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="unlocks", to="content.sectionactivity"),
        ),
        migrations.AlterField(
            model_name="sectionactivity",
            name="required_min_score",
            field=models.PositiveSmallIntegerField(blank=True, help_text="Percent (0-100) the learner must reach on that quiz. Empty = finishing is enough", null=True),
        ),
        migrations.AddField(
            model_name="module",
            name="activities",
            field=models.ManyToManyField(blank=True, related_name="sections", through="content.SectionActivity", to="content.activity"),
        ),
        migrations.RemoveConstraint(model_name="videotranslation", name="one_video_translation_per_language"),
        migrations.RemoveField(model_name="videotranslation", name="video"),
        migrations.AlterField(model_name="videotranslation", name="activity", field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="translations", to="content.activity")),
        migrations.RenameModel("VideoTranslation", "ActivityTranslation"),
        migrations.AddConstraint(model_name="activitytranslation", constraint=models.UniqueConstraint(fields=("activity", "language"), name="one_activity_translation_per_language")),
        migrations.DeleteModel(name="Video"),
        migrations.DeleteModel(name="Note"),
        migrations.RemoveField(model_name="activity", name="from_video"),
        migrations.RemoveField(model_name="activity", name="from_note"),
        migrations.AlterField(
            model_name="activity",
            name="type",
            field=models.CharField(choices=[("video", "Video"), ("notes", "Notes"), ("quiz", "Quiz"), ("custom", "Custom bundle")], default="quiz", max_length=10),
        ),
    ]
