from __future__ import annotations

import json
import logging
import re
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any, Callable, TypeVar

import httpx
from pydantic import ValidationError

from app.config import Settings
from app.prompts import (
    REPLY_SCHEMA,
    SUMMARY_SCHEMA,
    build_reply_system_prompt,
    build_summary_system_prompt,
    transcript_for_prompt,
)
from app.providers.base import ProviderError
from app.schemas import ChatHistoryItem, CoachReply, Correction, Summary

logger = logging.getLogger(__name__)

T = TypeVar("T")


def extract_json_object(text: str) -> dict[str, Any]:
    """Parse JSON from a model response, tolerating code fences around it."""

    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        value = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start == -1 or end <= start:
            raise ValueError("no JSON object found")
        value = json.loads(cleaned[start : end + 1])
    if not isinstance(value, dict):
        raise ValueError("model output is not a JSON object")
    return value


class SiliconFlowProvider:
    """SiliconFlow's OpenAI-compatible chat, ASR and TTS endpoints.

    API docs: https://docs.siliconflow.cn/
    - Chat: POST /chat/completions
    - ASR:  POST /audio/transcriptions (multipart)
    - TTS:  POST /audio/speech (returns audio binary)
    """

    def __init__(
        self,
        settings: Settings,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings
        self.name = "SiliconFlow"
        self._client = client or httpx.Client(
            timeout=httpx.Timeout(
                settings.provider_timeout_seconds,
                connect=15.0,
                write=30.0,
            )
        )

    # ------------------------------------------------------------------ helpers
    @property
    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.settings.siliconflow_api_key}"}

    def _url(self, path: str) -> str:
        return f"{self.settings.siliconflow_base_url}{path}"

    def _raise_for_status(self, response: httpx.Response) -> None:
        if response.is_success:
            return
        request_id = response.headers.get("x-siliconcloud-trace-id") or response.headers.get(
            "x-request-id", ""
        )
        detail = ""
        try:
            body = response.json()
            detail = str(body.get("message") or body.get("error") or "")[:400]
        except Exception:  # noqa: BLE001 - best-effort provider error parsing
            detail = response.text[:400]
        logger.warning(
            "SiliconFlow request failed: status=%s trace=%s detail=%s",
            response.status_code,
            request_id,
            detail,
        )
        code = response.status_code
        if code == 401:
            raise ProviderError(
                "AI 服务鉴权失败，请检查 API Key 是否有效、是否选择了正确平台。",
                code="provider_auth",
                status_code=502,
                retryable=False,
            )
        if code == 403:
            raise ProviderError(
                "AI 服务拒绝了访问：请检查 API Key 权限、实名认证，或该模型是否已对当前账号开通。",
                code="provider_forbidden",
                status_code=502,
                retryable=False,
            )
        if code == 402:
            raise ProviderError(
                "AI 服务账户余额不足，请到服务商控制台充值或查看免费额度。",
                code="provider_balance",
                status_code=502,
                retryable=False,
            )
        if code == 429:
            raise ProviderError(
                "AI 服务请求太频繁，稍等几秒再试一次。",
                code="provider_rate_limit",
                status_code=429,
                retryable=True,
            )
        if code == 404:
            raise ProviderError(
                "没有找到配置的模型或接口地址，请核对 .env 中的模型名。",
                code="provider_not_found",
                status_code=502,
                retryable=False,
            )
        if code == 400 and ("model" in detail.lower() or "not found" in detail.lower()):
            raise ProviderError(
                "服务商不认识当前配置的模型，请检查 .env 中的模型名称。",
                code="provider_bad_model",
                status_code=502,
                retryable=False,
            )
        if code >= 500:
            raise ProviderError(
                "AI 服务暂时不稳定，请等会儿再试。",
                code="provider_unavailable",
                status_code=502,
                retryable=True,
            )
        raise ProviderError(
            "AI 服务没有接受这次请求，请稍后重试或检查服务配置。",
            code="provider_bad_request",
            status_code=502,
            retryable=True,
        )

    def _post(self, path: str, **kwargs: Any) -> httpx.Response:
        try:
            response = self._client.post(
                self._url(path), headers=self._headers, **kwargs
            )
        except httpx.TimeoutException as exc:
            raise ProviderError(
                "AI 服务响应超时了，再试一次吧。",
                code="provider_timeout",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("SiliconFlow network error: %s", exc)
            raise ProviderError(
                "暂时连不上 AI 服务，请检查服务器网络后重试。",
                code="provider_network",
                status_code=502,
                retryable=True,
            ) from exc
        self._raise_for_status(response)
        return response

    # --------------------------------------------------------------------- chat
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
                "model": self.settings.llm_model,
                "messages": working,
                "temperature": self.settings.llm_temperature,
                "max_tokens": max_tokens,
                "stream": False,
                "response_format": {"type": "json_object"},
                "enable_thinking": self.settings.enable_thinking,
            }
            response = self._post("/chat/completions", json=payload)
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
                parsed = parser(extract_json_object(content))
                return parsed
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
                    "Model output failed validation (attempt %s): %s",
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
        logger.warning("Model failed validation twice: %s", last_problem)
        raise ProviderError(
            "AI 这次返回的格式不够稳定，请再试一次。",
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
        system_prompt = build_reply_system_prompt(scenario, turn_no, max_turns)
        trimmed_history = history[-self.settings.max_history_messages :]
        messages: list[dict[str, str]] = [
            {"role": "system", "content": system_prompt}
        ]
        if not any(item.role == "coach" for item in trimmed_history):
            messages.append(
                {"role": "assistant", "content": scenario["opening"]["reply_en"]}
            )
        for item in trimmed_history:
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
                correction = reply.correction
                if correction.original not in message or correction.original.strip() == correction.better.strip():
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

    # ---------------------------------------------------------------------- ASR
    def _to_wav(self, audio: bytes, filename: str) -> bytes | None:
        """Convert phone recordings (m4a/webm) to a mono 16k WAV for ASR.

        imageio-ffmpeg ships a static ffmpeg binary, so no system install is
        required. If it is unavailable we still let the provider try the
        original bytes; this makes local tests possible without ffmpeg.
        """

        try:
            import imageio_ffmpeg

            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:  # noqa: BLE001
            logger.info("imageio-ffmpeg unavailable; uploading original audio")
            return None
        suffix = Path(filename).suffix.lower() or ".m4a"
        base_dir = (
            Path(self.settings.audio_tmp_dir)
            if self.settings.audio_tmp_dir
            else Path(tempfile.gettempdir()) / "echo-coach-audio"
        )
        work_dir = base_dir / uuid.uuid4().hex
        try:
            work_dir.mkdir(parents=True, exist_ok=False)
            in_path = work_dir / f"input{suffix}"
            out_path = work_dir / "output.wav"
            in_path.write_bytes(audio)
            proc = subprocess.run(
                [
                    ffmpeg,
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-i",
                    str(in_path),
                    "-vn",
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "-c:a",
                    "pcm_s16le",
                    str(out_path),
                ],
                capture_output=True,
                timeout=40,
                check=False,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            if proc.returncode != 0 or not out_path.exists():
                logger.warning(
                    "ffmpeg conversion failed (%s): %s",
                    proc.returncode,
                    proc.stderr.decode("utf-8", errors="ignore")[:500],
                )
                raise ProviderError(
                    "这段录音的格式没有转换成功，请再录一次，或改用文字回答。",
                    code="audio_conversion_failed",
                    status_code=422,
                    retryable=True,
                )
            return out_path.read_bytes()
        except ProviderError:
            raise
        except subprocess.TimeoutExpired as exc:
            raise ProviderError(
                "录音处理超时，请缩短回答后再试。",
                code="audio_conversion_timeout",
                status_code=422,
                retryable=True,
            ) from exc
        except Exception as exc:  # noqa: BLE001
            logger.exception("Audio conversion failed: %s", exc)
            raise ProviderError(
                "录音处理失败，请再录一次，或改用文字回答。",
                code="audio_conversion_failed",
                status_code=422,
                retryable=True,
            ) from exc
        finally:
            # Use a plain directory (not tempfile.TemporaryDirectory) so Windows
            # environments with restricted inherited temp ACLs still work, and
            # never let best-effort cleanup mask a useful provider error.
            shutil.rmtree(work_dir, ignore_errors=True)

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        wav = self._to_wav(audio, filename)
        upload_name = "answer.wav" if wav is not None else (filename or "answer.m4a")
        upload_bytes = wav if wav is not None else audio
        upload_type = "audio/wav" if wav is not None else (content_type or "application/octet-stream")

        models = [self.settings.asr_model]
        fallback = self.settings.asr_fallback_model.strip()
        if fallback and fallback != models[0]:
            models.append(fallback)
        last_error: ProviderError | None = None
        for index, model in enumerate(models):
            try:
                response = self._post(
                    "/audio/transcriptions",
                    files={"file": (upload_name, upload_bytes, upload_type)},
                    data={"model": model},
                )
                body = response.json()
                text = str(body.get("text") or "").strip()
                if not text:
                    raise ProviderError(
                        "我没有听清这次回答，再录一次，或者改用文字输入。",
                        code="asr_empty",
                        status_code=422,
                        retryable=True,
                    )
                return text
            except ProviderError as exc:
                last_error = exc
                can_fallback = (
                    index == 0
                    and len(models) > 1
                    and exc.code in {"provider_bad_model", "provider_not_found", "provider_bad_request"}
                )
                if not can_fallback:
                    raise
                logger.warning("Primary ASR model unavailable; trying fallback %s", models[1])
            except (ValueError, json.JSONDecodeError) as exc:
                raise ProviderError(
                    "语音识别服务返回了无法读取的内容，请重试。",
                    code="asr_bad_response",
                    status_code=502,
                    retryable=True,
                ) from exc
        if last_error:
            raise last_error
        raise ProviderError("语音识别失败，请重试。", code="asr_failed")

    # ---------------------------------------------------------------------- TTS
    def synthesize(self, text: str) -> tuple[bytes, str]:
        text = text.strip()
        if not text:
            raise ProviderError("没有可朗读的文本。", code="tts_empty", status_code=400, retryable=False)
        payload = {
            "model": self.settings.tts_model,
            "input": text,
            "voice": self.settings.tts_voice,
            "response_format": self.settings.tts_format,
            "speed": 1.0,
        }
        response = self._post("/audio/speech", json=payload)
        content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
        if "json" in content_type or not response.content:
            logger.warning("Unexpected TTS response: content-type=%s", content_type)
            raise ProviderError(
                "语音合成暂时不可用，文字回复已经生成，可以继续练习。",
                code="tts_bad_response",
                status_code=502,
                retryable=True,
            )
        mime = "audio/mpeg" if self.settings.tts_format == "mp3" else content_type or "audio/mpeg"
        return response.content, mime

    # ------------------------------------------------------------------ summary
    def summarize(
        self,
        scenario: dict[str, Any],
        history: list[ChatHistoryItem],
    ) -> Summary:
        transcript = transcript_for_prompt(
            [{"role": item.role, "content": item.content} for item in history]
        )
        system = build_summary_system_prompt(scenario, self.settings.max_turns)
        messages = [
            {"role": "system", "content": system},
            {
                "role": "user",
                "content": "Here is the complete practice transcript:\n\n"
                + transcript
                + "\n\nReturn the review JSON object now.",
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
