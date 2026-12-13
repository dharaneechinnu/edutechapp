"""A section can now sit in several courses.

Until now a section belonged to exactly one course. This adds the link table (course, section, position), copies every
existing section into it so nothing changes for existing courses, then removes the one-course link.
It cannot be undone: once a section is shared, there is no single course to put it back in.
"""

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


def place_existing_sections(apps, schema_editor):
    Module = apps.get_model("content", "Module")
    CourseSection = apps.get_model("content", "CourseSection")
    CourseSection.objects.bulk_create(
        [CourseSection(course_id=m.course_id, module_id=m.id, order=m.order) for m in Module.objects.all()], batch_size=500
    )


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("content", "0005_reference_and_audit"),
    ]

    operations = [
        migrations.CreateModel(
            name="CourseSection",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("order", models.PositiveIntegerField(default=0)),
                ("course", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="course_sections", to="content.course")),
                ("module", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="module_courses", to="content.module")),
            ],
            options={"ordering": ["order", "id"]},
        ),
        migrations.AddConstraint(model_name="coursesection", constraint=models.UniqueConstraint(fields=("course", "module"), name="one_place_per_section_in_course")),
        migrations.RunPython(place_existing_sections, migrations.RunPython.noop),
        migrations.RemoveField(model_name="module", name="course"),
        migrations.RemoveField(model_name="module", name="order"),
        migrations.AlterModelOptions(name="module", options={"ordering": ["id"]}),
        migrations.AddField(model_name="module", name="created", field=models.DateTimeField(auto_now_add=True, default=django.utils.timezone.now), preserve_default=False),
        migrations.AddField(model_name="module", name="updated", field=models.DateTimeField(auto_now=True, default=django.utils.timezone.now), preserve_default=False),
        migrations.AddField(model_name="module", name="created_by", field=models.ForeignKey(blank=True, editable=False, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
        migrations.AddField(model_name="module", name="updated_by", field=models.ForeignKey(blank=True, editable=False, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
        migrations.AddField(model_name="course", name="modules", field=models.ManyToManyField(blank=True, related_name="courses", through="content.CourseSection", to="content.module")),
    ]
