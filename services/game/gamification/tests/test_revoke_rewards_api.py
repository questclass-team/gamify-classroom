from datetime import datetime
from uuid import UUID

import pytest
from django.urls import reverse

from gamification.models import Bonus, PointReward, StudentProgress
from gamification.services import purchase_bonus
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
    FOREIGN_GROUP_ID,
    FOREIGN_TEACHER_ID,
    GROUP_ID,
    ME_ID,
    OUTSIDER_ID,
    TEACHER_ID,
    give_points,
    ranking_url,
    ranks,  # noqa: F401
    state_url,
)
from gamification.tests.test_students_export_api import (
    export_core,  # noqa: F401
    read_csv,
)

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("export_core")]


def revoke_url(reward_id, student_id=ME_ID, group_id=GROUP_ID):
    return reverse(
        "game:revoke-reward",
        kwargs={"group_id": group_id, "student_id": student_id, "reward_id": reward_id},
    )


@pytest.fixture
def teacher_headers(token_factory):
    return auth_header(token_factory(role="teacher", subject=TEACHER_ID))


@pytest.fixture
def award():
    give_points(ME_ID, 100)
    return PointReward.objects.get()


@pytest.mark.usefixtures("ranks")
def test_revocation_updates_rank_and_keeps_history_in_place(
    api_client, teacher_headers, token_factory, award
):
    url = reverse(
        "game:student-rewards", kwargs={"group_id": GROUP_ID, "student_id": ME_ID}
    )
    original = api_client.get(url, **teacher_headers).json()[0]
    assert original["revokedAt"] is original["revokeReason"] is None
    give_points(ME_ID, 20)
    give_points(ANNA_ID, 50)
    student = auth_header(token_factory(role="student", subject=ME_ID))
    assert api_client.get(state_url(), **student).json()["rank"]["name"] == "Giermek"

    response = api_client.post(
        revoke_url(award.pk),
        {"reason": "  Pomyłka  "},
        format="json",
        **teacher_headers,
    )
    assert response.status_code == 200
    updated = response.json()
    assert datetime.fromisoformat(updated["revokedAt"]).tzinfo is not None
    assert updated == original | {
        "revokeReason": "Pomyłka",
        "revokedAt": updated["revokedAt"],
    }
    history = api_client.get(url, **teacher_headers).json()
    assert len(history) == 2 and history[1] == updated
    state = api_client.get(state_url(), **student).json()
    assert state["rewards"] == history
    assert state["balance"] == 20
    assert state["rank"]["name"] == "Nowicjusz"
    ranking = api_client.get(ranking_url(), **teacher_headers).json()["entries"]
    assert [row["balance"] for row in ranking[:2]] == [50, 20]
    csv_url = reverse("game:group-history-export", kwargs={"group_id": GROUP_ID})
    header, first, *_ = read_csv(api_client.get(csv_url, **teacher_headers))
    assert first[header.index("Cofnięto")]
    assert first[header.index("Powód")] == original["reason"]


def test_double_revocation_preserves_first_reason_and_balance(
    api_client, teacher_headers, award
):
    url = revoke_url(award.pk)
    first = api_client.post(
        url, {"reason": "x" * 200}, format="json", **teacher_headers
    )
    assert first.status_code == 200
    again = api_client.post(url, {"reason": "y"}, format="json", **teacher_headers)
    assert again.status_code == 409
    assert again.json()["code"] == "already_revoked"
    award.refresh_from_db()
    assert award.revoke_reason == "x" * 200
    assert award.progress.balance == 0


@pytest.mark.parametrize("price", [0, 30])
def test_cannot_revoke_purchase_or_overdraw_balance(
    api_client, teacher_headers, award, price
):
    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Próba", price=price)
    purchase = purchase_bonus(
        group_id=GROUP_ID, student_id=UUID(ME_ID), bonus_id=bonus.pk
    )
    cases = [(purchase.reward_id, "purchase")]
    if price:
        cases.append((award.pk, "insufficient_balance"))
    for pk, code in cases:
        response = api_client.post(
            revoke_url(pk), {"reason": "Błąd"}, format="json", **teacher_headers
        )
        assert response.status_code == 409
        assert response.json()["code"] == code
        assert response.json()["detail"]
    assert StudentProgress.objects.get().balance == 100 - price
    assert not PointReward.objects.filter(revoked_at__isnull=False).exists()


@pytest.mark.parametrize(
    "payload", [{}, *({"reason": v} for v in (None, 42, "", "  ", "x" * 201))]
)
def test_reason_is_required(api_client, teacher_headers, award, payload):
    response = api_client.post(
        revoke_url(award.pk), payload, format="json", **teacher_headers
    )
    assert response.status_code == 400
    assert "reason" in response.json()
    assert StudentProgress.objects.get().balance == 100
    assert PointReward.objects.get().revoked_at is None


def test_only_owner_can_revoke_matching_reward(
    api_client, token_factory, teacher_headers, award
):
    student = auth_header(token_factory(role="student", subject=ME_ID))
    foreign = auth_header(token_factory(role="teacher", subject=FOREIGN_TEACHER_ID))
    give_points(ANNA_ID, 120)
    give_points(ME_ID, 120, group_id=FOREIGN_GROUP_ID)
    url = revoke_url(award.pk)
    for target, headers, expected in (
        (url, {}, 401),
        (url, student, 403),
        (url, foreign, 404),
        (revoke_url(award.pk, OUTSIDER_ID), teacher_headers, 404),
        (revoke_url(award.pk, ANNA_ID), teacher_headers, 404),
        (
            revoke_url(
                PointReward.objects.get(progress__group_id=str(FOREIGN_GROUP_ID)).pk
            ),
            teacher_headers,
            404,
        ),
        (revoke_url(999999), teacher_headers, 404),
    ):
        response = api_client.post(target, {"reason": "Błąd"}, format="json", **headers)
        assert response.status_code == expected
    assert not PointReward.objects.filter(revoked_at__isnull=False).exists()
