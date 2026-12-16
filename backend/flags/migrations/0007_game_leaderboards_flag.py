"""Add the `game_leaderboards` flag, switched off: best scores show in the Games tab, but ranked lists of students wait
until an admin turns this on (docs/custom-bundles.md, "Scores and leaderboards")."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="game_leaderboards",
        defaults=dict(name="Game leaderboards", description="Ranked best scores for custom bundle games in the app's Games tab", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="game_leaderboards").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0006_ai_suggestions_flag")]
    operations = [migrations.RunPython(add, remove)]
