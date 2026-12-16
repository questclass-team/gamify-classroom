"""SCRUM-83 (FR-09, FR-13, FR-16, NFR-04, KW-4): story, activities and revoked points.

The teacher gives the group a story, awards a typical activity to several students at
once and takes one award back. Every view of the group (history, student state,
ranking, history CSV) must agree, and the balance never goes below zero, also when a
revocation and a purchase arrive at the same moment. Game locks the balance row for
both; that lock is a no-op on SQLite, where the game unit tests run, so only the real
stack (PostgreSQL) can show it.
"""

import threading
from collections import Counter

import httpx
import pytest

from conftest import BASE_URL
from helpers import (
    add_students,
    award,
    buy_url,
    create_bonus,
    revoke_url,
    student_state,
    teacher_view,
)
from test_export import download

PARALLEL = 8
# One burst hits a missing lock only about one time in five on a laptop, so the
# concurrency tests repeat it; 10 rounds catch it almost every time.
ROUNDS = 10
MISTAKE = "Przyznane omyłkowo"


def create_activity(teacher: httpx.Client, group: dict, name: str, points: int):
    response = teacher.post(
        f"/api/game/groups/{group['id']}/activities",
        json={"name": name, "points": points},
    )
    assert response.status_code == 201, response.text
    return response.json()


def award_activity(teacher, group, activity, student_ids) -> list[dict]:
    response = teacher.post(
        f"/api/game/groups/{group['id']}/activities/{activity['id']}/award",
        json={"studentIds": student_ids},
    )
    assert response.status_code == 201, response.text
    return response.json()


def active_points(history: list[dict]) -> int:
    """What the balance must be: every entry except revoked ones."""
    return sum(entry["points"] for entry in history if entry["revokedAt"] is None)


def label(response: httpx.Response) -> str:
    if response.status_code == 409:
        return response.json()["code"]
    return str(response.status_code)


def send_at_once(requests: list[tuple[httpx.Client, str, dict | None]]) -> Counter:
    """POST every (signed-in client, url, body) at the same moment, each on its own
    connection like separate browser tabs, and count the outcomes."""
    start = threading.Barrier(len(requests))
    responses: list[httpx.Response | None] = [None] * len(requests)

    def send(index: int, signed_in: httpx.Client, url: str, body) -> None:
        with httpx.Client(
            base_url=BASE_URL, headers=signed_in.headers, timeout=30
        ) as client:
            start.wait()
            responses[index] = client.post(url, json=body)

    threads = [
        threading.Thread(target=send, args=(index, *request))
        for index, request in enumerate(requests)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert all(response is not None for response in responses)
    return Counter(label(response) for response in responses)


def test_story_activity_award_and_revocation_agree_everywhere(teacher, student, group):
    gid = group["id"]
    config = teacher.get(f"/api/game/groups/{gid}/config").json()
    config.pop("currencyIconUrl")
    config["story"] = {"name": "Zakon Rycerzy", "description": "Zdobywajcie chwałę."}
    saved = teacher.put(f"/api/game/groups/{gid}/config", json=config)
    assert saved.status_code == 200, saved.text
    rules = student.get(f"/api/game/groups/{gid}/rules")
    assert rules.status_code == 200, rules.text
    assert rules.json()["story"] == config["story"]

    others = add_students(teacher, group, ["pzielinski", "kwojcik"])
    activity = create_activity(teacher, group, "Zadanie przy tablicy", 10)
    rewards = award_activity(teacher, group, activity, [group["student_id"], *others])
    assert [r["studentId"] for r in rewards] == [group["student_id"], *others]
    assert {(r["points"], r["reason"]) for r in rewards} == {(10, activity["name"])}

    revoked = teacher.post(revoke_url(group, rewards[0]), json={"reason": MISTAKE})
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["revokeReason"] == MISTAKE
    assert revoked.json()["revokedAt"]

    # The revoked entry stays in the history with its points; the balance drops.
    balance, history = teacher_view(teacher, group)
    assert history == [revoked.json()]
    assert history[0]["points"] == 10
    assert balance == active_points(history) == 0
    state = student_state(student, group)
    assert state["balance"] == 0
    assert state["rewards"] == history

    # The other students keep their points.
    for student_id, reward in zip(others, rewards[1:], strict=True):
        base = f"/api/game/groups/{gid}/students/{student_id}"
        assert teacher.get(f"{base}/progress").json()["balance"] == 10
        assert teacher.get(f"{base}/rewards").json() == [reward]

    ranking = teacher.get(f"/api/game/groups/{gid}/ranking").json()["entries"]
    assert [entry["balance"] for entry in ranking] == [10, 10, 0]
    mine = student.get(f"/api/game/groups/{gid}/ranking").json()["entries"]
    assert [entry["balance"] for entry in mine if entry["isMe"]] == [0]

    rows = download(teacher, group, "history")
    assert len(rows) == 3
    assert {(row["Punkty"], row["Powód"]) for row in rows} == {("10", activity["name"])}
    revoked_rows = [row for row in rows if row["Cofnięto"]]
    assert [row["Login"] for row in revoked_rows] == ["student"]
    assert sum(int(row["Punkty"]) for row in rows if not row["Cofnięto"]) == 20


def test_revocation_cannot_overdraw_or_refund_a_purchase(teacher, student, group):
    reward = award(teacher, group, 10, "Aktywność na zajęciach")
    bonus = create_bonus(teacher, group, name="Dodatkowa próba", price=6)
    bought = student.post(buy_url(group, bonus))
    assert bought.status_code == 201, bought.text
    before = teacher_view(teacher, group)
    purchase = next(entry for entry in before[1] if entry["points"] < 0)

    for target, code in [(reward, "insufficient_balance"), (purchase, "purchase")]:
        response = teacher.post(revoke_url(group, target), json={"reason": MISTAKE})
        assert response.status_code == 409, response.text
        assert response.json()["code"] == code

    assert teacher_view(teacher, group) == before
    assert before[0] == student_state(student, group)["balance"] == 4


def test_revocation_and_purchases_at_once_never_overdraw(teacher, student, group):
    """The balance covers either the revocation or one purchase, never both."""
    bonus = create_bonus(teacher, group, name="Dodatkowa próba", price=10)
    bought = 0
    for _ in range(ROUNDS):
        reward = award(teacher, group, 10, "Aktywność na zajęciach")
        revoke = (teacher, revoke_url(group, reward), {"reason": MISTAKE})
        buy = (student, buy_url(group, bonus), None)

        outcome = send_at_once([revoke, buy] * (PARALLEL // 2))

        assert outcome["200"] + outcome["201"] == 1, outcome
        refused = outcome["insufficient_balance"] + outcome["already_revoked"]
        assert refused == PARALLEL - 1, outcome
        balance, history = teacher_view(teacher, group)
        assert balance == active_points(history) == 0
        bought += outcome["201"]

    assert student_state(student, group)["balance"] == 0
    purchases = student.get(f"/api/game/groups/{group['id']}/purchases/me").json()
    assert len(purchases) == bought


def test_the_same_award_revoked_at_once_counts_once(teacher, group):
    award(teacher, group, 5, "Kartkówka")
    for _ in range(ROUNDS):
        reward = award(teacher, group, 10, "Aktywność na zajęciach")
        revoke = (teacher, revoke_url(group, reward), {"reason": MISTAKE})

        outcome = send_at_once([revoke] * PARALLEL)

        assert outcome == {"200": 1, "already_revoked": PARALLEL - 1}
        balance, history = teacher_view(teacher, group)
        assert balance == active_points(history) == 5
        assert history[0]["revokeReason"] == MISTAKE


@pytest.mark.parametrize(
    ("account", "status"), [("student", 403), ("mwisniewski", 404)]
)
def test_only_the_owning_teacher_can_award_activities_or_revoke(
    login, teacher, group, account, status
):
    reward = award(teacher, group, 10, "Aktywność na zajęciach")
    activity = create_activity(teacher, group, "Odpowiedź ustna", 3)
    caller = login(account)
    attempts = [
        (revoke_url(group, reward), {"reason": MISTAKE}),
        (
            f"/api/game/groups/{group['id']}/activities/{activity['id']}/award",
            {"studentIds": [group["student_id"]]},
        ),
    ]

    for url, body in attempts:
        response = caller.post(url, json=body)
        assert response.status_code == status, response.text

    balance, history = teacher_view(teacher, group)
    assert balance == 10
    assert history == [reward]
