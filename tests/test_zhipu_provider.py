from __future__ import annotations

import json

import httpx
import pytest

from app.config import Settings
from app.providers.base import ProviderError
from app.providers.zhipu import ZhipuProvider
from app.scenarios import MOCK_STEPS, MOCK_SUMMARIES, get_scenario
from app.schemas import ChatHistoryItem
from app.service import CoachService


def _settings(**overrides) -> Settings:
    kwargs = dict(
        echo_mode="auto",
        zhipu_api_key="sk-zhipu-test",
        zhipu_base_url="https://api.bigmodel.test/api/paas/v4",
    )
    kwargs.update(overrides)
    return Settings(**kwargs)


def _chat_response(content: str) -> httpx.Response:
    return httpx.Response(
        200,
        json={"choices": [{"message": {"role": "assistant", "content": content}}]},
    )


def _provider(handler) -> tuple[ZhipuProvider, list[httpx.Request]]:
    calls: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return handler(request)

    client = httpx.Client(transport=httpx.MockTransport(wrapped))
    return ZhipuProvider(_settings(), client=client), calls


def test_glm_free_is_default_when_zhipu_key_present_and_speech_is_optional() -> None:
    settings = _settings()
    assert settings.is_live is True
    assert settings.llm_backend == "zhipu"
    assert settings.llm_model_label == "glm-4.7-flash"
    assert settings.speech_live is False
    assert settings.provider_label == "Zhipu GLM"
    # Only a SiliconFlow key still chooses the old complete voice provider.
    sf_only = Settings(echo_mode="auto", siliconflow_api_key="sk-sf")
    assert sf_only.llm_backend == "siliconflow"
    assert sf_only.speech_live is True
    assert _settings(echo_mode="demo").llm_backend == "mock"


def test_zhipu_reply_contract_disables_thinking_and_grounds_correction() -> None:
    scenario = get_scenario("interview")
    assert scenario is not None
    payload = dict(MOCK_STEPS["interview"][0])
    sample = payload.pop("sample_answer")
    history = [ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])]

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/paas/v4/chat/completions"
        assert request.headers["authorization"] == "Bearer sk-zhipu-test"
        body = json.loads(request.content)
        assert body["model"] == "glm-4.7-flash"
        assert body["stream"] is False
        assert body["response_format"] == {"type": "json_object"}
        assert body["thinking"] == {"type": "disabled"}
        assert body["messages"][0]["role"] == "system"
        assert body["messages"][1] == {
            "role": "assistant",
            "content": scenario["opening"]["reply_en"],
        }
        assert body["messages"][-1] == {"role": "user", "content": sample}
        return _chat_response(json.dumps(payload, ensure_ascii=False))

    provider, calls = _provider(handler)
    reply = provider.reply(scenario, sample, history)
    assert len(calls) == 1
    assert reply.reply_en == payload["reply_en"]
    assert reply.correction is not None
    assert reply.correction.original == "one year experience"
    assert reply.closing is False


def test_zhipu_retry_bad_json_once_and_drop_unverifiable_correction() -> None:
    scenario = get_scenario("cafe")
    assert scenario is not None
    payload = dict(MOCK_STEPS["cafe"][0])
    sample = payload.pop("sample_answer")
    attempts = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        if attempts["count"] == 1:
            return _chat_response("not json")
        body = json.loads(request.content)
        assert body["messages"][-2]["content"] == "not json"
        assert "valid JSON" in body["messages"][-1]["content"]
        return _chat_response(json.dumps(payload, ensure_ascii=False))

    provider, calls = _provider(handler)
    reply = provider.reply(scenario, sample, [])
    assert attempts["count"] == 2 and len(calls) == 2
    assert reply.reply_en == payload["reply_en"]


def test_zhipu_final_turn_and_summary_ordering() -> None:
    scenario = get_scenario("hotel")
    assert scenario is not None
    final_payload = {
        "reply_en": "Thank you. That gives me a clear picture.",
        "reply_zh": "谢谢，你让我清楚了。",
        "correction": {
            "type": "grammar",
            "original": "a phrase not in the answer",
            "better": "a correction",
            "reason": "测试。",
        },
        "praise": "表达清楚。",
        "next_goal": "should be cleared",
        "closing": False,
    }
    summary_payload = json.loads(json.dumps(MOCK_SUMMARIES["hotel"]))
    summary_payload["scores"] = [
        summary_payload["scores"][2],
        summary_payload["scores"][0],
        summary_payload["scores"][1],
    ]
    responses = [json.dumps(final_payload), json.dumps(summary_payload, ensure_ascii=False)]
    provider, _ = _provider(lambda request: _chat_response(responses.pop(0)))
    history: list[ChatHistoryItem] = [
        ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])
    ]
    for i in range(3):
        history.extend(
            [ChatHistoryItem(role="user", content=f"Answer {i}"), ChatHistoryItem(role="coach", content=f"Coach {i}")]
        )
    reply = provider.reply(scenario, "My final answer", history)
    assert reply.closing is True
    assert reply.next_goal == ""
    assert reply.correction is None
    summary = provider.summarize(scenario, history)
    assert [score.key for score in summary.scores] == ["completeness", "accuracy", "range"]


@pytest.mark.parametrize(
    ("status", "body", "code"),
    [
        (401, {"error": {"message": "bad token"}}, "provider_auth"),
        (429, {"error": {"code": "1302", "message": "rate limit"}}, "provider_rate_limit"),
        (404, {"error": {"message": "model not found"}}, "provider_bad_request"),
    ],
)
def test_zhipu_status_mapping(status: int, body: dict, code: str) -> None:
    provider, _ = _provider(lambda request: httpx.Response(status, json=body))
    scenario = get_scenario("cafe")
    assert scenario is not None
    with pytest.raises(ProviderError) as exc_info:
        provider.reply(scenario, "Hello", [])
    assert exc_info.value.code == code


def test_service_health_and_no_speech_fallbacks_with_free_llm() -> None:
    settings = _settings()
    scenario = get_scenario("cafe")
    assert scenario is not None
    payload = dict(MOCK_STEPS["cafe"][0])
    sample = payload.pop("sample_answer")
    provider, _ = _provider(lambda request: _chat_response(json.dumps(payload, ensure_ascii=False)))
    service = CoachService(settings, provider=provider)
    health = service.health()
    assert health.mode == "live"
    assert health.provider == "Zhipu GLM"
    assert health.model == "glm-4.7-flash"
    assert health.voice == "browser-tts"
    assert health.features == {"llm": "live", "asr": "unavailable", "tts": "browser"}
    assert "GLM-4.7-Flash" in health.notice
    assert service.scenarios()[0].get("demo_steps") == []
    reply = service.reply(
        type("Req", (), {"scenario_id": "cafe", "message": sample, "history": []})()
    )
    assert reply.audio is None
    assert reply.mode == "live"
    assert reply.notice is None
    with pytest.raises(ProviderError) as asr_exc:
        service.transcribe(b"audio", "a.wav", "audio/wav")
    assert asr_exc.value.code == "asr_unavailable"
    with pytest.raises(ProviderError) as tts_exc:
        service.speak(type("Req", (), {"text": "hello"})())
    assert tts_exc.value.code == "tts_browser"


def test_service_reports_both_free_llm_and_voice_when_both_keys_exist() -> None:
    settings = Settings(
        echo_mode="auto",
        zhipu_api_key="sk-zhipu-test",
        siliconflow_api_key="sk-sf-test",
    )
    service = CoachService(settings)
    health = service.health()
    assert health.provider == "Zhipu GLM + SiliconFlow Voice"
    assert health.features == {"llm": "live", "asr": "live", "tts": "live"}
    assert health.voice == settings.tts_voice
    assert service.speech_provider is not None
