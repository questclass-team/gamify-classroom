"""Small API helpers shared by the end-to-end tests."""

import httpx


def student_state(student: httpx.Client, group: dict) -> dict:
    response = student.get(f"/api/game/groups/{group['id']}/me")
    assert response.status_code == 200, response.text
    return response.json()


def teacher_view(teacher: httpx.Client, group: dict) -> tuple[int, list[dict]]:
    base = f"/api/game/groups/{group['id']}/students/{group['student_id']}"
    progress = teacher.get(f"{base}/progress")
    history = teacher.get(f"{base}/rewards")
    assert progress.status_code == 200, progress.text
    assert history.status_code == 200, history.text
    return progress.json()["balance"], history.json()


def award(teacher: httpx.Client, group: dict, points: int, reason: str) -> dict:
    url = f"/api/game/groups/{group['id']}/students/{group['student_id']}/rewards"
    response = teacher.post(url, json={"points": points, "reason": reason})
    assert response.status_code == 201, response.text
    return response.json()


def create_bonus(teacher: httpx.Client, group: dict, **fields) -> dict:
    response = teacher.post(f"/api/game/groups/{group['id']}/bonuses", json=fields)
    assert response.status_code == 201, response.text
    return response.json()


def buy_url(group: dict, bonus: dict) -> str:
    return f"/api/game/groups/{group['id']}/bonuses/{bonus['id']}/purchases"
