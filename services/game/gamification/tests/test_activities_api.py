import httpx
import pytest
from django.urls import reverse

from gamification.models import (
    MAX_ACTIVITIES,
    POINTS_MAX,
    GameEvent,
    GroupActivity,
    GroupGameConfiguration,
    PointReward,
    StudentProgress,
)
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
    FOREIGN_GROUP_ID,
    FOREIGN_TEACHER_ID,
    GROUP_ID,
    ME_ID,
    OUTSIDER_ID,
    TEACHER_ID,
    FakeCore,
)

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def core(monkeypatch):
    roster = FakeCore()

    def get(url, *, headers, timeout):
        if url.endswith(f"/api/core/groups/{GROUP_ID}"):
            response = roster.get(f"{url}/roster", headers=headers, timeout=timeout)
            if response.is_success:
                return httpx.Response(
                    200,
                    json={
                        "students": [
                            {"id": member["studentId"]} for member in roster.roster
                        ]
                    },
                )
            return response
        return roster.get(url, headers=headers, timeout=timeout)

    monkeypatch.setattr("common.core_client.httpx.get", get)


@pytest.fixture
def teacher(token_factory):
    return auth_header(token_factory(role="teacher", subject=TEACHER_ID))


def activity_url(route="list", **kwargs):
    return reverse(
        f"game:group-activity-{route}", kwargs={"group_id": GROUP_ID, **kwargs}
    )


@pytest.fixture
def activity(api_client, teacher):
    response = api_client.post(
        activity_url(),
        {"name": "  Łamigłówka  ", "points": 10},
        format="json",
        **teacher,
    )
    assert response.status_code == 201
    return response.json()


def test_activity_templates_can_be_created_listed_replaced_and_deleted(
    api_client, teacher, activity
):
    assert activity["name"] == "Łamigłówka"
    response = api_client.post(
        activity_url(), {"name": "Analiza", "points": 5}, format="json", **teacher
    )
    assert response.status_code == 201
    first = response.json()
    assert api_client.get(activity_url(), **teacher).json() == [first, activity]

    url = activity_url("detail", activity_id=activity["id"])
    edited = api_client.put(
        url, {"name": "łamigłówka", "points": 15}, format="json", **teacher
    )
    assert edited.status_code == 200
    assert edited.json() == {"id": activity["id"], "name": "łamigłówka", "points": 15}
    duplicate = api_client.put(
        url, {"name": "ANALIZA", "points": 10}, format="json", **teacher
    )
    assert duplicate.status_code == 400
    assert "name" in duplicate.json()

    assert api_client.delete(url, **teacher).status_code == 204
    assert api_client.delete(url, **teacher).status_code == 404
    assert api_client.get(activity_url(), **teacher).json() == [first]


@pytest.mark.parametrize(
    ("name", "points", "invalid_field"),
    [
        ("  ", 10, "name"),
        ("x" * 61, 10, "name"),
        (123, 10, "name"),
        ("Test", 0, "points"),
        ("Test", True, "points"),
        ("Test", "10", "points"),
        ("Test", 1.5, "points"),
        ("Test", POINTS_MAX + 1, "points"),
    ],
)
def test_activity_rejects_invalid_input(
    api_client, teacher, name, points, invalid_field
):
    response = api_client.post(
        activity_url(), {"name": name, "points": points}, format="json", **teacher
    )
    assert response.status_code == 400
    assert invalid_field in response.json()
    assert not GroupActivity.objects.exists()


def test_activity_names_are_case_insensitive_and_groups_have_a_limit(
    api_client, teacher, activity
):
    duplicate = api_client.post(
        activity_url(), {"name": " ŁAMIGŁÓWKA ", "points": 10}, format="json", **teacher
    )
    assert duplicate.status_code == 400
    assert "name" in duplicate.json()

    configuration = GroupGameConfiguration.objects.get(group_id=str(GROUP_ID))
    GroupActivity.objects.bulk_create(
        GroupActivity(configuration=configuration, name=f"A{i}", points=1)
        for i in range(MAX_ACTIVITIES - 1)
    )
    extra = api_client.post(
        activity_url(),
        {"name": "Jeszcze jedna", "points": 10},
        format="json",
        **teacher,
    )
    assert extra.status_code == 400
    assert GroupActivity.objects.count() == MAX_ACTIVITIES

    edited = api_client.put(
        activity_url("detail", activity_id=activity["id"]),
        {"name": "Inna łamigłówka", "points": 15},
        format="json",
        **teacher,
    )
    assert edited.status_code == 200


@pytest.mark.parametrize(
    ("role", "subject", "expected"),
    [
        (None, None, 401),
        ("student", ME_ID, 403),
        ("admin", ME_ID, 403),
        ("teacher", FOREIGN_TEACHER_ID, 404),
    ],
)
def test_only_the_owning_teacher_can_manage_and_award_activities(
    api_client, token_factory, activity, role, subject, expected
):
    headers = auth_header(token_factory(role=role, subject=subject)) if role else {}
    activity_id = activity["id"]
    operations = [
        ("GET", activity_url(), None),
        ("POST", activity_url(), {"name": "Nowa", "points": 10}),
        (
            "PUT",
            activity_url("detail", activity_id=activity_id),
            {"name": "Nowa", "points": 10},
        ),
        ("DELETE", activity_url("detail", activity_id=activity_id), None),
        (
            "POST",
            activity_url("award", activity_id=activity_id),
            {"studentIds": [ME_ID]},
        ),
    ]
    for method, url, data in operations:
        response = getattr(api_client, method.lower())(
            url, data, format="json", **headers
        )
        assert response.status_code == expected

    assert GroupActivity.objects.get().name == activity["name"]
    assert not PointReward.objects.exists()


def test_activity_routes_do_not_accept_templates_from_another_group(
    api_client, teacher
):
    other = GroupGameConfiguration.objects.create(group_id=str(FOREIGN_GROUP_ID))
    foreign_activity = other.activities.create(name="Łamigłówka", points=10)
    assert api_client.get(activity_url(), **teacher).json() == []
    detail = activity_url("detail", activity_id=foreign_activity.pk)
    edit = api_client.put(
        detail, {"name": "Obca", "points": 10}, format="json", **teacher
    )
    assert edit.status_code == 404
    assert api_client.delete(detail, **teacher).status_code == 404
    award = api_client.post(
        activity_url("award", activity_id=foreign_activity.pk),
        {"studentIds": [ME_ID]},
        format="json",
        **teacher,
    )
    assert award.status_code == 404
    assert not PointReward.objects.exists()


def test_batch_uses_saved_defaults_and_keeps_history_after_deleting_template(
    api_client, teacher, activity
):
    student_ids = [ANNA_ID, ME_ID]
    activity_id = activity["id"]
    awarded = api_client.post(
        activity_url("award", activity_id=activity_id),
        {"studentIds": student_ids, "points": 1, "reason": "Ignored"},
        format="json",
        **teacher,
    )
    assert awarded.status_code == 201
    assert [reward["studentId"] for reward in awarded.json()] == student_ids
    assert (
        api_client.delete(
            activity_url("detail", activity_id=activity_id), **teacher
        ).status_code
        == 204
    )

    for reward in awarded.json():
        assert reward["awardedBy"] == TEACHER_ID
        assert reward["points"] == 10
        assert reward["reason"] == "Łamigłówka"
        kwargs = {"group_id": GROUP_ID, "student_id": reward["studentId"]}
        history = api_client.get(
            reverse("game:student-rewards", kwargs=kwargs), **teacher
        )
        progress = api_client.get(
            reverse("game:student-progress", kwargs=kwargs), **teacher
        )
        assert history.json() == [reward]
        assert progress.json()["balance"] == 10


def test_revoking_one_batch_reward_does_not_affect_other_students(
    api_client, teacher, activity
):
    awarded = api_client.post(
        activity_url("award", activity_id=activity["id"]),
        {"studentIds": [ME_ID, ANNA_ID]},
        format="json",
        **teacher,
    )
    assert awarded.status_code == 201
    mine, other = awarded.json()
    url = reverse(
        "game:revoke-reward",
        kwargs={"group_id": GROUP_ID, "student_id": ME_ID, "reward_id": mine["id"]},
    )
    response = api_client.post(url, {"reason": "Pomyłka"}, format="json", **teacher)
    assert response.status_code == 200
    assert response.json()["revokedAt"]
    for student_id, balance, reward in [
        (ME_ID, 0, response.json()),
        (ANNA_ID, 10, other),
    ]:
        kwargs = {"group_id": GROUP_ID, "student_id": student_id}
        progress = reverse("game:student-progress", kwargs=kwargs)
        history = reverse("game:student-rewards", kwargs=kwargs)
        assert api_client.get(progress, **teacher).json()["balance"] == balance
        assert api_client.get(history, **teacher).json() == [reward]


@pytest.mark.parametrize(
    ("student_ids", "expected"),
    [([], 400), ([ME_ID, ME_ID], 400), (["invalid"], 400), ([ME_ID, OUTSIDER_ID], 404)],
)
def test_invalid_batch_awards_nothing(
    api_client, teacher, activity, student_ids, expected
):
    response = api_client.post(
        activity_url("award", activity_id=activity["id"]),
        {"studentIds": student_ids},
        format="json",
        **teacher,
    )
    assert response.status_code == expected
    assert not StudentProgress.objects.exists()
    assert not PointReward.objects.exists()


def test_batch_rolls_back_earlier_awards_if_a_balance_would_overflow(
    api_client, teacher, activity
):
    StudentProgress.objects.create(
        group_id=str(GROUP_ID), student_id=ANNA_ID, balance=POINTS_MAX - 5
    )
    response = api_client.post(
        activity_url("award", activity_id=activity["id"]),
        {"studentIds": [ME_ID, ANNA_ID]},
        format="json",
        **teacher,
    )
    assert response.status_code == 400
    assert "points" in response.json()
    balance = StudentProgress.objects.get()
    assert balance.student_id == ANNA_ID
    assert balance.balance == POINTS_MAX - 5
    assert not PointReward.objects.exists()
    assert not GameEvent.objects.filter(type=GameEvent.Kind.REWARD_GRANTED).exists()
