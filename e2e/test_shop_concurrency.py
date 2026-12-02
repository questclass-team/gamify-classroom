"""SCRUM-60 (KW-4, NFR-04): purchases sent at the same moment.

Game locks the student's balance row for the whole purchase. That lock is a no-op on
SQLite, where the game unit tests run, so only the real stack (PostgreSQL) can show
that simultaneous purchases never spend the same points twice: exactly one wins, the
others are refused, the balance never goes below zero and the history adds up to it.
"""

import threading
from collections import Counter

import httpx
import pytest

from conftest import BASE_URL
from helpers import award, buy_url, create_bonus, student_state, teacher_view

PARALLEL = 8


def buy_at_once(student: httpx.Client, urls: list[str]) -> list[httpx.Response]:
    """Send one purchase per URL, all released at the same moment, each on its own
    connection like separate browser tabs."""
    start = threading.Barrier(len(urls))
    responses: list[httpx.Response | None] = [None] * len(urls)

    def buy(index: int, url: str) -> None:
        with httpx.Client(
            base_url=BASE_URL, headers=student.headers, timeout=30
        ) as client:
            start.wait()
            responses[index] = client.post(url)

    threads = [
        threading.Thread(target=buy, args=(index, url))
        for index, url in enumerate(urls)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert all(response is not None for response in responses)
    return responses


def outcome(responses: list[httpx.Response]) -> Counter:
    def label(response: httpx.Response) -> str:
        if response.status_code == 409:
            return response.json()["code"]
        return str(response.status_code)

    return Counter(label(response) for response in responses)


def assert_consistent(teacher, student, group, balance: int, purchases: int) -> None:
    """Both sides show the same balance, the history adds up to it, and there is
    one negative history entry per purchase."""
    teacher_balance, history = teacher_view(teacher, group)
    state = student_state(student, group)
    assert teacher_balance == state["balance"] == balance
    assert sum(entry["points"] for entry in history) == balance
    assert len([entry for entry in history if entry["points"] < 0]) == purchases
    mine = student.get(f"/api/game/groups/{group['id']}/purchases/me")
    assert mine.status_code == 200, mine.text
    assert len(mine.json()) == purchases


def test_simultaneous_purchases_cannot_spend_the_same_points_twice(
    teacher, student, group
):
    bonus = create_bonus(teacher, group, name="Extra try", price=10)
    award(teacher, group, 10, "Activity in class")

    responses = buy_at_once(student, [buy_url(group, bonus)] * PARALLEL)

    assert outcome(responses) == {"201": 1, "insufficient_balance": PARALLEL - 1}
    assert_consistent(teacher, student, group, balance=0, purchases=1)


def test_simultaneous_purchases_of_different_bonuses_share_one_balance(
    teacher, student, group
):
    first = create_bonus(teacher, group, name="Extra try", price=6)
    second = create_bonus(teacher, group, name="Late homework", price=6)
    award(teacher, group, 10, "Activity in class")

    urls = [buy_url(group, first), buy_url(group, second)] * (PARALLEL // 2)
    responses = buy_at_once(student, urls)

    assert outcome(responses) == {"201": 1, "insufficient_balance": PARALLEL - 1}
    assert_consistent(teacher, student, group, balance=4, purchases=1)


@pytest.mark.parametrize("limit", [1, 3])
def test_simultaneous_purchases_stop_at_the_limit(teacher, student, group, limit):
    bonus = create_bonus(teacher, group, name="Extra try", price=10, limit=limit)
    award(teacher, group, 100, "Activity in class")

    responses = buy_at_once(student, [buy_url(group, bonus)] * PARALLEL)

    assert outcome(responses) == {"201": limit, "limit_reached": PARALLEL - limit}
    assert_consistent(
        teacher, student, group, balance=100 - 10 * limit, purchases=limit
    )
