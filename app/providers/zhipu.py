"""Zhipu BigModel provider for the free GLM-4.7-Flash text model.

Official docs (checked 2026-12-18):
- GLM-4.7-Flash: 200K context, JSON structured output, free input/output:
  https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash
- OpenAI-compatible endpoint: https://open.bigmodel.cn/api/paas/v4/chat/completions
- Thinking mode is enabled by default on GLM-4.7; this app disables it for
  low-latency conversational turns.

This is an LLM-only provider. Microphone ASR and neural TTS stay optional via
SiliconFlow; without them the app uses text input and browser speech synthesis.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Callable, TypeVar

import httpx
from pydantic import ValidationError

from app.config import Settings
from app.prompts import (
    build_reply_system_prompt,
    build_summary_system_prompt,
    transcript_for_prompt,
)
from app.providers.base import ProviderError
from app.providers.siliconflow import extract_json_object
from app.schemas import ChatHistoryItem, CoachReply, Summary

logger = logging.getLogger(__name__)
T = TypeVar("T")


class ZhipuProvider:
    """Real, zero-cost LLM adapter for GLM-4.7-Flash."""

    name = "Zhipu GLM"

    def __init__(self, settings: Settings, client: httpx.Client | None = None) -> None:
        self.settings = settings
        self._client = client or httpx.Client(
            timeout=httpx.Timeout(settings.provider_timeout_seconds, connect=15.0, write=30.0)
        )

    @property
    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.settings.zhipu_api_key}",
            "Content-Type": "application/json",
        }

    def _raise_for_status(self, response: httpx.Response) -> None:
        if response.is_success:
            return
        body: Any = None
        try:
            body = response.json()
        except Exception:  # noqa: BLE001
            body = None
        error = (body or {}).get("error", body or {}) if isinstance(body, dict) else {}
        detail = str(error.get("message") or error.get("code") or response.text[:300])[:300]
        code = response.status_code
        logger.warning("Zhipu request failed: status=%s detail=%s", code, detail)
        if code == 401:
            raise ProviderError(
                "智谱 API Key 验证失败。请确认复制的是标准 API Key（不是 Coding Plan Key），且没有过期。",
                code="provider_auth",
                status_code=502,
                retryable=False,
            )
        if code == 403:
            raise ProviderError(
                "智谱服务拒绝了访问：请检查 API Key 权限或账号实名认证状态。",
                code="provider_forbidden",
                status_code=502,
                retryable=False,
            )
        if code == 402 or "余额" in detail or "balance" in detail.lower():
            raise ProviderError(
                "智谱账户余额不足。请确认当前账号可免费调用 GLM-4.7-Flash，并检查控制台余额/限流状态。",
                code="provider_balance",
                status_code=502,
                retryable=False,
            )
        if code == 429 or "1302" in detail or "1305" in detail or "繁忙" in detail:
            raise ProviderError(
                "GLM 免费模型当前请求较多（或达到免费并发限制），等几秒再试一次。",
                code="provider_rate_limit",
                status_code=429,
                retryable=True,
            )
        if code in {400, 404}:
            raise ProviderError(
                "智谱没有接受这次请求。请检查模型名是否为 glm-4.7-flash，以及免费模型是否仍可用。",
                code="provider_bad_request",
                status_code=502,
                retryable=False,
            )
        if code >= 500:
            raise ProviderError(
                "智谱服务暂时不稳定，请稍后再试。",
                code="provider_unavailable",
                status_code=502,
                retryable=True,
            )
        raise ProviderError(
            "智谱服务暂时没有正常响应，请稍后再试。",
            code="provider_bad_request",
            status_code=502,
            retryable=True,
        )

    def _post(self, payload: dict[str, Any]) -> httpx.Response:
        try:
            response = self._client.post(
                f"{self.settings.zhipu_base_url}/chat/completions",
                headers=self._headers,
                json=payload,
            )
        except httpx.TimeoutException as exc:
            raise ProviderError(
                "GLM 模型响应超时了，请稍后再试一次。",
                code="provider_timeout",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("Zhipu network error: %s", exc)
            raise ProviderError(
                "暂时连不上智谱服务，请检查服务器网络后重试。",
                code="provider_network",
                status_code=502,
                retryable=True,
            ) from exc
        self._raise_for_status(response)
        return response

    def _chat_validated(
        self,
        messages: list[dict[str, str]],
        *,
        max_tokens: int,
        parser: Callable[[dict[str, Any]], T],
    ) -> T:
        working = list(messages)
        last_problem = ""
        for attempt in range(2):
            payload: dict[str, Any] = {
                "model": self.settings.zhipu_model,
                "messages": working,
                "temperature": self.settings.llm_temperature,
                "max_tokens": max_tokens,
                "stream": False,
                "response_format": {"type": "json_object"},
                # GLM-4.7 defaults to thinking; these short coaching turns do
                # not need reasoning traces and are much faster without them.
                "thinking": {"type": "disabled"},
            }
            response = self._post(payload)
            content = ""
            try:
                body = response.json()
                choice = body["choices"][0]["message"]
                content = choice.get("content") or ""
                if isinstance(content, list):
                    content = "".join(
                        part.get("text", "") if isinstance(part, dict) else str(part)
                        for part in content
                    )
                return parser(extract_json_object(content))
            except (
                json.JSONDecodeError,
                KeyError,
                IndexError,
                TypeError,
                ValueError,
                ValidationError,
            ) as exc:
                last_problem = str(exc)[:300]
                logger.warning(
                    "GLM output failed validation (attempt %s): %s",
                    attempt + 1,
                    last_problem,
                )
                if attempt == 0:
                    working = list(messages) + [
                        {"role": "assistant", "content": content},
                        {
                            "role": "user",
                            "content": (
                                "Your previous response was not a valid JSON object "
                                "for the required schema. Return ONLY one corrected JSON "
                                "object now. Do not add commentary or markdown."
                            ),
                        },
                    ]
        logger.warning("GLM failed validation twice: %s", last_problem)
        raise ProviderError(
            "GLM 返回的格式不太稳定，请再试一次。",
            code="provider_invalid_output",
            status_code=502,
            retryable=True,
        )

    def reply(
        self,
        scenario: dict[str, Any],
        message: str,
        history: list[ChatHistoryItem],
    ) -> CoachReply:
        turn_no = sum(1 for item in history if item.role == "user") + 1
        max_turns = self.settings.max_turns
        messages: list[dict[str, str]] = [
            {"role": "system", "content": build_reply_system_prompt(scenario, turn_no, max_turns)}
        ]
        trimmed = history[-self.settings.max_history_messages :]
        if not any(item.role == "coach" for item in trimmed):
            messages.append(
                {"role": "assistant", "content": scenario["opening"]["reply_en"]}
            )
        for item in trimmed:
            messages.append(
                {
                    "role": "assistant" if item.role == "coach" else "user",
                    "content": item.content,
                }
            )
        messages.append({"role": "user", "content": message})

        def parse(obj: dict[str, Any]) -> CoachReply:
            reply = CoachReply.model_validate(obj)
            if reply.correction is not None:
                if (
                    reply.correction.original not in message
                    or reply.correction.original.strip() == reply.correction.better.strip()
                ):
                    reply.correction = None
            return reply

        result = self._chat_validated(messages, max_tokens=800, parser=parse)
        is_final = turn_no >= max_turns
        result.closing = is_final
        if is_final:
            result.next_goal = ""
        elif not result.next_goal.strip():
            result.next_goal = "继续补充你的想法，尽量用完整的句子回答。"
        return result

    def summarize(
        self,
        scenario: dict[str, Any],
        history: list[ChatHistoryItem],
    ) -> Summary:
        transcript = transcript_for_prompt(
            [{"role": item.role, "content": item.content} for item in history]
        )
        messages = [
            {"role": "system", "content": build_summary_system_prompt(scenario, self.settings.max_turns)},
            {
                "role": "user",
                "content": (
                    "Here is the complete practice transcript:\n\n"
                    + transcript
                    + "\n\nReturn the review JSON object now."
                ),
            },
        ]

        def parse(obj: dict[str, Any]) -> Summary:
            summary = Summary.model_validate(obj)
            keys = [item.key for item in summary.scores]
            if sorted(keys) != ["accuracy", "completeness", "range"]:
                raise ValueError("scores must contain completeness, accuracy and range exactly once")
            order = {"completeness": 0, "accuracy": 1, "range": 2}
            summary.scores = sorted(summary.scores, key=lambda item: order[item.key])
            return summary

        return self._chat_validated(messages, max_tokens=1500, parser=parse)

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        raise ProviderError(
            "免费文本模型不包含语音识别服务，请改用文字回答。",
            code="asr_unavailable",
            status_code=409,
            retryable=False,
        )

    def synthesize(self, text: str) -> tuple[bytes, str]:
        raise ProviderError(
            "免费文本模型不包含语音合成，请在浏览器里朗读。",
            code="tts_browser",
            status_code=409,
            retryable=False,
        )
