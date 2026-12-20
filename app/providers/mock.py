from __future__ import annotations

from copy import deepcopy
from typing import Any

from app.config import Settings
from app.providers.base import ProviderError
from app.scenarios import MOCK_STEPS, MOCK_SUMMARIES
from app.schemas import ChatHistoryItem, CoachReply, Summary


def _normalise_answer(text: str) -> str:
    return " ".join(
        text.strip().lower().replace("’", "'").replace("‘", "'").split()
    ).rstrip(".!? ")


class MockProvider:
    """Zero-key deterministic mode used for UI development and live demos."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.name = "demo-rules"

    def reply(
        self,
        scenario: dict[str, Any],
        message: str,
        history: list[ChatHistoryItem],
    ) -> CoachReply:
        turn_no = sum(1 for item in history if item.role == "user") + 1
        steps = MOCK_STEPS[scenario["id"]]
        step = deepcopy(steps[min(turn_no - 1, len(steps) - 1)])
        sample_answer = step.pop("sample_answer")
        is_sample = _normalise_answer(message) == _normalise_answer(sample_answer)

        if not is_sample:
            # Free typing is supported in the demo shell, but the deterministic
            # provider must not pretend that it evaluated arbitrary content.
            step["correction"] = None
            step["praise"] = "谢谢你的回答，我听到了你的想法。配置真实 AI 后，这里会针对你的原话给出反馈。"

        reply = CoachReply.model_validate(step)
        is_final = turn_no >= self.settings.max_turns
        reply.closing = is_final
        if is_final:
            reply.next_goal = ""
        return reply

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        raise ProviderError(
            "当前是演示模式，不调用语音识别。配置 AI Key 后即可直接说话。",
            code="demo_no_asr",
            status_code=409,
            retryable=False,
        )

    def synthesize(self, text: str) -> tuple[bytes, str]:
        raise ProviderError(
            "当前是演示模式，语音来自预置音频。配置 AI Key 后会实时合成。",
            code="demo_no_tts",
            status_code=409,
            retryable=False,
        )

    def summarize(
        self,
        scenario: dict[str, Any],
        history: list[ChatHistoryItem],
    ) -> Summary:
        return Summary.model_validate(deepcopy(MOCK_SUMMARIES[scenario["id"]]))

