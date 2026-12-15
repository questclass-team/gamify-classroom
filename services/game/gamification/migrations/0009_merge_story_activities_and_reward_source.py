# ruff: noqa: RUF012

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0008_group_story_and_activities"),
        ("gamification", "0008_pointreward_source_key"),
    ]

    operations = []
