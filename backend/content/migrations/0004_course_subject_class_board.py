# Adds where a course fits in a student's studies. All three are optional text: existing courses get
# empty values, keep working and the migration can be reversed.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('content', '0003_reel_video_translations'),
    ]

    operations = [
        migrations.AddField(
            model_name='course',
            name='subject',
            field=models.CharField(blank=True, db_index=True, help_text='e.g. Maths, Physics, Accountancy', max_length=60),
        ),
        migrations.AddField(
            model_name='course',
            name='class_year',
            field=models.CharField(blank=True, db_index=True, help_text='e.g. Class 10, B.Com year 2', max_length=40),
        ),
        migrations.AddField(
            model_name='course',
            name='board',
            field=models.CharField(blank=True, db_index=True, help_text='Board or university, e.g. CBSE, State Board, Anna University', max_length=60),
        ),
    ]
