"""SCRUM-90: Core-issued logins, Game events and the admin dashboard through nginx."""

import csv
from io import StringIO

from helpers import award, buy_url, create_bonus, revoke_url


def test_game_admin_reports(login, teacher, student, group):
    admin = login("admin")
    base = "/api/game/admin"
    for path in ("/stats", "/events", "/events/export.csv"):
        assert teacher.get(base + path).status_code == 403
        assert student.get(base + path).status_code == 403

    before = admin.get(base + "/stats?days=7").json()["totals"]
    bonus = create_bonus(teacher, group, name="Private title", price=3)
    award(teacher, group, 10, "Private reason")
    correction = award(teacher, group, 5, "Private reason")
    assert student.post(buy_url(group, bonus)).status_code == 201
    revoked = teacher.post(
        revoke_url(group, correction), json={"reason": "Private correction"}
    )
    assert revoked.status_code == 200
    after = admin.get(base + "/stats?days=7").json()["totals"]
    assert {key: after[key] - before[key] for key in before} == {
        "points": 10,
        "rewards": 2,
        "revoked": 1,
        "purchases": 1,
        "badges": 0,
    }

    params = {"actor": "NAUCZYCIEL", "type": "reward_granted,reward_revoked"}
    response = admin.get(base + "/events", params=params)
    assert response.status_code == 200
    items = response.json()["items"][:3]
    assert [item["type"] for item in items] == [
        "reward_revoked",
        "reward_granted",
        "reward_granted",
    ]
    assert all(item["targetId"] == group["id"] for item in items)
    assert all(item["actorLogin"] == "nauczyciel" for item in items)
    assert "Private" not in response.text
    assert group["student_id"] not in response.text

    exported = admin.get(
        base + "/events/export.csv",
        params={"type": "bonus_purchased", "actor": "student"},
        headers={"Accept": "text/csv"},
    )
    assert exported.status_code == 200
    rows = csv.reader(StringIO(exported.content.decode("utf-8-sig")), delimiter=";")
    next(rows)
    assert next(rows)[1:4] == ["Zakup bonusu", "student", group["id"]]
    assert "Private" not in exported.text
