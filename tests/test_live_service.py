from __future__ import annotations

import base64

from fastapi.testclient import TestClient
import pytest

from app.config import Settings
from app.main import create_app
from app.providers.base import ProviderError
from app.schemas import (
    ChatHistoryItem,
    CoachReply,
    Correction,
    ScoreItem,
    Summary,
)


class FakeLiveProvider:
    name = "FakeLive"

    def __init__(self) -> None:
        self.calls: list[tuple] = []
        self.tts_should_fail = False

    def reply(self, scenario, message, history) -> CoachReply:
        self.calls.append(("reply", scenario["id"], message, len(history)))
        return CoachReply(
            reply_en="That sounds clear. What did you enjoy most about it?",
            reply_zh="听起来很清楚。你最喜欢它的哪一点？",
            correction=Correction(
                type="grammar",
                original="I build",
                better="I built",
                reason="描述已经完成的事用过去式。",
            ),
            praise="你给出了具体例子。",
            next_goal="补充一个结果",
            closing=False,
        )

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        self.calls.append(("transcribe", audio, filename, content_type))
        return "I build a small tool."

    def synthesize(self, text: str) -> tuple[bytes, str]:
        self.calls.append(("synthesize", text))
        if self.tts_should_fail:
            raise ProviderError("tts down", code="tts_down")
        return b"ID3-fake-audio", "audio/mpeg"

    def summarize(self, scenario, history) -> Summary:
        self.calls.append(("summary", scenario["id"], len(history)))
        return Summary(
            headline="表达清楚，继续补充细节",
            overview="这是一段测试复盘。",
            scores=[
                ScoreItem(key="completeness", label="内容完整", score=81, note="完整。"),
                ScoreItem(key="accuracy", label="表达准确", score=72, note="准确。"),
                ScoreItem(key="range", label="句式丰富", score=77, note="丰富。"),
            ],
            strengths=["有具体例子。", "语气自然。"],
            improvements=[
                {
                    "title": "用过去式",
                    "original": "I build",
                    "better": "I built",
                    "reason": "描述已完成的事用过去式。",
                }
            ],
            next_steps=["再练一次项目介绍。"],
        )


@pytest.fixture()
def live_settings() -> Settings:
    return Settings(echo_mode="auto", siliconflow_api_key="sk-test")


def test_live_mode_wires_reply_transcribe_speak_and_summary(live_settings: Settings) -> None:
    provider = FakeLiveProvider()
    client = TestClient(create_app(live_settings, provider=provider))

    health = client.get("/api/health").json()
    assert health["mode"] == "live"
    assert health["features"] == {"llm": "live", "asr": "live", "tts": "live"}

    scenarios = client.get("/api/scenarios").json()["scenarios"]
    assert all(item["demo_steps"] == [] for item in scenarios)
    assert all(item["opening_audio_url"] is None for item in scenarios)

    history = [{"role": "coach", "content": scenarios[0]["opening"]["reply_en"]}]
    response = client.post(
        "/api/reply",
        json={"scenario_id": "interview", "message": "I build a tool.", "history": history},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["mode"] == "live"
    assert body["provider"] == "SiliconFlow"
    assert body["audio"]["source"] == "provider"
    assert body["audio"]["mime"] == "audio/mpeg"
    prefix = "data:audio/mpeg;base64,"
    assert body["audio"]["src"].startswith(prefix)
    assert base64.b64decode(body["audio"]["src"][len(prefix) :]) == b"ID3-fake-audio"
    assert body["correction"]["original"] == "I build"
    assert provider.calls[0][0] == "reply"
    assert provider.calls[1] == ("synthesize", body["reply_en"])

    audio = b"fake-mp4-bytes"
    transcribed = client.post(
        "/api/transcribe",
        content=audio,
        headers={"Content-Type": "audio/mp4", "X-Audio-Filename": "answer.m4a"},
    )
    assert transcribed.status_code == 200, transcribed.text
    assert transcribed.json()["text"] == "I build a small tool."
    assert provider.calls[-1] == ("transcribe", audio, "answer.m4a", "audio/mp4")

    spoken = client.post("/api/speak", json={"text": "Hello there"})
    assert spoken.status_code == 200
    assert spoken.json()["audio"]["src"].startswith(prefix)
    assert provider.calls[-1] == ("synthesize", "Hello there")

    summary = client.post(
        "/api/summary",
        json={
            "scenario_id": "interview",
            "history": history
            + [
                {"role": "user", "content": "I build a tool."},
                {"role": "coach", "content": body["reply_en"]},
            ],
        },
    )
    assert summary.status_code == 200, summary.text
    review = summary.json()
    assert review["mode"] == "live"
    assert review["overall"] == 77  # round((81 + 72 + 77) / 3)
    assert [item["key"] for item in review["scores"]] == [
        "completeness",
        "accuracy",
        "range",
    ]


def test_text_reply_survives_a_tts_failure(live_settings: Settings) -> None:
    provider = FakeLiveProvider()
    provider.tts_should_fail = True
    client = TestClient(create_app(live_settings, provider=provider))
    response = client.post(
        "/api/reply",
        json={"scenario_id": "interview", "message": "I build a tool.", "history": []},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["reply_en"].startswith("That sounds clear")
    assert body["audio"] is None
    assert "语音播报暂时不可用" in body["notice"]


def test_echo_mode_demo_overrides_a_present_key() -> None:
    settings = Settings(echo_mode="demo", siliconflow_api_key="sk-test")
    assert not settings.is_live
    client = TestClient(create_app(settings, provider=FakeLiveProvider()))
    assert client.get("/api/health").json()["mode"] == "demo"
    assert client.get("/api/scenarios").json()["scenarios"][0]["demo_steps"]


def test_live_audio_size_limit_is_enforced() -> None:
    settings = Settings(echo_mode="auto", siliconflow_api_key="sk-test", max_upload_mb=0)
    client = TestClient(create_app(settings, provider=FakeLiveProvider()))
    response = client.post(
        "/api/transcribe",
        content=b"a",
        headers={"Content-Type": "audio/mp4", "X-Audio-Filename": "answer.m4a"},
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "audio_too_large"
