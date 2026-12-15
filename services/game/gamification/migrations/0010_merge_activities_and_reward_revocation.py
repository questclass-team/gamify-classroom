# ruff: noqa: RUF012

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0009_merge_story_activities_and_reward_source"),
        ("gamification", "0009_point_reward_revocation"),
    ]

    operations = []
