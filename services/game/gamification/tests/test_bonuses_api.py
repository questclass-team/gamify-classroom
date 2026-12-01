from uuid import UUID

import httpx
import pytest
from django.urls import reverse

from gamification.models import BONUS_LIMIT_MAX, Bonus
from gamification.tests.test_api import auth_header

GROUP_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_GROUP_ID = UUID("22222222-2222-4222-8222-222222222222")
STUDENT_ID = "33333333-3333-4333-8333-333333333333"
OUTSIDER_ID = "44444444-4444-4444-8444-444444444444"

pytestmark = pytest.mark.django_db


def list_url(group_id=GROUP_ID):
    return reverse("game:group-bonus-list", kwargs={"group_id": group_id})


def detail_url(bonus, group_id=GROUP_ID):
    return reverse(
        "game:group-bonus-detail",
        kwargs={"group_id": group_id, "bonus_id": bonus.pk},
    )


@pytest.fixture
def as_teacher(token_factory):
    return auth_header(token_factory(role="teacher"))


@pytest.fixture
def core_groups(monkeypatch):
    def get(url, *, headers, timeout):
        assert headers["Authorization"].startswith("Bearer ")
        if url.endswith(f"/api/core/groups/{GROUP_ID}/roster"):
            return httpx.Response(
                200, json=[{"studentId": STUDENT_ID, "nickname": "Lis"}]
            )
        if url.endswith(
            (f"/api/core/groups/{GROUP_ID}", f"/api/core/groups/{OTHER_GROUP_ID}"),
        ):
            return httpx.Response(200, json={})
        return httpx.Response(404)

    monkeypatch.setattr("common.core_client.httpx.get", get)


def test_teacher_can_create_and_patch_price_or_clear_limit(
    api_client, as_teacher, core_groups
):
    result = api_client.post(
        list_url(),
        {"name": "Dodatkowa próba", "price": 0, "limit": 0},
        format="json",
        **as_teacher,
    )
    assert result.status_code == 201
    bonus = Bonus.objects.get(pk=result.json()["id"])
    assert bonus.group_id == str(GROUP_ID)
    assert bonus.price == result.json()["price"] == 0
    assert bonus.limit == result.json()["limit"] == 0

    url = detail_url(bonus)
    result = api_client.patch(url, {"price": 10}, format="json", **as_teacher)
    assert result.status_code == 200
    assert result.json()["limit"] == 0

    result = api_client.patch(url, {"limit": None}, format="json", **as_teacher)
    assert result.status_code == 200
    bonus.refresh_from_db()
    assert bonus.limit is None
    assert bonus.price == 10


def test_invalid_values_do_not_create_bonuses(api_client, as_teacher, core_groups):
    payload = {"name": "Dodatkowa próba", "price": 5, "limit": 1}
    for invalid in (
        {"price": -1},
        {"price": "1"},
        {"limit": -1},
        {"limit": BONUS_LIMIT_MAX + 1},
    ):
        response = api_client.post(
            list_url(), payload | invalid, format="json", **as_teacher
        )
        assert response.status_code == 400
    assert not Bonus.objects.exists()


def test_only_group_members_can_read_and_only_teachers_can_write(
    api_client, token_factory, core_groups
):
    own = Bonus.objects.create(group_id=str(GROUP_ID), name="Dodatkowa próba", price=5)
    Bonus.objects.create(group_id=str(OTHER_GROUP_ID), name="Inny bonus", price=5)
    student = auth_header(token_factory(role="student", subject=STUDENT_ID))
    outsider = auth_header(token_factory(role="student", subject=OUTSIDER_ID))
    admin = auth_header(token_factory(role="admin"))
    url = list_url()

    response = api_client.get(url, **student)
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [own.pk]
    assert api_client.get(url, **outsider).status_code == 404
    assert api_client.get(url, **admin).status_code == 403
    assert api_client.post(url, {}, format="json", **student).status_code == 403
    assert (
        api_client.patch(detail_url(own), {}, format="json", **student).status_code
        == 403
    )
    assert api_client.delete(detail_url(own), **student).status_code == 403


def test_delete_archives_only_the_selected_bonus_and_keeps_its_record(
    api_client, as_teacher, core_groups
):
    first = Bonus.objects.create(group_id=str(GROUP_ID), name="Pierwszy", price=5)
    second = Bonus.objects.create(group_id=str(GROUP_ID), name="Drugi", price=5)
    wrong_url = detail_url(second, OTHER_GROUP_ID)

    result = api_client.patch(wrong_url, {"price": 10}, format="json", **as_teacher)
    assert result.status_code == 404
    assert api_client.delete(wrong_url, **as_teacher).status_code == 404
    second.refresh_from_db()
    assert second.price == 5
    assert second.archived_at is None

    url = detail_url(second)
    assert api_client.delete(url, **as_teacher).status_code == 204
    second.refresh_from_db()
    assert second.archived_at is not None
    repeated = api_client.delete(url, **as_teacher)
    assert repeated.status_code == 204
    assert not repeated.content
    result = api_client.get(list_url(), **as_teacher)
    assert [item["id"] for item in result.json()] == [first.pk]
    assert (
        api_client.patch(url, {"price": 10}, format="json", **as_teacher).status_code
        == 404
    )
