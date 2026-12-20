"""A local-only fake of the live provider used for UI tests (no API key needed).

It exercises the *real* live-mode frontend and backend wiring: HTTPS-secure
microphone capture, binary upload, provider adapter shapes, audio playback.
It is not imported by the production app and is never started automatically.

Run from the project root:
    python tests/fake_live_server.py
Then run:
    ECHO_BASE_URL=http://127.0.0.1:8001 node tests/ui-live-check.mjs
"""

from __future__ import annotations

import sys
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import ROOT_DIR, STATIC_DIR, Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.providers.base import ProviderError  # noqa: E402
from app.providers.mock import MockProvider  # noqa: E402
from app.scenarios import MOCK_STEPS  # noqa: E402
from app.schemas import CoachReply, Summary  # noqa: E402


class BrowserLiveProvider:
    name = "FakeLiveUI"

    def __init__(self) -> None:
        demo_settings = Settings(echo_mode="demo", max_turns=4)
        self._script = MockProvider(demo_settings)
        self._asr_index = 0
        self._audio = (STATIC_DIR / "audio" / "mock" / "cafe-0.mp3").read_bytes()

    def reply(self, scenario, message, history) -> CoachReply:
        return self._script.reply(scenario, message, history)

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        if len(audio) < 1000:
            raise ProviderError(
                "The browser did not upload a real recording.",
                code="fake_asr_empty",
                status_code=422,
            )
        steps = MOCK_STEPS["cafe"]
        step = steps[min(self._asr_index, len(steps) - 1)]
        self._asr_index += 1
        return step["sample_answer"]

    def synthesize(self, text: str) -> tuple[bytes, str]:
        return self._audio, "audio/mpeg"

    def summarize(self, scenario, history) -> Summary:
        return self._script.summarize(scenario, history)


FAKE_MODE = os.getenv("ECHO_FAKE_MODE", "full").strip().lower()
FAKE_PORT = int(os.getenv("ECHO_FAKE_PORT", "8001"))

if FAKE_MODE == "local":
    # Real local Whisper ASR + fake LLM + browser TTS. No paid API calls.
    settings = Settings(
        echo_mode="auto",
        zhipu_api_key="sk-fake-local-whisper-ui",
        local_whisper_model_path=str(ROOT_DIR / ".models" / "whisper-small.en"),
        local_whisper_threads=8,
        max_turns=4,
    )
elif FAKE_MODE == "free":
    # Mimics Zhipu GLM-4.7-Flash only: real LLM + browser TTS, no ASR/TTS key.
    settings = Settings(
        echo_mode="auto",
        zhipu_api_key="sk-fake-zhipu-free-ui",
        max_turns=4,
    )
else:
    settings = Settings(
        echo_mode="auto",
        siliconflow_api_key="sk-fake-live-ui",
        max_turns=4,
    )
app = create_app(settings, provider=BrowserLiveProvider())


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=FAKE_PORT, log_level="warning")
