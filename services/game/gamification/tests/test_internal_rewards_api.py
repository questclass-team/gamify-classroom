import pytest
from django.urls import reverse

from gamification.models import (
    POINTS_MAX,
    GroupGameConfiguration,
    PointReward,
    StudentProgress,
)
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
    GROUP_ID,
    ME_ID,
    TEACHER_ID,
    state_url,
)
from gamification.tests.test_students_export_api import (
    export_core,  # noqa: F401
    read_csv,
)

pytestmark = pytest.mark.django_db

SERVICE_TOKEN = "test-service-token"
SERVICE_HEADER = {"HTTP_X_SERVICE_TOKEN": SERVICE_TOKEN}
QUIZ_AWARD = {
    "points": 15,
    "reason": "Test: Sortowanie",
    "sourceKey": f"quiz:123:{ME_ID}:1",
    "awardedBy": "core",
}


def reward_url(student_id=ME_ID):
    return reverse(
        "game:internal-student-rewards",
        kwargs={"group_id": GROUP_ID, "student_id": student_id},
    )


@pytest.fixture
def service_token(settings):
    settings.GAME_SERVICE_TOKEN = SERVICE_TOKEN


@pytest.mark.usefixtures("service_token", "export_core")
def test_retry_does_not_restore_revoked_course_points(api_client, token_factory):
    first = api_client.post(reward_url(), QUIZ_AWARD, format="json", **SERVICE_HEADER)
    assert first.status_code == 201
    url = reverse(
        "game:revoke-reward",
        kwargs={
            "group_id": GROUP_ID,
            "student_id": ME_ID,
            "reward_id": first.json()["id"],
        },
    )
    headers = auth_header(token_factory(role="teacher", subject=TEACHER_ID))
    revoked = api_client.post(url, {"reason": "Błąd oceny"}, format="json", **headers)
    assert revoked.status_code == 200
    retry = api_client.post(reward_url(), QUIZ_AWARD, format="json", **SERVICE_HEADER)
    assert retry.status_code == 200
    assert retry.json() == revoked.json()
    assert StudentProgress.objects.get().balance == 0
    assert PointReward.objects.count() == 1


@pytest.mark.usefixtures("service_token", "export_core")
def test_internal_award_reaches_student_history_and_export_without_game_config(
    api_client, token_factory
):
    response = api_client.post(
        reward_url(), QUIZ_AWARD, format="json", HTTP_HOST="game:8000", **SERVICE_HEADER
    )

    assert response.status_code == 201
    reward = response.json()
    assert reward == {
        "id": PointReward.objects.get().pk,
        "points": 15,
        "reason": "Test: Sortowanie",
        "studentId": ME_ID,
        "awardedBy": "core",
        "createdAt": reward["createdAt"],
        "revokedAt": None,
        "revokeReason": None,
    }
    assert reward["createdAt"]
    assert not GroupGameConfiguration.objects.exists()

    headers = auth_header(token_factory(role="student", subject=ME_ID))
    state = api_client.get(state_url(), **headers)
    assert state.status_code == 200
    assert state.json()["balance"] == 15
    assert state.json()["rewards"] == [reward]

    headers = auth_header(token_factory(role="teacher", subject=TEACHER_ID))
    export_url = reverse("game:group-history-export", kwargs={"group_id": GROUP_ID})
    export = api_client.get(export_url, **headers)
    assert export.status_code == 200
    _, row = read_csv(export)
    assert row[1:] == [
        "anna",
        "Anna Kowalska",
        "Punkty",
        "15",
        "Test: Sortowanie",
        "",
        "",
    ]


@pytest.mark.usefixtures("service_token")
@pytest.mark.parametrize("header", [{}, {"HTTP_X_SERVICE_TOKEN": "wrong"}])
def test_internal_award_rejects_missing_or_invalid_service_token(
    api_client, token_factory, header
):
    teacher_jwt = auth_header(token_factory(role="teacher", subject=TEACHER_ID))
    response = api_client.post(
        reward_url(), QUIZ_AWARD, format="json", **teacher_jwt, **header
    )

    assert response.status_code == 401
    assert not PointReward.objects.exists()
    assert not StudentProgress.objects.exists()


def test_internal_award_is_disabled_without_configured_secret(api_client, settings):
    settings.GAME_SERVICE_TOKEN = ""
    response = api_client.post(
        reward_url(), QUIZ_AWARD, format="json", HTTP_X_SERVICE_TOKEN=""
    )

    assert response.status_code == 401
    assert not PointReward.objects.exists()


@pytest.mark.usefixtures("service_token")
def test_retry_at_balance_limit_returns_the_same_reward(api_client):
    payload = {
        "points": POINTS_MAX,
        "reason": "Zadanie: Sortowanie",
        "sourceKey": f"assignment:123:{ME_ID}:1",
        "awardedBy": TEACHER_ID,
    }
    first = api_client.post(reward_url(), payload, format="json", **SERVICE_HEADER)
    retry = api_client.post(reward_url(), payload, format="json", **SERVICE_HEADER)
    overflow = api_client.post(
        reward_url(), QUIZ_AWARD, format="json", **SERVICE_HEADER
    )

    assert first.status_code == 201
    assert first.json()["awardedBy"] == TEACHER_ID
    assert retry.status_code == 200
    assert retry.json() == first.json()
    assert overflow.status_code == 400
    assert "points" in overflow.json()
    assert PointReward.objects.get().source_key == payload["sourceKey"]
    assert StudentProgress.objects.get().balance == POINTS_MAX


@pytest.mark.usefixtures("service_token")
def test_reusing_source_key_with_changed_payload_or_target_gives_conflict(api_client):
    first = api_client.post(reward_url(), QUIZ_AWARD, format="json", **SERVICE_HEADER)
    changed = api_client.post(
        reward_url(), {**QUIZ_AWARD, "points": 20}, format="json", **SERVICE_HEADER
    )
    wrong_student = api_client.post(
        reward_url(ANNA_ID), QUIZ_AWARD, format="json", **SERVICE_HEADER
    )

    assert first.status_code == 201
    assert changed.status_code == 409
    assert wrong_student.status_code == 409
    assert PointReward.objects.count() == 1
    assert StudentProgress.objects.get().balance == 15


@pytest.mark.usefixtures("service_token")
@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("points", 0),
        ("points", True),
        ("points", 1.5),
        ("reason", "x" * 201),
        ("sourceKey", ""),
        ("sourceKey", 123),
        ("sourceKey", "x" * 201),
        ("awardedBy", "unknown"),
    ],
)
def test_internal_award_rejects_invalid_payload(api_client, field, value):
    response = api_client.post(
        reward_url(), {**QUIZ_AWARD, field: value}, format="json", **SERVICE_HEADER
    )

    assert response.status_code == 400
    assert field in response.json()
    assert not StudentProgress.objects.exists()
