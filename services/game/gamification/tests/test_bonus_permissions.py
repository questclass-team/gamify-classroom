"""Who may use the bonus shop endpoints (SCRUM-65, NFR-02).

Game does not store group ownership: it forwards the caller's token to core and
treats 401/403/404 from core as "not your group". The fake core below answers like
the real one: the owning teacher sees the group, member students see the roster,
everyone else gets 404. Each case also checks that a refused request changed nothing.

Covers the bonus offer (SCRUM-56), purchases and redemption (SCRUM-57) and the rules
page (SCRUM-62). Every test starts with one bonus in GROUP_ID that the member has
bought once and still has 5 points left.
"""

from dataclasses import dataclass
from uuid import UUID

import httpx
import jwt
import pytest
from django.urls import reverse

from gamification.models import Bonus, BonusPurchase, PointReward, StudentProgress
from gamification.services import purchase_bonus
from gamification.tests.test_api import auth_header

GROUP_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_GROUP_ID = UUID("22222222-2222-4222-8222-222222222222")
OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
OTHER_TEACHER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
MEMBER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
OUTSIDER_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
ADMIN_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"

TEACHERS = {GROUP_ID: OWNER_ID, OTHER_GROUP_ID: OTHER_TEACHER_ID}
MEMBERS = {GROUP_ID: [MEMBER_ID], OTHER_GROUP_ID: []}

CALLERS = {
    "owner": ("teacher", OWNER_ID),
    "other_teacher": ("teacher", OTHER_TEACHER_ID),
    "member": ("student", MEMBER_ID),
    "outsider": ("student", OUTSIDER_ID),
    "admin": ("admin", ADMIN_ID),
}

pytestmark = pytest.mark.django_db


@dataclass
class FakeCore:
    calls: int = 0
    down: bool = False

    def get(self, url, *, headers, timeout):
        self.calls += 1
        if self.down:
            raise httpx.ConnectError("core is down")
        token = headers["Authorization"].removeprefix("Bearer ")
        claims = jwt.decode(token, options={"verify_signature": False})
        caller, role = claims["sub"], claims["role"]
        path = url.split("/api/core/groups/", 1)[1]
        group_id = UUID(path.split("/", 1)[0])
        is_owner = role == "teacher" and TEACHERS.get(group_id) == caller
        is_member = role == "student" and caller in MEMBERS.get(group_id, [])
        if path.endswith("/roster"):
            if is_owner or is_member:
                roster = [
                    {"studentId": member, "nickname": None}
                    for member in MEMBERS[group_id]
                ]
                return httpx.Response(200, json=roster)
            return httpx.Response(404)
        return httpx.Response(200, json={}) if is_owner else httpx.Response(404)


@pytest.fixture
def core(monkeypatch):
    fake = FakeCore()
    monkeypatch.setattr("common.core_client.httpx.get", fake.get)
    return fake


@pytest.fixture
def bonus():
    return Bonus.objects.create(group_id=str(GROUP_ID), name="Dodatkowa próba", price=5)


@pytest.fixture(autouse=True)
def purchase(bonus):
    StudentProgress.objects.create(
        group_id=str(GROUP_ID), student_id=MEMBER_ID, balance=10
    )
    return purchase_bonus(group_id=GROUP_ID, student_id=MEMBER_ID, bonus_id=bonus.pk)


@pytest.fixture
def as_caller(token_factory):
    def headers(name):
        role, subject = CALLERS[name]
        return auth_header(token_factory(role=role, subject=subject))

    return headers


def list_url(group_id=GROUP_ID):
    return reverse("game:group-bonus-list", kwargs={"group_id": group_id})


def detail_url(bonus, group_id=GROUP_ID):
    return reverse(
        "game:group-bonus-detail",
        kwargs={"group_id": group_id, "bonus_id": bonus.pk},
    )


def game_url(name, group_id, **kwargs):
    return reverse(f"game:{name}", kwargs={"group_id": group_id, **kwargs})


def send(api_client, action, bonus, headers, group_id=GROUP_ID):
    if action == "list":
        return api_client.get(list_url(group_id), **headers)
    if action == "create":
        payload = {"name": "Nowy bonus", "price": 1, "limit": 1}
        return api_client.post(list_url(group_id), payload, format="json", **headers)
    if action == "edit":
        url = detail_url(bonus, group_id)
        return api_client.patch(url, {"price": 99}, format="json", **headers)
    if action == "archive":
        return api_client.delete(detail_url(bonus, group_id), **headers)
    if action == "buy":
        url = game_url("bonus-purchase", group_id, bonus_id=bonus.pk)
        return api_client.post(url, **headers)
    if action == "my_purchases":
        return api_client.get(game_url("my-purchases", group_id), **headers)
    if action == "group_purchases":
        return api_client.get(game_url("group-purchases", group_id), **headers)
    if action == "redeem":
        purchase = BonusPurchase.objects.get()
        url = game_url("purchase-redeem", group_id, purchase_id=purchase.pk)
        return api_client.post(url, **headers)
    if action == "rules":
        return api_client.get(game_url("group-rules", group_id), **headers)
    raise AssertionError(action)


def assert_unchanged(bonus):
    bonus.refresh_from_db()
    assert bonus.price == 5
    assert bonus.archived_at is None
    assert Bonus.objects.count() == 1
    purchase = BonusPurchase.objects.get()
    assert purchase.redeemed_at is None
    assert PointReward.objects.count() == 1
    assert StudentProgress.objects.get(student_id=MEMBER_ID).balance == 5


ACTIONS = (
    "list",
    "create",
    "edit",
    "archive",
    "buy",
    "my_purchases",
    "group_purchases",
    "redeem",
    "rules",
)
# The caller each action is meant for; it gets past the role check and asks core.
ALLOWED_CALLER = {
    "list": "owner",
    "create": "owner",
    "edit": "owner",
    "archive": "owner",
    "buy": "member",
    "my_purchases": "member",
    "group_purchases": "owner",
    "redeem": "owner",
    "rules": "member",
}

# fmt: off
EXPECTED = {
    #                 list create edit archive buy  my   group redeem rules
    "owner":         (200, 201,  200, 204,    403, 403, 200,  200,   200),
    "other_teacher": (404, 404,  404, 404,    403, 403, 404,  404,   404),
    "member":        (200, 403,  403, 403,    201, 200, 403,  403,   200),
    "outsider":      (404, 403,  403, 403,    404, 404, 403,  403,   404),
    "admin":         (403, 403,  403, 403,    403, 403, 403,  403,   403),
}
# fmt: on

CASES = [
    (caller, action, status)
    for caller, statuses in EXPECTED.items()
    for action, status in zip(ACTIONS, statuses, strict=True)
]


@pytest.mark.parametrize(("caller", "action", "expected"), CASES)
def test_role_and_group_decide_access(
    api_client, as_caller, core, bonus, caller, action, expected
):
    response = send(api_client, action, bonus, as_caller(caller))

    assert response.status_code == expected
    if expected >= 400:
        assert_unchanged(bonus)


def test_member_sees_only_active_bonuses_of_their_group(
    api_client, as_caller, core, bonus
):
    Bonus.objects.create(group_id=str(OTHER_GROUP_ID), name="Inny bonus", price=1)

    response = send(api_client, "list", bonus, as_caller("member"))

    assert [item["id"] for item in response.json()] == [bonus.pk]


@pytest.mark.parametrize("action", ACTIONS)
def test_admin_is_refused_before_asking_core(
    api_client, as_caller, core, bonus, action
):
    send(api_client, action, bonus, as_caller("admin"))

    assert core.calls == 0


@pytest.mark.parametrize("action", ["edit", "archive", "redeem"])
def test_teacher_cannot_reach_another_groups_bonus_through_own_group(
    api_client, as_caller, core, bonus, action
):
    # other_teacher owns OTHER_GROUP_ID, so core lets the request through;
    # the bonus belongs to GROUP_ID and must stay out of reach.
    headers = as_caller("other_teacher")

    response = send(api_client, action, bonus, headers, group_id=OTHER_GROUP_ID)

    assert response.status_code == 404
    assert_unchanged(bonus)


@pytest.mark.parametrize("action", ACTIONS)
@pytest.mark.parametrize(
    "token",
    [
        pytest.param(None, id="no-token"),
        pytest.param({"expires_in": -60}, id="expired"),
        pytest.param({"issuer": "someone-else"}, id="wrong-issuer"),
    ],
)
def test_requests_without_a_valid_core_token_are_unauthorized(
    api_client, token_factory, core, bonus, action, token
):
    headers = {}
    if token is not None:
        role, subject = CALLERS[ALLOWED_CALLER[action]]
        claims = {"role": role, "subject": subject} | token
        headers = auth_header(token_factory(**claims))

    response = send(api_client, action, bonus, headers)

    assert response.status_code == 401
    assert core.calls == 0
    assert_unchanged(bonus)


@pytest.mark.parametrize("action", ACTIONS)
def test_core_outage_returns_503_and_changes_nothing(
    api_client, as_caller, core, bonus, action
):
    core.down = True

    response = send(api_client, action, bonus, as_caller(ALLOWED_CALLER[action]))

    assert response.status_code == 503
    assert_unchanged(bonus)


def test_teacher_lists_only_the_purchases_of_their_own_group(
    api_client, as_caller, core, bonus
):
    headers = as_caller("other_teacher")

    response = send(api_client, "group_purchases", bonus, headers, OTHER_GROUP_ID)

    assert response.status_code == 200
    assert response.json() == []


def test_member_cannot_buy_a_bonus_of_another_group_through_own_group(
    api_client, as_caller, core
):
    foreign = Bonus.objects.create(
        group_id=str(OTHER_GROUP_ID), name="Inny bonus", price=1
    )

    response = send(api_client, "buy", foreign, as_caller("member"))

    assert response.status_code == 404
    assert BonusPurchase.objects.count() == 1
    assert StudentProgress.objects.get(student_id=MEMBER_ID).balance == 5
