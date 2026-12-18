"""Add the `learning_agenda` flag, switched on: Home's "Coming up", the Continue card and next stops on Courses,
Saved and Notes beside Courses, and the daily-goal chip on Reels (docs/learning-agenda.md). Staff can switch it off."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    Flag.objects.get_or_create(
        key="learning_agenda",
        defaults=dict(
            name="Learning agenda",
            description="Home 'Coming up', Continue card and next stops on Courses, Saved and Notes tabs, daily-goal chip on Reels",
            enabled=True,
            audience="everyone",
            rollout=100,
            platforms=[],
        ),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="learning_agenda").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0008_form_coach_flag")]
    operations = [migrations.RunPython(add, remove)]
