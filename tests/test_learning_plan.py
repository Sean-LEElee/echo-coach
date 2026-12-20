from __future__ import annotations

import itertools

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.plans import build_learning_plan
from app.schemas import PlanRequest
from app.scenarios import SCENARIOS_BY_ID


def test_plan_api_builds_personalised_workplace_path() -> None:
    client = TestClient(create_app(Settings(echo_mode="demo")))
    response = client.post(
        "/api/plan",
        json={"goal": "workplace", "confidence": "steady", "focus": "accuracy", "minutes": 10},
    )
    assert response.status_code == 200, response.text
    plan = response.json()
    assert plan["goal_label"] == "职场沟通"
    assert plan["level"] == "B1"
    assert plan["focus_label"] == "语法准确"
    assert plan["daily_minutes"] == 10
    assert plan["recommended_scenario_id"] == "standup"
    assert len(plan["tasks"]) == 7
    assert [task["day"] for task in plan["tasks"]] == list(range(1, 8))
    assert len([task for task in plan["tasks"] if task["type"] == "scenario"]) == 4
    assert len([task for task in plan["tasks"] if task["type"] == "review"]) == 3
    assert plan["tasks"][0]["scenario_id"] == "standup"
    assert "4 次真实场景" in plan["profile_summary"]
    assert "3 次错题复习" in plan["profile_summary"]


@pytest.mark.parametrize(
    ("goal", "confidence", "focus", "minutes"),
    list(
        itertools.product(
            ["interview", "workplace", "daily"],
            ["starter", "steady", "expressive"],
            ["confidence", "accuracy", "naturalness", "vocabulary"],
            [5, 10, 15],
        )
    ),
)
def test_all_plan_combinations_are_valid(
    goal: str, confidence: str, focus: str, minutes: int
) -> None:
    plan = build_learning_plan(
        PlanRequest(goal=goal, confidence=confidence, focus=focus, minutes=minutes)
    )
    assert len(plan.tasks) == 7
    assert len({task.id for task in plan.tasks}) == 7
    assert plan.recommended_scenario_id in SCENARIOS_BY_ID
    for task in plan.tasks:
        assert 1 <= task.estimated_minutes <= 30
        if task.type == "scenario":
            assert task.scenario_id in SCENARIOS_BY_ID
            assert task.scenario_title
        else:
            assert task.scenario_id is None
    assert plan.profile_title
    assert plan.profile_summary


def test_plan_endpoint_rejects_incomplete_or_invalid_answers() -> None:
    client = TestClient(create_app(Settings(echo_mode="demo")))
    assert client.post("/api/plan", json={"goal": "interview"}).status_code == 422
    assert (
        client.post(
            "/api/plan",
            json={"goal": "not-a-goal", "confidence": "steady", "focus": "accuracy", "minutes": 5},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/plan",
            json={"goal": "interview", "confidence": "steady", "focus": "accuracy", "minutes": 60},
        ).status_code
        == 422
    )
