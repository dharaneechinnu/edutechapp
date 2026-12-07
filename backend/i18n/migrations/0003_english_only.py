"""The app is English only for now: remove Tamil and every Tamil translation row.

Deleting the language cascades to the course, section, lesson, reel and video translation rows.
Learners who had picked Tamil go back to English. The translation tables stay, so a language
can be added again from the CMS without code changes.
"""

from django.db import migrations


def english_only(apps, schema_editor):
    Language = apps.get_model("i18n", "Language")
    User = apps.get_model("accounts", "User")
    Language.objects.exclude(code="en").delete()
    User.objects.exclude(language="en").update(language="en")


class Migration(migrations.Migration):
    dependencies = [
        ("i18n", "0002_default_languages"),
        ("content", "0003_reel_video_translations"),
        ("accounts", "0003_roles_from_flags"),
    ]
    operations = [migrations.RunPython(english_only, migrations.RunPython.noop)]
