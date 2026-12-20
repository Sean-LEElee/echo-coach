from __future__ import annotations

import base64
import logging
from typing import Any

from app.config import Settings
from app.providers.base import ProviderError
from app.providers.local_whisper import LocalWhisperProvider
from app.providers.mock import MockProvider
from app.providers.siliconflow import SiliconFlowProvider
from app.providers.zhipu import ZhipuProvider
from app.schemas import (
    AudioPayload,
    ChatHistoryItem,
    HealthResponse,
    ReplyRequest,
    ReplyResponse,
    SpeakRequest,
    SpeakResponse,
    SummaryRequest,
    SummaryResponse,
    TranscriptResponse,
)
from app.scenarios import get_scenario, list_public_scenarios

logger = logging.getLogger(__name__)


class CoachService:
    def __init__(
        self,
        settings: Settings,
        provider: Any | None = None,
    ) -> None:
        self.settings = settings
        self.asr_provider: Any | None = None
        self.tts_provider: Any | None = None
        self.asr_setup_error: str | None = None
        if provider is not None:
            self.provider = provider
            if settings.speech_live:
                self.asr_provider = provider
                self.tts_provider = provider
            elif settings.local_asr_enabled:
                self._configure_local_asr()
        elif settings.llm_backend == "zhipu":
            self.provider = ZhipuProvider(settings)
            if settings.speech_live:
                speech = SiliconFlowProvider(settings)
                self.asr_provider = speech
                self.tts_provider = speech
            elif settings.local_asr_enabled:
                self._configure_local_asr()
        elif settings.llm_backend == "siliconflow":
            self.provider = SiliconFlowProvider(settings)
            self.asr_provider = self.provider
            self.tts_provider = self.provider
        else:
            self.provider = MockProvider(settings)

    def _configure_local_asr(self) -> None:
        try:
            self.asr_provider = LocalWhisperProvider(self.settings)
        except ProviderError as exc:
            # A missing/corrupt model must not prevent text-only practice.
            self.asr_setup_error = str(exc)
            logger.warning("Local ASR unavailable: %s", exc)
            self.asr_provider = None

    @property
    def speech_provider(self) -> Any | None:
        """Backward-compatible name for the neural TTS provider."""

        return self.tts_provider

    @property
    def mode(self) -> str:
        return self.settings.effective_mode

    @property
    def provider_label(self) -> str:
        return self.settings.provider_label

    def health(self) -> HealthResponse:
        live = self.mode == "live"
        if not live:
            features = {"llm": "demo", "asr": "demo", "tts": "demo"}
            notice = "当前是零 Key 演示模式：使用预置对话和预置音频，未调用任何 AI 服务。"
            voice = "local-preview"
        else:
            features = {
                "llm": "live",
                "asr": "live" if self.asr_provider is not None else "unavailable",
                "tts": "live" if self.tts_provider is not None else "browser",
            }
            voice = self.settings.tts_voice if self.tts_provider is not None else "browser-tts"
            if self.tts_provider is not None:
                if self.settings.llm_backend == "zhipu":
                    notice = "已接入免费模型智谱 GLM-4.7-Flash；语音识别与朗读由 SiliconFlow 提供。"
                else:
                    notice = "实时 AI 已连接，将调用 SiliconFlow 的文本、语音识别和语音合成服务。"
            elif self.asr_provider is not None:
                notice = (
                    "已接入智谱 GLM-4.7-Flash 与本地 Whisper 麦克风识别（录音只在本机转写）；"
                    "语音朗读使用浏览器英文语音，未配置硅基语音合成。"
                )
            else:
                notice = (
                    "已接入免费模型智谱 GLM-4.7-Flash：对话与复盘是真实 AI，语音朗读使用浏览器英文语音；"
                    "暂未配置语音识别，可用文字回答（配置 LOCAL_WHISPER_MODEL_PATH 或 SILICONFLOW_API_KEY 可开启语音输入）。"
                )
                if self.asr_setup_error:
                    notice += f" 语音识别加载失败：{self.asr_setup_error}"
        return HealthResponse(
            app=self.settings.app_name,
            version=self.settings.app_version,
            mode="live" if live else "demo",
            provider=self.provider_label,
            model=self.settings.llm_model_label if live else "scripted-demo",
            voice=voice,
            features=features,
            notice=notice,
        )

    def scenarios(self) -> list[dict[str, Any]]:
        return list_public_scenarios(demo=self.mode == "demo")

    def _require_scenario(self, scenario_id: str) -> dict[str, Any]:
        scenario = get_scenario(scenario_id)
        if scenario is None:
            raise ProviderError(
                "没有找到这个练习场景。",
                code="scenario_not_found",
                status_code=404,
                retryable=False,
            )
        return scenario

    @staticmethod
    def _audio_from_live_bytes(audio: bytes, mime: str) -> AudioPayload:
        encoded = base64.b64encode(audio).decode("ascii")
        return AudioPayload(
            src=f"data:{mime};base64,{encoded}",
            mime=mime,
            source="provider",
        )

    def reply(self, request: ReplyRequest) -> ReplyResponse:
        scenario = self._require_scenario(request.scenario_id)
        user_turns = sum(1 for item in request.history if item.role == "user")
        turn_no = user_turns + 1
        if turn_no > self.settings.max_turns:
            raise ProviderError(
                "这个场景的练习已经完成了，去查看练习复盘吧。",
                code="session_complete",
                status_code=409,
                retryable=False,
            )

        result = self.provider.reply(scenario, request.message, request.history)
        audio: AudioPayload | None = None
        notice: str | None = None

        if self.mode == "demo":
            audio = AudioPayload(
                src=f"/static/audio/mock/{scenario['id']}-{turn_no}.mp3",
                mime="audio/mpeg",
                source="mock",
            )
        elif self.tts_provider is not None:
            try:
                tts_bytes, mime = self.tts_provider.synthesize(result.reply_en)
                audio = self._audio_from_live_bytes(tts_bytes, mime)
            except ProviderError as exc:
                # Losing audio must not throw away a successful coaching turn.
                logger.warning("TTS failed after reply was generated: %s", exc.code)
                notice = "语音播报暂时不可用，文字回复已经生成，可以继续练习。"

        return ReplyResponse(
            **result.model_dump(),
            audio=audio,
            provider=self.provider_label,
            mode="live" if self.mode == "live" else "demo",
            notice=notice,
        )

    def transcribe(
        self, audio: bytes, filename: str, content_type: str
    ) -> TranscriptResponse:
        if self.mode != "live":
            raise ProviderError(
                "当前是演示模式，不调用语音识别。配置 AI Key 后即可直接说话。",
                code="demo_no_asr",
                status_code=409,
                retryable=False,
            )
        if self.asr_provider is None:
            raise ProviderError(
                "当前还没有可用的语音识别。请继续用文字回答；配置 LOCAL_WHISPER_MODEL_PATH 或 SILICONFLOW_API_KEY 后可开启语音输入。",
                code="asr_unavailable",
                status_code=409,
                retryable=False,
            )
        text = self.asr_provider.transcribe(audio, filename, content_type)
        return TranscriptResponse(
            text=text, provider=self.provider_label, mode="live"
        )

    def speak(self, request: SpeakRequest) -> SpeakResponse:
        if self.mode != "live":
            raise ProviderError(
                "当前是演示模式，语音来自预置音频。",
                code="demo_no_tts",
                status_code=409,
                retryable=False,
            )
        if self.tts_provider is None:
            raise ProviderError(
                "当前使用浏览器朗读，不需要调用语音合成服务。",
                code="tts_browser",
                status_code=409,
                retryable=False,
            )
        audio_bytes, mime = self.tts_provider.synthesize(request.text)
        return SpeakResponse(audio=self._audio_from_live_bytes(audio_bytes, mime))

    def summarize(self, request: SummaryRequest) -> SummaryResponse:
        scenario = self._require_scenario(request.scenario_id)
        user_turns = sum(1 for item in request.history if item.role == "user")
        if user_turns < 1:
            raise ProviderError(
                "至少完成一轮回答后才能生成复盘。",
                code="summary_too_early",
                status_code=409,
                retryable=False,
            )
        summary = self.provider.summarize(scenario, request.history)
        overall = int(round(sum(item.score for item in summary.scores) / len(summary.scores)))
        return SummaryResponse(
            scenario_id=scenario["id"],
            headline=summary.headline,
            overview=summary.overview,
            overall=overall,
            scores=summary.scores,
            strengths=summary.strengths,
            improvements=summary.improvements,
            next_steps=summary.next_steps,
            provider=self.provider_label,
            mode="live" if self.mode == "live" else "demo",
        )
