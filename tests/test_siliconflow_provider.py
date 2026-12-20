from __future__ import annotations

import json

import httpx
import pytest
from pydantic import ValidationError

from app.config import Settings
from app.config import STATIC_DIR
from app.providers.base import ProviderError
from app.providers.siliconflow import SiliconFlowProvider, extract_json_object
from app.scenarios import MOCK_STEPS, MOCK_SUMMARIES, get_scenario
from app.schemas import ChatHistoryItem


def _settings() -> Settings:
    return Settings(
        echo_mode="auto",
        siliconflow_api_key="sk-unit-test",
        siliconflow_base_url="https://api.siliconflow.test/v1",
    )


def _chat_response(content: str) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "id": "chatcmpl-test",
            "choices": [{"message": {"role": "assistant", "content": content}}],
        },
    )


def _provider_with(handler) -> tuple[SiliconFlowProvider, list[httpx.Request]]:
    calls: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return handler(request)

    client = httpx.Client(transport=httpx.MockTransport(wrapped))
    return SiliconFlowProvider(_settings(), client=client), calls


def test_extract_json_object_handles_fences_and_prose() -> None:
    assert extract_json_object('{"a": 1}') == {"a": 1}
    assert extract_json_object('```json\n{"a": 2}\n```') == {"a": 2}
    assert extract_json_object('Here you go:\n{"a": 3}\nThanks') == {"a": 3}
    with pytest.raises(ValueError):
        extract_json_object("not json at all")
    with pytest.raises(ValueError):
        extract_json_object("[1, 2, 3]")


def test_reply_uses_chat_contract_structured_output_and_sanitizes_quote() -> None:
    scenario = get_scenario("interview")
    assert scenario is not None
    model_payload = dict(MOCK_STEPS["interview"][0])
    model_payload.pop("sample_answer")
    message = MOCK_STEPS["interview"][0]["sample_answer"]
    history = [ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])]

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer sk-unit-test"
        body = json.loads(request.content)
        assert body["model"] == "Qwen/Qwen3.5-27B"
        assert body["stream"] is False
        assert body["enable_thinking"] is False
        assert body["response_format"] == {"type": "json_object"}
        assert body["messages"][0]["role"] == "system"
        assert body["messages"][1] == {
            "role": "assistant",
            "content": scenario["opening"]["reply_en"],
        }
        assert body["messages"][-1] == {"role": "user", "content": message}
        return _chat_response(json.dumps(model_payload, ensure_ascii=False))

    provider, calls = _provider_with(handler)
    reply = provider.reply(scenario, message, history)
    assert len(calls) == 1
    assert reply.reply_en == model_payload["reply_en"]
    assert reply.correction is not None
    assert reply.correction.original == "one year experience"
    assert reply.closing is False
    assert reply.next_goal == model_payload["next_goal"]


def test_reply_sets_final_turn_and_drops_unverifiable_correction() -> None:
    scenario = get_scenario("interview")
    assert scenario is not None
    payload = {
        "reply_en": "Thank you, Chenyu. That gives me a clear picture.",
        "reply_zh": "谢谢你，辰宇。你让我清楚地了解了你的经历。",
        "correction": {
            "type": "grammar",
            "original": "a phrase that is not in the answer",
            "better": "a correction",
            "reason": "测试。",
        },
        "praise": "表达清楚。",
        "next_goal": "should be cleared",
        "closing": False,
    }
    history: list[ChatHistoryItem] = [
        ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])
    ]
    for i in range(3):
        history.extend(
            [
                ChatHistoryItem(role="user", content=f"Answer {i}"),
                ChatHistoryItem(role="coach", content=f"Coach {i}"),
            ]
        )
    provider, _ = _provider_with(lambda request: _chat_response(json.dumps(payload)))
    reply = provider.reply(scenario, "My final answer", history)
    assert reply.closing is True
    assert reply.next_goal == ""
    assert reply.correction is None


def test_model_output_retry_once_then_succeeds() -> None:
    scenario = get_scenario("cafe")
    assert scenario is not None
    payload = dict(MOCK_STEPS["cafe"][0])
    payload.pop("sample_answer")
    attempts = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        if attempts["count"] == 1:
            return _chat_response("This is not JSON.")
        body = json.loads(request.content)
        # system + auto-added opening + user, then assistant + corrective user
        assert len(body["messages"]) == 5
        assert body["messages"][-1]["role"] == "user"
        assert "valid JSON" in body["messages"][-1]["content"]
        assert body["messages"][-2]["content"] == "This is not JSON."
        return _chat_response(json.dumps(payload, ensure_ascii=False))

    provider, calls = _provider_with(handler)
    reply = provider.reply(
        scenario,
        payload_answer := "Hi, I'd like a medium size latte with oat milk, please.",
        [],
    )
    assert attempts["count"] == 2
    assert len(calls) == 2
    assert reply.reply_en == payload["reply_en"]
    assert payload_answer in MOCK_STEPS["cafe"][0]["sample_answer"]


def test_model_output_fails_cleanly_after_two_invalid_attempts() -> None:
    scenario = get_scenario("cafe")
    assert scenario is not None
    provider, calls = _provider_with(lambda request: _chat_response("{}"))
    with pytest.raises(ProviderError) as exc_info:
        provider.reply(scenario, "Hello", [])
    assert exc_info.value.code == "provider_invalid_output"
    assert exc_info.value.retryable is True
    assert len(calls) == 2


def test_summary_validates_and_orders_scores() -> None:
    scenario = get_scenario("hotel")
    assert scenario is not None
    payload = json.loads(json.dumps(MOCK_SUMMARIES["hotel"]))
    payload["scores"] = [payload["scores"][2], payload["scores"][0], payload["scores"][1]]

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert body["max_tokens"] == 1500
        assert "LEARNER:" in body["messages"][1]["content"]
        return _chat_response(json.dumps(payload, ensure_ascii=False))

    provider, _ = _provider_with(handler)
    summary = provider.summarize(
        scenario,
        [
            ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"]),
            ChatHistoryItem(role="user", content="I have a reservation."),
        ],
    )
    assert [item.key for item in summary.scores] == ["completeness", "accuracy", "range"]
    assert summary.headline == payload["headline"]


def test_tts_returns_binary_and_sends_voice_contract() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/audio/speech"
        body = json.loads(request.content)
        assert body["model"] == "FunAudioLLM/CosyVoice2-0.5B"
        assert body["voice"] == "FunAudioLLM/CosyVoice2-0.5B:anna"
        assert body["input"] == "Hello from EchoCoach."
        assert body["response_format"] == "mp3"
        return httpx.Response(
            200, content=b"ID3\x04\x00\x00audio-bytes", headers={"content-type": "audio/mpeg"}
        )

    provider, calls = _provider_with(handler)
    audio, mime = provider.synthesize("Hello from EchoCoach.")
    assert audio.startswith(b"ID3")
    assert mime == "audio/mpeg"
    assert len(calls) == 1


def test_asr_falls_back_to_second_model_when_primary_is_unknown(monkeypatch) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/audio/transcriptions"
        assert request.headers["authorization"] == "Bearer sk-unit-test"
        raw = request.content
        if b"Qwen/Qwen3-ASR-1.7B" in raw:
            return httpx.Response(400, json={"message": "Model not found"})
        if b"FunAudioLLM/SenseVoiceSmall" in raw:
            return httpx.Response(200, json={"text": "I built a small tool."})
        raise AssertionError("The model field was not present in the multipart request")

    provider, calls = _provider_with(handler)
    monkeypatch.setattr(provider, "_to_wav", lambda audio, filename: audio)
    text = provider.transcribe(b"fake-m4a", "answer.m4a", "audio/mp4")
    assert text == "I built a small tool."
    assert len(calls) == 2


def test_provider_auth_error_maps_to_a_safe_chinese_message() -> None:
    provider, _ = _provider_with(
        lambda request: httpx.Response(401, json={"message": "invalid api key sk-secret"})
    )
    with pytest.raises(ProviderError) as exc_info:
        provider.synthesize("Hello")
    assert exc_info.value.code == "provider_auth"
    assert exc_info.value.status_code == 502
    assert exc_info.value.retryable is False
    assert "sk-secret" not in exc_info.value.message
    assert "API Key" in exc_info.value.message


def test_provider_403_is_distinct_from_an_invalid_key() -> None:
    provider, _ = _provider_with(
        lambda request: httpx.Response(403, json={"message": "real-name verification required"})
    )
    with pytest.raises(ProviderError) as exc_info:
        provider.synthesize("Hello")
    assert exc_info.value.code == "provider_forbidden"
    assert exc_info.value.retryable is False
    assert "实名" in exc_info.value.message


def test_provider_network_error_is_retryable(monkeypatch) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timeout")

    provider, _ = _provider_with(handler)
    with pytest.raises(ProviderError) as exc_info:
        provider.synthesize("Hello")
    assert exc_info.value.code == "provider_timeout"
    assert exc_info.value.retryable is True


def test_ffmpeg_converts_recorded_mp3_to_mono_wav_for_asr() -> None:
    pytest.importorskip("imageio_ffmpeg")
    provider, _ = _provider_with(lambda request: httpx.Response(500))
    source = (STATIC_DIR / "audio" / "mock" / "cafe-0.mp3").read_bytes()
    wav = provider._to_wav(source, "answer.mp3")
    assert wav is not None
    assert wav[:4] == b"RIFF"
    assert wav[8:12] == b"WAVE"
    assert len(wav) > 10000


def test_ffmpeg_garbage_input_becomes_a_clean_audio_error() -> None:
    pytest.importorskip("imageio_ffmpeg")
    provider, _ = _provider_with(lambda request: httpx.Response(500))
    with pytest.raises(ProviderError) as exc_info:
        provider._to_wav(b"this is not an audio file", "answer.m4a")
    assert exc_info.value.code == "audio_conversion_failed"
    assert exc_info.value.status_code == 422
