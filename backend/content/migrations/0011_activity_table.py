import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Step 1 of 3 to one Activity table: practice sets become Activity, and room is made for videos and notes."""

    dependencies = [
        ("content", "0010_notification_uid_unique"),
        ("bundles", "0005_custombundle_uid_unique"),
        ("engagement", "0002_reel_views"),
    ]

    operations = [
        migrations.RenameModel("ExerciseSet", "Activity"),
        migrations.AlterModelOptions(name="activity", options={"ordering": ["order", "id"], "verbose_name_plural": "activities"}),
        migrations.AlterField(
            model_name="activity",
            name="type",
            field=models.CharField(choices=[("video", "Video"), ("notes", "Notes"), ("quiz", "Quiz"), ("custom", "Custom bundle"), ("code", "Code"), ("cards", "Cards"), ("web", "Interactive")], default="quiz", max_length=10),
        ),
        migrations.AlterField(
            model_name="activity",
            name="course",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="activities", to="content.course"),
        ),
        migrations.AlterField(
            model_name="activity",
            name="meta",
            field=models.CharField(blank=True, help_text="Short line under the title, e.g. 6 min", max_length=40),
        ),
        # Where each copied video or note came from, only while the data moves (removed in step 3).
        migrations.AddField(model_name="activity", name="from_video", field=models.IntegerField(null=True, blank=True)),
        migrations.AddField(model_name="activity", name="from_note", field=models.IntegerField(null=True, blank=True)),
        migrations.CreateModel(
            name="ActivityVideo",
            fields=[
                ("activity", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, primary_key=True, related_name="video", serialize=False, to="content.activity")),
                ("duration", models.CharField(default="5:00", help_text="m:ss", max_length=8)),
                ("video_url", models.CharField(blank=True, help_text="Full https:// link, or a /media/ path on this server", max_length=500)),
            ],
        ),
        migrations.CreateModel(
            name="ActivityNote",
            fields=[
                ("activity", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, primary_key=True, related_name="note", serialize=False, to="content.activity")),
                ("kind", models.CharField(choices=[("NOTE", "Note"), ("PDF", "PDF"), ("SLIDES", "Slides")], default="NOTE", max_length=10)),
                ("read_time", models.CharField(default="3 min", max_length=10)),
                ("tint", models.CharField(choices=[("blue", "Blue"), ("orange", "Orange"), ("purple", "Purple")], default="blue", max_length=10)),
                ("sections", models.JSONField(blank=True, default=list, help_text="[{heading, text, highlight, code: [lines]}]")),
                ("takeaway", models.CharField(blank=True, max_length=200)),
                ("ai", models.JSONField(blank=True, default=list, help_text="[simple explanation, example]")),
            ],
        ),
        migrations.AddField(
            model_name="lesson",
            name="activity",
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.RESTRICT, related_name="placements", to="content.activity"),
        ),
        migrations.AddField(
            model_name="videotranslation",
            name="activity",
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.CASCADE, related_name="+", to="content.activity"),
        ),
    ]
