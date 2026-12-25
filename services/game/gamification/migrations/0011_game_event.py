# ruff: noqa: RUF012

import uuid

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0010_merge_activities_and_reward_revocation"),
    ]

    operations = [
        migrations.CreateModel(
            name="GameEvent",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("at", models.DateTimeField(auto_now_add=True)),
                (
                    "type",
                    models.CharField(
                        choices=[
                            ("reward_granted", "Przyznanie punktów"),
                            ("reward_revoked", "Cofnięcie punktów"),
                            ("badge_awarded", "Przyznanie odznaki"),
                            ("badge_revoked", "Cofnięcie odznaki"),
                            ("bonus_purchased", "Zakup bonusu"),
                            ("bonus_redeemed", "Realizacja bonusu"),
                            ("game_config_changed", "Zmiana konfiguracji"),
                        ],
                        max_length=32,
                    ),
                ),
                ("actor_login", models.CharField(max_length=64, null=True)),
                ("group_id", models.CharField(max_length=100)),
                ("details", models.JSONField(default=dict)),
            ],
            options={
                "ordering": ("-at", "-id"),
                "indexes": [
                    models.Index(fields=["-at", "-id"], name="game_event_time_idx"),
                    models.Index(fields=["type", "-at"], name="game_event_type_idx"),
                ],
            },
        ),
    ]
