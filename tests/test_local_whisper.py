from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.config import Settings
from app.providers.base import ProviderError
from app.providers.local_whisper import LocalWhisperProvider
from app.providers.siliconflow import SiliconFlowProvider
from app.service import CoachService


def _settings(tmp_path, **overrides) -> Settings:
    kwargs = dict(
        echo_mode="auto",
        zhipu_api_key="sk-zhipu-local-test",
        local_whisper_model_path=str(tmp_path),
        local_whisper_threads=2,
    )
    kwargs.update(overrides)
    return Settings(**kwargs)


def _install_fake_whisper(monkeypatch):
    faster_whisper = pytest.importorskip("faster_whisper")
    captured = {"load": None, "transcribe": None}

    class FakeModel:
        def __init__(self, model_path, **kwargs):
            captured["load"] = {"path": model_path, "kwargs": kwargs}

        def transcribe(self, path, **kwargs):
            captured["transcribe"] = {"path": path, "kwargs": kwargs, "exists": __import__("os").path.exists(path)}
            return iter(
                [
                    SimpleNamespace(text="  I would like a latte. "),
                    SimpleNamespace(text=" With oat milk, please. "),
                ]
            ), SimpleNamespace()

    monkeypatch.setattr(faster_whisper, "WhisperModel", FakeModel)
    monkeypatch.setattr(SiliconFlowProvider, "_to_wav", lambda self, audio, filename: b"RIFF-test-wav")
    return captured


def test_local_whisper_transcribes_through_temp_wav_and_cleans_up(monkeypatch, tmp_path) -> None:
    captured = _install_fake_whisper(monkeypatch)
    provider = LocalWhisperProvider(_settings(tmp_path))
    text = provider.transcribe(b"audio bytes", "answer.m4a", "audio/mp4")
    assert text == "I would like a latte. With oat milk, please."
    assert captured["load"]["path"] == str(tmp_path)
    assert captured["load"]["kwargs"]["device"] == "cpu"
    assert captured["load"]["kwargs"]["compute_type"] == "int8"
    assert captured["transcribe"]["exists"] is True
    assert captured["transcribe"]["path"].endswith("input.wav")
    assert captured["transcribe"]["kwargs"]["language"] == "en"
    assert captured["transcribe"]["kwargs"]["vad_filter"] is False
    assert not __import__("os").path.exists(captured["transcribe"]["path"])


def test_local_whisper_missing_model_gives_actionable_error(tmp_path) -> None:
    settings = _settings(tmp_path / "does-not-exist")
    with pytest.raises(ProviderError) as exc_info:
        LocalWhisperProvider(settings)
    assert exc_info.value.code == "asr_local_model_missing"
    assert "setup_local_asr" in str(exc_info.value)
    assert settings.local_asr_enabled is True
    assert _settings(tmp_path, echo_mode="demo").local_asr_enabled is False


def test_health_with_local_asr_and_browser_tts(monkeypatch, tmp_path) -> None:
    _install_fake_whisper(monkeypatch)
    service = CoachService(_settings(tmp_path))
    health = service.health()
    assert health.mode == "live"
    assert health.provider == "Zhipu GLM"
    assert health.features == {"llm": "live", "asr": "live", "tts": "browser"}
    assert health.voice == "browser-tts"
    assert "本地 Whisper" in health.notice
    assert isinstance(service.asr_provider, LocalWhisperProvider)
    assert service.tts_provider is None
    assert service.speech_provider is None
    with pytest.raises(ProviderError) as exc_info:
        service.speak(SimpleNamespace(text="Hello"))
    assert exc_info.value.code == "tts_browser"
    result = service.transcribe(b"audio", "answer.wav", "audio/wav")
    assert result.text == "I would like a latte. With oat milk, please."


def test_local_asr_load_failure_falls_back_to_text_without_breaking_service(monkeypatch, tmp_path) -> None:
    # Do not install the fake WhisperModel here: a missing directory is enough.
    settings = _settings(tmp_path / "missing-model")
    service = CoachService(settings)
    health = service.health()
    assert health.mode == "live"
    assert health.features == {"llm": "live", "asr": "unavailable", "tts": "browser"}
    assert service.asr_provider is None
    assert "setup_local_asr" in (service.asr_setup_error or "")
    assert "语音识别加载失败" in health.notice
