"""SCRUM-61: the teacher awards points, the student buys a bonus, the teacher marks
it redeemed; balance and history agree on both sides at every step."""

import pytest


def student_state(student, group):
    response = student.get(f"/api/game/groups/{group['id']}/me")
    assert response.status_code == 200, response.text
    return response.json()


def teacher_view(teacher, group):
    base = f"/api/game/groups/{group['id']}/students/{group['student_id']}"
    progress = teacher.get(f"{base}/progress")
    history = teacher.get(f"{base}/rewards")
    assert progress.status_code == 200, progress.text
    assert history.status_code == 200, history.text
    return progress.json()["balance"], history.json()


def award(teacher, group, points, reason):
    url = f"/api/game/groups/{group['id']}/students/{group['student_id']}/rewards"
    response = teacher.post(url, json={"points": points, "reason": reason})
    assert response.status_code == 201, response.text
    return response.json()


def test_awarded_points_reach_the_student_and_the_bonus_offer(teacher, student, group):
    url = f"/api/game/groups/{group['id']}/bonuses"
    bonus = teacher.post(url, json={"name": "Extra try", "price": 5, "limit": 1})
    assert bonus.status_code == 201, bonus.text

    assert student_state(student, group)["balance"] == 0
    first = award(teacher, group, 12, "Activity in class")
    second = award(teacher, group, 3, "Homework")

    balance, history = teacher_view(teacher, group)
    state = student_state(student, group)
    assert balance == state["balance"] == 15
    assert {r["id"] for r in history} == {r["id"] for r in state["rewards"]}
    assert {(r["points"], r["reason"]) for r in history} == {
        (first["points"], first["reason"]),
        (second["points"], second["reason"]),
    }

    offer = student.get(url)
    assert offer.status_code == 200, offer.text
    assert [b["id"] for b in offer.json()] == [bonus.json()["id"]]


@pytest.mark.skip(reason="SCRUM-57: the purchase API is not on main yet")
def test_purchase_and_redemption_keep_balance_and_history_consistent(
    teacher, student, group
):
    """Award 12, buy a bonus for 5, teacher marks it redeemed: balance 7 on both
    sides, the purchase in the history, a second purchase over the limit refused."""
