from django.db import migrations


def add(apps, schema_editor):
    Language = apps.get_model("i18n", "Language")
    Language.objects.get_or_create(code="en", defaults={"name": "English", "native_name": "English", "order": 0})
    Language.objects.get_or_create(code="ta", defaults={"name": "Tamil", "native_name": "தமிழ்", "order": 1})


class Migration(migrations.Migration):
    dependencies = [("i18n", "0001_initial")]
    operations = [migrations.RunPython(add, migrations.RunPython.noop)]
