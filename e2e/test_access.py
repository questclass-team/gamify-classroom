"""Group ownership checked on the real stack: game asks core who may see a group,
so only here does a second teacher or a student outside the group meet real core."""

import pytest


@pytest.fixture
def bonus(teacher, group):
    url = f"/api/game/groups/{group['id']}/bonuses"
    response = teacher.post(url, json={"name": "Extra try", "price": 5, "limit": 1})
    assert response.status_code == 201, response.text
    return response.json()


@pytest.mark.parametrize(
    ("account", "expected"),
    [("mwisniewski", 404), ("pzielinski", 404), ("admin", 403)],
    ids=["other-teacher", "student-outside-group", "admin"],
)
def test_outsiders_cannot_see_the_group_offer(login, group, bonus, account, expected):
    response = login(account).get(f"/api/game/groups/{group['id']}/bonuses")

    assert response.status_code == expected


def test_other_teacher_can_neither_award_nor_change_the_offer(
    login, teacher, group, bonus
):
    other = login("mwisniewski")
    base = f"/api/game/groups/{group['id']}"

    awarded = other.post(
        f"{base}/students/{group['student_id']}/rewards", json={"points": 50}
    )
    edited = other.patch(f"{base}/bonuses/{bonus['id']}", json={"price": 0})
    archived = other.delete(f"{base}/bonuses/{bonus['id']}")

    assert (awarded.status_code, edited.status_code, archived.status_code) == (
        404,
        404,
        404,
    )
    progress = teacher.get(f"{base}/students/{group['student_id']}/progress")
    assert progress.json()["balance"] == 0
    assert [(b["id"], b["price"]) for b in teacher.get(f"{base}/bonuses").json()] == [
        (bonus["id"], 5)
    ]
