import csv
from datetime import UTC, datetime, timedelta
from io import StringIO
from uuid import UUID, uuid4

import pytest
from django.utils import timezone

from gamification import services
from gamification.models import (
    Badge,
    BadgeAward,
    Bonus,
    GameEvent,
    PointReward,
    StudentProgress,
)
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import GROUP_ID, ME_ID, TEACHER_ID
from gamification.tests.test_students_export_api import export_core  # noqa: F401

pytestmark = pytest.mark.django_db
STATS = "/api/game/admin/stats"
EVENTS = "/api/game/admin/events"
EXPORT = EVENTS + "/export.csv"
STUDENT = UUID(ME_ID)


@pytest.fixture
def admin(token_factory):
    return auth_header(token_factory(role="admin", login="admin"))


@pytest.mark.parametrize("url", [STATS, EVENTS, EXPORT])
def test_admin_only(api_client, token_factory, url):
    assert api_client.get(url).status_code == 401
    for role in ("teacher", "student"):
        headers = auth_header(token_factory(role=role))
        assert api_client.get(url, **headers).status_code == 403


@pytest.mark.parametrize(
    "params,length", [({}, 30), ({"days": 7}, 7), ({"days": 90}, 90)]
)
def test_empty_window(api_client, admin, params, length):
    data = api_client.get(STATS, params, **admin).json()
    assert len(data["days"]) == length
    assert data["days"][0]["date"] == data["from"]
    assert data["days"][-1]["date"] == data["to"]
    assert data["topGroups"] == []
    assert data["totals"] == {
        "rewards": 0,
        "points": 0,
        "badges": 0,
        "purchases": 0,
        "revoked": 0,
    }
    for day in data["days"]:
        assert day == {"date": day["date"], **data["totals"]}


@pytest.mark.parametrize("days", ["", "abc", "6", "91", "7.5"])
def test_invalid_days(api_client, admin, days):
    response = api_client.get(STATS, {"days": days}, **admin)
    assert response.status_code == 400
    assert "days" in response.json()["errors"]


def test_stats_use_warsaw_days_and_the_original_history(api_client, admin, monkeypatch):
    # 22:30 UTC is already Monday in Warsaw after Sunday's DST change.
    now = datetime(2026, 3, 29, 22, 30, tzinfo=UTC)
    monkeypatch.setattr(timezone, "now", lambda: now)
    progress = StudentProgress.objects.create(group_id="legacy", student_id="old")
    for points, at, revoked in (
        (100, datetime(2026, 3, 23, 22, 59, tzinfo=UTC), now),
        (12, datetime(2026, 3, 23, 23, tzinfo=UTC), None),
        (7, now - timedelta(hours=2), now),
        (2, now, None),
    ):
        reward = PointReward.objects.create(
            progress=progress,
            points=points,
            awarded_by="teacher",
            revoked_at=revoked,
            revoke_reason="private" if revoked else None,
        )
        PointReward.objects.filter(pk=reward.pk).update(created_at=at)
    badge = Badge.objects.create(group_id="legacy", name="A")
    BadgeAward.objects.create(
        badge=badge, student_id="old", awarded_by="teacher", revoked_at=now
    )
    BadgeAward.objects.create(badge=badge, student_id="old", awarded_by="teacher")
    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Free", price=0)
    services.purchase_bonus(group_id=GROUP_ID, student_id=STUDENT, bonus_id=bonus.pk)

    data = api_client.get(STATS, {"days": 7}, **admin).json()
    assert (data["from"], data["to"]) == ("2026-03-24", "2026-03-30")
    assert data["days"][0]["points"] == 12
    assert data["days"][-2]["rewards"] == 1
    assert data["days"][-2]["points"] == 0
    assert data["days"][-1]["revoked"] == 2
    assert data["totals"] == {
        "rewards": 3,
        "points": 14,
        "revoked": 2,
        "purchases": 1,
        "badges": 1,
    }
    assert data["topGroups"] == [
        {"groupId": "legacy", "rewards": 3, "points": 14, "purchases": 0},
        {"groupId": str(GROUP_ID), "rewards": 0, "points": 0, "purchases": 1},
    ]


def test_top_five_ties_and_no_n_plus_one(api_client, admin, django_assert_num_queries):
    for group in ["z", "b", "a", "c", "d", "e", "f"]:
        progress = StudentProgress.objects.create(group_id=group, student_id="id")
        for points in [4, 6] if group == "z" else [10]:
            PointReward.objects.create(
                progress=progress, points=points, awarded_by="core"
            )
    with django_assert_num_queries(6):
        data = api_client.get(STATS, **admin).json()
    assert [g["groupId"] for g in data["topGroups"]] == ["z", "a", "b", "c", "d"]


@pytest.mark.usefixtures("export_core")
def test_events_use_jwt_login_not_names_reasons_or_client_input(
    api_client, token_factory, admin
):
    headers = auth_header(
        token_factory(subject=TEACHER_ID, login="teacher", name="Private Name")
    )
    url = f"/api/game/groups/{GROUP_ID}/students/{ME_ID}/rewards"
    response = api_client.post(
        url,
        {"points": 9, "reason": "Private reason", "actorLogin": "fake"},
        format="json",
        **headers,
    )
    assert response.status_code == 201
    revoke = f"{url}/{response.json()['id']}/revoke"
    for expected in [200, 409]:
        r = api_client.post(
            revoke, {"reason": "Private correction"}, format="json", **headers
        )
        assert r.status_code == expected
    data = api_client.get(EVENTS, **admin).json()
    assert (data["total"], data["page"], data["pageSize"]) == (2, 1, 50)
    assert [row["type"] for row in data["items"]] == [
        "reward_revoked",
        "reward_granted",
    ]
    for row in data["items"]:
        assert UUID(row["id"])
        assert datetime.fromisoformat(row["at"]).utcoffset() == timedelta(0)
        assert row == {
            "id": row["id"],
            "at": row["at"],
            "type": row["type"],
            "actorLogin": "teacher",
            "actorName": None,
            "targetType": "group",
            "targetId": str(GROUP_ID),
            "targetLabel": None,
            "details": {"points": 9},
        }
    exported = api_client.get(EXPORT, **admin).content.decode("utf-8-sig")
    assert "Private" not in exported and ME_ID not in exported


def test_course_retry_and_failed_operations_create_no_extra_events(api_client, admin):
    params = {
        "group_id": GROUP_ID,
        "student_id": STUDENT,
        "points": 8,
        "reason": "Private",
        "awarded_by": "core",
        "source_key": "private-key",
    }
    for _ in range(2):
        services.award_course_points(**params)
    with pytest.raises(services.RewardSourceConflictError):
        services.award_course_points(**(params | {"points": 12}))
    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Bonus", price=9)
    with pytest.raises(services.InsufficientBalanceError):
        services.purchase_bonus(
            group_id=GROUP_ID, student_id=STUDENT, bonus_id=bonus.pk
        )
    (event,) = api_client.get(EVENTS, **admin).json()["items"]
    assert event["actorLogin"] is None
    assert event["details"] == {"points": 8, "source": "core"}


def test_catalog_badges_and_purchases_log_only_effective_changes():
    teacher = {"group_id": GROUP_ID, "actor_login": "teacher"}
    for _ in range(2):
        services.update_group_game_config(**teacher, currency_name="Test", ranks=[])
    badge = services.create_badge(**teacher, name="Star", description="", icon="star")
    award = services.award_badge(
        **teacher, badge_id=badge.pk, student_id=STUDENT, awarded_by=TEACHER_ID
    )
    for _ in range(2):
        services.revoke_badge(**teacher, student_id=STUDENT, award_id=award.pk)
    bonus = services.create_bonus(
        **teacher, name="Free", price=0, description="", limit=None
    )
    purchase = services.purchase_bonus(
        group_id=GROUP_ID, actor_login="student", student_id=STUDENT, bonus_id=bonus.pk
    )
    for _ in range(2):
        services.redeem_purchase(
            **teacher, purchase_id=purchase.pk, redeemed_by=TEACHER_ID
        )
        services.archive_bonus(**teacher, bonus_id=bonus.pk)
    assert sorted(GameEvent.objects.values_list("type", flat=True)) == sorted(
        [
            "game_config_changed",
            "game_config_changed",
            "badge_awarded",
            "badge_revoked",
            "game_config_changed",
            "bonus_purchased",
            "bonus_redeemed",
            "game_config_changed",
        ]
    )
    assert GameEvent.objects.get(actor_login="student").type == "bonus_purchased"


def test_filters_pagination_and_csv_use_the_same_interval(api_client, admin):
    start = datetime(2026, 12, 22, 10, tzinfo=UTC)
    for i, actor in enumerate(["=Adam", "other", "=Adam", "=Adam"]):
        event = GameEvent.objects.create(
            group_id="group",
            actor_login=actor,
            type="reward_granted",
            details={"points": i + 1},
        )
        GameEvent.objects.filter(pk=event.pk).update(at=start + timedelta(hours=i))
    params = {
        "from": "2026-12-22T11:00:00+01:00",
        "to": "2026-12-22T13:00:00",
        "actor": "=adam",
        "type": "reward_granted,bonus_purchased",
        "pageSize": 1,
    }
    for page, expected in [(1, [3]), (2, [1]), (3, [])]:
        result = api_client.get(EVENTS, params | {"page": page}, **admin).json()
        assert result["total"] == 2
        assert [x["details"]["points"] for x in result["items"]] == expected
    assert (
        api_client.get(EVENTS, {"type": "bonus_purchased"}, **admin).json()["total"]
        == 0
    )
    response = api_client.get(EXPORT, params, HTTP_ACCEPT="text/csv", **admin)
    assert response["Content-Type"] == "text/csv; charset=utf-8"
    assert 'filename="zdarzenia-' in response["Content-Disposition"]
    assert response.content.startswith(b"\xef\xbb\xbf")
    header, newer, older = csv.reader(
        StringIO(response.content.decode("utf-8-sig")), delimiter=";"
    )
    assert header == ["Data", "Rodzaj", "Kto", "Czego dotyczy", "Szczegóły"]
    assert newer == [
        "2026-12-22 13:00:00",
        "Przyznanie punktów",
        "'=Adam",
        "group",
        "Punkty: 3",
    ]
    assert older[0] == "2026-12-22 11:00:00"


@pytest.mark.parametrize(
    "params,key",
    [
        ({"from": "bad"}, "From"),
        ({"to": "bad"}, "To"),
        ({"from": "2026-01-01", "to": "2026-01-01"}, "To"),
        ({"type": "fake"}, "Type"),
        ({"actor": "x" * 65}, "Actor"),
        ({"page": 0}, "Page"),
        ({"pageSize": 201}, "PageSize"),
    ],
)
def test_event_filter_errors_match_core(api_client, admin, params, key):
    response = api_client.get(EVENTS, params, **admin)
    assert response.status_code == 400
    assert key in response.json()["errors"]


def test_audit_failure_rolls_back_award(monkeypatch):
    def fail(**kwargs):
        raise RuntimeError("no event")

    monkeypatch.setattr(GameEvent.objects, "create", fail)
    with pytest.raises(RuntimeError, match="no event"):
        services.award_points(
            group_id=uuid4(),
            student_id=STUDENT,
            points=5,
            reason="",
            awarded_by="teacher",
        )
    assert not StudentProgress.objects.exists()
    assert not PointReward.objects.exists()
