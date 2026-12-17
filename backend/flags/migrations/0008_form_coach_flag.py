"""Add the `form_coach` flag, switched off: the CMS editors show advice about what a form is missing, what looks like
noise and what it should connect to, before it is saved (docs/form-coach.md)."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    Flag.objects.get_or_create(
        key="form_coach",
        defaults=dict(name="Form coach", description="CMS editors show what a form is missing, what looks like noise and what to connect it to", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="form_coach").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0007_game_leaderboards_flag")]
    operations = [migrations.RunPython(add, remove)]
