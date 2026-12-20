from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


ROOT_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = ROOT_DIR / "static"

load_dotenv(ROOT_DIR / ".env", override=False)


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Runtime configuration.

    The default is the zero-key demo mode. Setting a SiliconFlow key switches
    the complete voice loop to live AI when ECHO_MODE=auto.
    """

    app_name: str = "EchoCoach"
    app_version: str = "0.3.1"
    echo_mode: str = "auto"
    provider: str = "siliconflow"
    llm_provider: str = "auto"
    zhipu_api_key: str = ""
    zhipu_base_url: str = "https://open.bigmodel.cn/api/paas/v4"
    zhipu_model: str = "glm-4.7-flash"
    local_whisper_model_path: str = ""
    local_whisper_device: str = "cpu"
    local_whisper_compute_type: str = "int8"
    local_whisper_threads: int = 8
    siliconflow_api_key: str = ""
    siliconflow_base_url: str = "https://api.siliconflow.cn/v1"
    llm_model: str = "Qwen/Qwen3.5-27B"
    asr_model: str = "Qwen/Qwen3-ASR-1.7B"
    asr_fallback_model: str = "FunAudioLLM/SenseVoiceSmall"
    tts_model: str = "FunAudioLLM/CosyVoice2-0.5B"
    tts_voice: str = "FunAudioLLM/CosyVoice2-0.5B:anna"
    tts_format: str = "mp3"
    llm_temperature: float = 0.45
    max_upload_mb: int = 10
    max_turns: int = 4
    max_history_messages: int = 16
    enable_thinking: bool = False
    provider_timeout_seconds: float = 60.0
    audio_tmp_dir: str = ""

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            app_name=os.getenv("APP_NAME", "EchoCoach"),
            app_version=os.getenv("APP_VERSION", "0.3.1"),
            echo_mode=os.getenv("ECHO_MODE", "auto").strip().lower(),
            provider=os.getenv("AI_PROVIDER", "siliconflow").strip().lower(),
            llm_provider=os.getenv("LLM_PROVIDER", "auto").strip().lower(),
            zhipu_api_key=os.getenv("ZHIPU_API_KEY", "").strip(),
            zhipu_base_url=os.getenv(
                "ZHIPU_BASE_URL", "https://open.bigmodel.cn/api/paas/v4"
            ).rstrip("/"),
            zhipu_model=os.getenv("ZHIPU_MODEL", "glm-4.7-flash").strip(),
            local_whisper_model_path=os.getenv("LOCAL_WHISPER_MODEL_PATH", "").strip(),
            local_whisper_device=os.getenv("LOCAL_WHISPER_DEVICE", "cpu").strip(),
            local_whisper_compute_type=os.getenv("LOCAL_WHISPER_COMPUTE_TYPE", "int8").strip(),
            local_whisper_threads=int(os.getenv("LOCAL_WHISPER_THREADS", "8")),
            siliconflow_api_key=os.getenv("SILICONFLOW_API_KEY", "").strip(),
            siliconflow_base_url=os.getenv(
                "SILICONFLOW_BASE_URL", "https://api.siliconflow.cn/v1"
            ).rstrip("/"),
            llm_model=os.getenv("LLM_MODEL", "Qwen/Qwen3.5-27B").strip(),
            asr_model=os.getenv("ASR_MODEL", "Qwen/Qwen3-ASR-1.7B").strip(),
            asr_fallback_model=os.getenv(
                "ASR_FALLBACK_MODEL", "FunAudioLLM/SenseVoiceSmall"
            ).strip(),
            tts_model=os.getenv(
                "TTS_MODEL", "FunAudioLLM/CosyVoice2-0.5B"
            ).strip(),
            tts_voice=os.getenv(
                "TTS_VOICE", "FunAudioLLM/CosyVoice2-0.5B:anna"
            ).strip(),
            tts_format=os.getenv("TTS_FORMAT", "mp3").strip().lower(),
            llm_temperature=float(os.getenv("LLM_TEMPERATURE", "0.45")),
            max_upload_mb=int(os.getenv("MAX_UPLOAD_MB", "10")),
            max_turns=int(os.getenv("MAX_TURNS", "4")),
            max_history_messages=int(os.getenv("MAX_HISTORY_MESSAGES", "16")),
            enable_thinking=_env_bool("LLM_ENABLE_THINKING", False),
            provider_timeout_seconds=float(
                os.getenv("PROVIDER_TIMEOUT_SECONDS", "60")
            ),
            audio_tmp_dir=os.getenv("ECHO_AUDIO_TMP_DIR", "").strip(),
        )

    @property
    def llm_backend(self) -> str:
        """Which real LLM to use (or 'mock'). Auto prefers the free GLM model."""

        if self.echo_mode in {"demo", "mock", "offline"}:
            return "mock"
        preference = self.llm_provider or "auto"
        if preference in {"zhipu", "bigmodel", "glm"} and self.zhipu_api_key:
            return "zhipu"
        if preference == "siliconflow" and self.siliconflow_api_key:
            return "siliconflow"
        if self.zhipu_api_key:
            return "zhipu"
        if self.siliconflow_api_key:
            return "siliconflow"
        return "mock"

    @property
    def speech_live(self) -> bool:
        """SiliconFlow is optional: it currently supplies ASR + neural TTS."""

        if self.echo_mode in {"demo", "mock", "offline"}:
            return False
        return bool(self.siliconflow_api_key)

    @property
    def local_asr_enabled(self) -> bool:
        if self.echo_mode in {"demo", "mock", "offline"}:
            return False
        return bool(self.local_whisper_model_path)

    @property
    def is_live(self) -> bool:
        return self.llm_backend != "mock" or self.speech_live

    @property
    def effective_mode(self) -> str:
        return "live" if self.is_live else "demo"

    @property
    def provider_label(self) -> str:
        if not self.is_live:
            return "demo-rules"
        if self.llm_backend == "zhipu":
            return "Zhipu GLM + SiliconFlow Voice" if self.speech_live else "Zhipu GLM"
        if self.llm_backend == "siliconflow":
            return "SiliconFlow"
        return "demo-rules"

    @property
    def llm_model_label(self) -> str:
        if self.llm_backend == "zhipu":
            return self.zhipu_model
        if self.llm_backend == "siliconflow":
            return self.llm_model
        return "scripted-demo"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


def get_settings() -> Settings:
    return Settings.from_env()
