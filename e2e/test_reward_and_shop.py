"""SCRUM-61: the teacher awards points, the student buys a bonus, the teacher marks
it redeemed; balance and history agree on both sides at every step."""

from helpers import award, buy_url, create_bonus, student_state, teacher_view


def test_awarded_points_reach_the_student_and_the_bonus_offer(teacher, student, group):
    bonus = create_bonus(teacher, group, name="Extra try", price=5, limit=1)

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

    offer = student.get(f"/api/game/groups/{group['id']}/bonuses")
    assert offer.status_code == 200, offer.text
    assert [b["id"] for b in offer.json()] == [bonus["id"]]


def test_purchase_and_redemption_keep_balance_and_history_consistent(
    teacher, student, group
):
    """Award 12, buy a bonus for 5, the teacher marks it redeemed: balance 7 on
    both sides, the purchase in the history, buying over the limit or the
    balance refused."""
    bonus = create_bonus(teacher, group, name="Extra try", price=5, limit=1)
    too_expensive = create_bonus(teacher, group, name="Skip a test", price=50)
    award(teacher, group, 12, "Activity in class")

    bought = student.post(buy_url(group, bonus))
    assert bought.status_code == 201, bought.text
    purchase = bought.json()
    assert (purchase["bonusId"], purchase["price"]) == (bonus["id"], 5)
    assert purchase["redeemedAt"] is None

    balance, history = teacher_view(teacher, group)
    state = student_state(student, group)
    assert balance == state["balance"] == 7
    assert {r["id"] for r in history} == {r["id"] for r in state["rewards"]}
    assert sorted(r["points"] for r in history) == [-5, 12]

    purchases_url = f"/api/game/groups/{group['id']}/purchases"
    listed = teacher.get(purchases_url)
    assert listed.status_code == 200, listed.text
    assert [(p["id"], p["studentId"], p["redeemedAt"]) for p in listed.json()] == [
        (purchase["id"], group["student_id"], None)
    ]

    redeemed = teacher.post(f"{purchases_url}/{purchase['id']}/redeem")
    assert redeemed.status_code == 200, redeemed.text
    assert redeemed.json()["redeemedAt"] is not None

    mine = student.get(f"{purchases_url}/me")
    assert mine.status_code == 200, mine.text
    assert [(p["id"], p["redeemedAt"]) for p in mine.json()] == [
        (purchase["id"], redeemed.json()["redeemedAt"])
    ]

    again = student.post(buy_url(group, bonus))
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "limit_reached"
    expensive = student.post(buy_url(group, too_expensive))
    assert expensive.status_code == 409, expensive.text
    assert expensive.json()["code"] == "insufficient_balance"

    balance, history = teacher_view(teacher, group)
    assert balance == student_state(student, group)["balance"] == 7
    assert len(history) == 2
    assert len(student.get(f"{purchases_url}/me").json()) == 1
