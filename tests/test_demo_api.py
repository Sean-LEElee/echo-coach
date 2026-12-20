from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import STATIC_DIR, Settings
from app.main import create_app
from app.scenarios import MOCK_STEPS, get_scenario


@pytest.fixture()
def client() -> TestClient:
    return TestClient(create_app(Settings(echo_mode="demo")))


def _opening(scenario_id: str) -> dict[str, str]:
    scenario = get_scenario(scenario_id)
    assert scenario is not None
    return {"role": "coach", "content": scenario["opening"]["reply_en"]}


def test_health_is_zero_key_demo(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["mode"] == "demo"
    assert body["provider"] == "demo-rules"
    assert body["features"] == {"llm": "demo", "asr": "demo", "tts": "demo"}
    assert "预置" in body["notice"]


def test_scenarios_are_mobile_ready_and_demo_assets_exist(client: TestClient) -> None:
    response = client.get("/api/scenarios")
    assert response.status_code == 200
    data = response.json()
    assert data["mode"] == "demo"
    assert [item["id"] for item in data["scenarios"]] == [
        "interview",
        "cafe",
        "hotel",
        "standup",
    ]
    for scenario in data["scenarios"]:
        assert len(scenario["demo_steps"]) == 4
        assert len(scenario["goals"]) >= 3
        assert scenario["opening_audio_url"].endswith("-0.mp3")
        relative = scenario["opening_audio_url"].removeprefix("/static/")
        assert (STATIC_DIR / relative).is_file()


def test_complete_demo_flow_with_audio_and_summary(client: TestClient) -> None:
    scenario_id = "interview"
    history = [_opening(scenario_id)]
    last = None
    for index, step in enumerate(MOCK_STEPS[scenario_id]):
        response = client.post(
            "/api/reply",
            json={
                "scenario_id": scenario_id,
                "message": step["sample_answer"],
                "history": history,
            },
        )
        assert response.status_code == 200, response.text
        last = response.json()
        assert last["mode"] == "demo"
        assert last["audio"]["source"] == "mock"
        assert last["audio"]["src"] == f"/static/audio/mock/interview-{index + 1}.mp3"
        assert last["audio"]["mime"] == "audio/mpeg"
        assert Path(STATIC_DIR / last["audio"]["src"].removeprefix("/static/")).is_file()
        assert last["closing"] is (index == 3)
        if index == 3:
            assert last["next_goal"] == ""
        else:
            assert last["next_goal"]
        assert last["reply_en"]
        assert last["reply_zh"]
        assert last["correction"] is not None
        assert last["correction"]["original"] in step["sample_answer"]
        history.extend(
            [
                {"role": "user", "content": step["sample_answer"]},
                {"role": "coach", "content": last["reply_en"]},
            ]
        )

    assert last is not None
    summary = client.post(
        "/api/summary", json={"scenario_id": scenario_id, "history": history}
    )
    assert summary.status_code == 200
    body = summary.json()
    assert body["mode"] == "demo"
    assert body["overall"] == 82
    assert len(body["scores"]) == 3
    assert [item["key"] for item in body["scores"]] == ["completeness", "accuracy", "range"]
    assert len(body["strengths"]) == 3
    assert len(body["improvements"]) == 3
    assert len(body["next_steps"]) == 2


@pytest.mark.parametrize("scenario_id", ["cafe", "hotel", "standup"])
def test_every_demo_scenario_has_four_usable_turns(
    client: TestClient, scenario_id: str
) -> None:
    history = [_opening(scenario_id)]
    for index, step in enumerate(MOCK_STEPS[scenario_id]):
        response = client.post(
            "/api/reply",
            json={
                "scenario_id": scenario_id,
                "message": step["sample_answer"],
                "history": history,
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["closing"] is (index == 3)
        assert body["reply_en"] and body["reply_zh"]
        if step["correction"] is not None:
            assert body["correction"]["original"] == step["correction"]["original"]
        else:
            assert body["correction"] is None
        history.extend(
            [
                {"role": "user", "content": step["sample_answer"]},
                {"role": "coach", "content": body["reply_en"]},
            ]
        )
    summary = client.post(
        "/api/summary", json={"scenario_id": scenario_id, "history": history}
    )
    assert summary.status_code == 200
    assert summary.json()["overall"] > 0


def test_custom_demo_answer_does_not_pretend_to_be_assessed(client: TestClient) -> None:
    response = client.post(
        "/api/reply",
        json={
            "scenario_id": "interview",
            "message": "Hello, this is my own sentence.",
            "history": [_opening("interview")],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["correction"] is None
    assert "配置真实 AI" in body["praise"]
    assert body["closing"] is False


def test_turn_limit_and_unknown_scenario_are_clean_errors(client: TestClient) -> None:
    history = [_opening("interview")]
    for step in MOCK_STEPS["interview"]:
        history.append({"role": "user", "content": step["sample_answer"]})
        history.append({"role": "coach", "content": "Coach reply"})
    response = client.post(
        "/api/reply",
        json={"scenario_id": "interview", "message": "One more answer", "history": history},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "session_complete"

    missing = client.post(
        "/api/reply",
        json={"scenario_id": "does-not-exist", "message": "Hello", "history": []},
    )
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "scenario_not_found"


def test_summary_needs_at_least_one_learner_turn(client: TestClient) -> None:
    response = client.post(
        "/api/summary",
        json={"scenario_id": "cafe", "history": [_opening("cafe"), _opening("cafe")]},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "summary_too_early"


def test_demo_mode_never_pretends_to_transcribe_or_synthesize(client: TestClient) -> None:
    asr = client.post(
        "/api/transcribe",
        content=b"not really audio",
        headers={"Content-Type": "audio/mp4", "X-Audio-Filename": "answer.m4a"},
    )
    assert asr.status_code == 409
    assert asr.json()["error"]["code"] == "demo_no_asr"

    tts = client.post("/api/speak", json={"text": "Hello"})
    assert tts.status_code == 409
    assert tts.json()["error"]["code"] == "demo_no_tts"


def test_request_validation_empty_message(client: TestClient) -> None:
    response = client.post(
        "/api/reply",
        json={"scenario_id": "cafe", "message": "   ", "history": [_opening("cafe")]},
    )
    assert response.status_code == 422


def test_pwa_shell_static_assets_and_routes(client: TestClient) -> None:
    index = client.get("/")
    assert index.status_code == 200
    assert "apple-mobile-web-app-capable" in index.text
    assert "manifest.webmanifest" in index.text
    assert "viewport-fit=cover" in index.text

    manifest = client.get("/manifest.webmanifest")
    assert manifest.status_code == 200
    payload = manifest.json()
    assert payload["display"] == "standalone"
    assert payload["start_url"] == "/"
    assert {icon["sizes"] for icon in payload["icons"]} >= {"192x192", "512x512"}
    for icon in payload["icons"]:
        assert (STATIC_DIR / icon["src"].removeprefix("/static/")).is_file()

    worker = client.get("/sw.js")
    assert worker.status_code == 200
    assert worker.headers["service-worker-allowed"] == "/"
    assert "javascript" in worker.headers["content-type"]
    assert "echocoach-shell" in worker.text

    for path in ["/history", "/profile"]:
        assert client.get(path).status_code == 200
    assert client.get("/api/openapi.json").status_code == 200
    assert client.get("/api/docs").status_code == 200
