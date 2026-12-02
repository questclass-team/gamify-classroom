from uuid import UUID

import httpx
import pytest
from django.urls import reverse

from gamification.models import Bonus, BonusPurchase, PointReward, StudentProgress
from gamification.tests.test_api import auth_header

GROUP_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_GROUP_ID = UUID("22222222-2222-4222-8222-222222222222")
STUDENT_ID = "33333333-3333-4333-8333-333333333333"
CLASSMATE_ID = "55555555-5555-4555-8555-555555555555"
OUTSIDER_ID = "44444444-4444-4444-8444-444444444444"
TEACHER_ID = "66666666-6666-4666-8666-666666666666"

pytestmark = pytest.mark.django_db


def buy_url(bonus, group_id=GROUP_ID):
    return reverse(
        "game:bonus-purchase", kwargs={"group_id": group_id, "bonus_id": bonus.pk}
    )


def my_url(group_id=GROUP_ID):
    return reverse("game:my-purchases", kwargs={"group_id": group_id})


def group_url(group_id=GROUP_ID):
    return reverse("game:group-purchases", kwargs={"group_id": group_id})


def redeem_url(purchase_id, group_id=GROUP_ID):
    return reverse(
        "game:purchase-redeem",
        kwargs={"group_id": group_id, "purchase_id": purchase_id},
    )


@pytest.fixture
def core_groups(monkeypatch):
    """Core: GROUP_ID has STUDENT_ID and CLASSMATE_ID; the teacher owns both groups."""

    def get(url, *, headers, timeout):
        assert headers["Authorization"].startswith("Bearer ")
        if url.endswith(f"/api/core/groups/{GROUP_ID}/roster"):
            return httpx.Response(
                200,
                json=[
                    {"studentId": STUDENT_ID, "nickname": "Lis"},
                    {"studentId": CLASSMATE_ID, "nickname": "Sowa"},
                ],
            )
        if url.endswith(f"/api/core/groups/{OTHER_GROUP_ID}/roster"):
            return httpx.Response(200, json=[])
        if url.endswith(
            (f"/api/core/groups/{GROUP_ID}", f"/api/core/groups/{OTHER_GROUP_ID}"),
        ):
            return httpx.Response(200, json={})
        return httpx.Response(404)

    monkeypatch.setattr("common.core_client.httpx.get", get)


@pytest.fixture
def as_student(token_factory):
    return auth_header(token_factory(role="student", subject=STUDENT_ID))


@pytest.fixture
def as_classmate(token_factory):
    return auth_header(token_factory(role="student", subject=CLASSMATE_ID))


@pytest.fixture
def as_teacher(token_factory):
    return auth_header(token_factory(role="teacher", subject=TEACHER_ID))


def give_balance(student_id, balance, group_id=GROUP_ID):
    return StudentProgress.objects.create(
        group_id=str(group_id), student_id=student_id, balance=balance
    )


def bonus(**fields):
    values = {"group_id": str(GROUP_ID), "name": "Dodatkowa próba", "price": 30}
    return Bonus.objects.create(**(values | fields))


def test_purchase_takes_the_price_and_writes_a_negative_history_entry(
    api_client, as_student, core_groups
):
    progress = give_balance(STUDENT_ID, 100)
    offer = bonus(limit=2)

    response = api_client.post(buy_url(offer), **as_student)

    assert response.status_code == 201
    body = response.json()
    assert body["bonusId"] == offer.pk
    assert body["bonusName"] == "Dodatkowa próba"
    assert body["price"] == 30
    assert body["redeemedAt"] is None
    assert "studentId" not in body
    progress.refresh_from_db()
    assert progress.balance == 70
    entry = PointReward.objects.get(progress=progress)
    assert entry.points == -30
    assert entry.reason == "Zakup: Dodatkowa próba"
    assert entry.awarded_by == STUDENT_ID
    purchase = BonusPurchase.objects.get(pk=body["id"])
    assert purchase.student_id == STUDENT_ID
    assert purchase.reward == entry


def test_a_free_bonus_needs_no_balance_and_logs_zero(
    api_client, as_student, core_groups
):
    offer = bonus(price=0)

    response = api_client.post(buy_url(offer), **as_student)

    assert response.status_code == 201
    progress = StudentProgress.objects.get(student_id=STUDENT_ID)
    assert progress.balance == 0
    assert progress.rewards.get().points == 0


def test_too_low_balance_is_a_conflict_and_changes_nothing(
    api_client, as_student, core_groups
):
    progress = give_balance(STUDENT_ID, 29)
    offer = bonus(price=30)

    response = api_client.post(buy_url(offer), **as_student)

    assert response.status_code == 409
    assert response.json()["code"] == "insufficient_balance"
    progress.refresh_from_db()
    assert progress.balance == 29
    assert not PointReward.objects.exists()
    assert not BonusPurchase.objects.exists()


def test_the_exact_price_empties_the_balance_and_it_never_goes_below_zero(
    api_client, as_student, core_groups
):
    progress = give_balance(STUDENT_ID, 30)
    offer = bonus(price=30)
    cheap = bonus(name="Tani bonus", price=1)

    assert api_client.post(buy_url(offer), **as_student).status_code == 201
    response = api_client.post(buy_url(cheap), **as_student)

    assert response.status_code == 409
    assert response.json()["code"] == "insufficient_balance"
    progress.refresh_from_db()
    assert progress.balance == 0
    assert list(progress.rewards.values_list("points", flat=True)) == [-30]
    assert BonusPurchase.objects.count() == 1


def test_a_redeemed_purchase_still_counts_towards_the_limit(
    api_client, as_student, as_teacher, core_groups
):
    give_balance(STUDENT_ID, 100)
    once = bonus(price=10, limit=1)
    purchase_id = api_client.post(buy_url(once), **as_student).json()["id"]
    assert api_client.post(redeem_url(purchase_id), **as_teacher).status_code == 200

    response = api_client.post(buy_url(once), **as_student)

    assert response.status_code == 409
    assert response.json()["code"] == "limit_reached"
    assert StudentProgress.objects.get(student_id=STUDENT_ID).balance == 90


def test_the_limit_counts_per_student_and_zero_stops_sales(
    api_client, as_student, as_classmate, core_groups
):
    give_balance(STUDENT_ID, 100)
    give_balance(CLASSMATE_ID, 100)
    once = bonus(price=10, limit=1)
    not_for_sale = bonus(name="Wkrótce", price=0, limit=0)

    assert api_client.post(buy_url(once), **as_student).status_code == 201
    second = api_client.post(buy_url(once), **as_student)
    assert second.status_code == 409
    assert second.json()["code"] == "limit_reached"
    assert api_client.post(buy_url(once), **as_classmate).status_code == 201

    closed = api_client.post(buy_url(not_for_sale), **as_student)
    assert closed.status_code == 409
    assert closed.json()["code"] == "limit_reached"
    assert StudentProgress.objects.get(student_id=STUDENT_ID).balance == 90


def test_archived_or_foreign_bonuses_cannot_be_bought(
    api_client, as_student, core_groups
):
    give_balance(STUDENT_ID, 100)
    archived = bonus()
    archived.archived_at = archived.created_at
    archived.save()
    foreign = bonus(group_id=str(OTHER_GROUP_ID))

    assert api_client.post(buy_url(archived), **as_student).status_code == 404
    assert api_client.post(buy_url(foreign), **as_student).status_code == 404
    assert (
        api_client.post(buy_url(foreign, OTHER_GROUP_ID), **as_student).status_code
        == 404
    )
    assert not BonusPurchase.objects.exists()


def test_only_member_students_can_buy_and_list_their_purchases(
    api_client, token_factory, as_teacher, core_groups
):
    offer = bonus(price=0)
    outsider = auth_header(token_factory(role="student", subject=OUTSIDER_ID))

    assert api_client.post(buy_url(offer), **outsider).status_code == 404
    assert api_client.get(my_url(), **outsider).status_code == 404
    assert api_client.post(buy_url(offer), **as_teacher).status_code == 403
    assert api_client.get(my_url(), **as_teacher).status_code == 403


def test_students_see_only_their_own_purchases_newest_first(
    api_client, as_student, as_classmate, core_groups
):
    first = bonus(name="Pierwszy", price=0)
    second = bonus(name="Drugi", price=0)
    api_client.post(buy_url(first), **as_student)
    api_client.post(buy_url(second), **as_student)
    api_client.post(buy_url(first), **as_classmate)

    response = api_client.get(my_url(), **as_student)

    assert response.status_code == 200
    assert [item["bonusName"] for item in response.json()] == ["Drugi", "Pierwszy"]


def test_the_purchase_keeps_the_name_and_price_after_the_bonus_changes(
    api_client, as_student, as_teacher, core_groups
):
    give_balance(STUDENT_ID, 100)
    offer = bonus(price=30)
    api_client.post(buy_url(offer), **as_student)
    offer.name = "Nowa nazwa"
    offer.price = 50
    offer.archived_at = offer.created_at
    offer.save()

    item = api_client.get(group_url(), **as_teacher).json()[0]

    assert item["bonusName"] == "Dodatkowa próba"
    assert item["price"] == 30
    assert item["bonusId"] == offer.pk


def test_teacher_lists_the_group_purchases_with_buyers(
    api_client, as_student, as_classmate, as_teacher, core_groups
):
    offer = bonus(price=0)
    api_client.post(buy_url(offer), **as_student)
    api_client.post(buy_url(offer), **as_classmate)
    foreign = bonus(group_id=str(OTHER_GROUP_ID), price=0)
    BonusPurchase.objects.create(
        bonus=foreign,
        group_id=str(OTHER_GROUP_ID),
        student_id=OUTSIDER_ID,
        bonus_name=foreign.name,
        price=0,
        reward=PointReward.objects.create(
            progress=give_balance(OUTSIDER_ID, 0, OTHER_GROUP_ID),
            points=0,
            awarded_by=OUTSIDER_ID,
        ),
    )

    response = api_client.get(group_url(), **as_teacher)

    assert response.status_code == 200
    assert [item["studentId"] for item in response.json()] == [CLASSMATE_ID, STUDENT_ID]
    assert api_client.get(group_url(), **as_student).status_code == 403


def test_redeeming_sets_the_time_once_and_stays_in_the_group(
    api_client, as_student, as_teacher, core_groups
):
    offer = bonus(price=0)
    purchase_id = api_client.post(buy_url(offer), **as_student).json()["id"]

    assert api_client.post(redeem_url(purchase_id), **as_student).status_code == 403
    assert (
        api_client.post(
            redeem_url(purchase_id, OTHER_GROUP_ID), **as_teacher
        ).status_code
        == 404
    )
    first = api_client.post(redeem_url(purchase_id), **as_teacher)
    assert first.status_code == 200
    assert first.json()["redeemedAt"] is not None
    assert first.json()["studentId"] == STUDENT_ID
    again = api_client.post(redeem_url(purchase_id), **as_teacher)
    assert again.json()["redeemedAt"] == first.json()["redeemedAt"]
    assert BonusPurchase.objects.get(pk=purchase_id).redeemed_by == TEACHER_ID
    assert api_client.post(redeem_url(999), **as_teacher).status_code == 404

    mine = api_client.get(my_url(), **as_student).json()[0]
    assert mine["redeemedAt"] == first.json()["redeemedAt"]


def test_teachers_still_cannot_award_negative_points(
    api_client, as_teacher, core_groups, monkeypatch
):
    url = reverse(
        "game:student-rewards",
        kwargs={"group_id": GROUP_ID, "student_id": STUDENT_ID},
    )
    monkeypatch.setattr(
        "common.core_client.CoreClient.ensure_student_in_group",
        lambda self, **kwargs: None,
    )

    for points in (-5, 0):
        response = api_client.post(url, {"points": points}, format="json", **as_teacher)
        assert response.status_code == 400
    assert not PointReward.objects.exists()
