"""Free, local microphone ASR using faster-whisper (no per-minute API fee).

The model files live in the project `.models` directory by default and are
downloaded once by ``scripts/setup_local_asr.py``. Audio stays on this machine.
This provider only does speech-to-text; TTS remains browser speech unless the
optional SiliconFlow key is configured.
"""

from __future__ import annotations

import logging
import shutil
import tempfile
import threading
import uuid
from pathlib import Path

from app.config import ROOT_DIR, Settings
from app.providers.base import ProviderError
from app.providers.siliconflow import SiliconFlowProvider

logger = logging.getLogger(__name__)


class LocalWhisperProvider:
    name = "LocalWhisper small.en"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        model_path = Path(settings.local_whisper_model_path).expanduser()
        if not model_path.is_absolute():
            model_path = ROOT_DIR / model_path
        if not model_path.exists():
            raise ProviderError(
                "本地语音识别模型还没有准备好。请在项目目录运行 python -m scripts.setup_local_asr，完成后重启服务。",
                code="asr_local_model_missing",
                status_code=409,
                retryable=False,
            )
        try:
            from faster_whisper import WhisperModel

            self.model = WhisperModel(
                str(model_path),
                device=settings.local_whisper_device or "cpu",
                compute_type=settings.local_whisper_compute_type or "int8",
                cpu_threads=max(1, settings.local_whisper_threads),
            )
        except Exception as exc:  # noqa: BLE001
            logger.exception("Local Whisper failed to load: %s", exc)
            raise ProviderError(
                "本地语音识别模型没有加载成功。请运行 python -m scripts.setup_local_asr 检查依赖后重试。",
                code="asr_local_init_failed",
                status_code=503,
                retryable=True,
            ) from exc
        self._lock = threading.Lock()

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> str:
        # Reuse the existing ffmpeg conversion helper so phone m4a/webm blobs
        # become the same 16k mono PCM WAV that the hosted ASR path uses.
        wav = SiliconFlowProvider._to_wav(self, audio, filename)  # type: ignore[arg-type]
        if wav is not None:
            upload_bytes, suffix = wav, ".wav"
        else:
            upload_bytes = audio
            suffix = Path(filename).suffix.lower() or ".m4a"

        work_dir = Path(tempfile.gettempdir()) / "echo-coach-audio" / f"whisper-{uuid.uuid4().hex}"
        input_path = work_dir / f"input{suffix}"
        try:
            work_dir.mkdir(parents=True, exist_ok=True)
            input_path.write_bytes(upload_bytes)
            with self._lock:
                segments, _info = self.model.transcribe(
                    str(input_path),
                    language="en",
                    task="transcribe",
                    beam_size=5,
                    best_of=5,
                    without_timestamps=True,
                    condition_on_previous_text=False,
                    # VAD pulls optional onnxruntime native binaries. Short
                    # 1–4 sentence answers do not need it, and avoiding the
                    # import keeps this free local path simpler and robust.
                    vad_filter=False,
                )
                text = " ".join(segment.text.strip() for segment in segments if segment.text.strip()).strip()
        except ProviderError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.exception("Local Whisper transcription failed: %s", exc)
            raise ProviderError(
                "本地语音识别这次没有成功，请再录一次，或者改用文字回答。",
                code="asr_local_failed",
                status_code=502,
                retryable=True,
            ) from exc
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)
        if not text:
            raise ProviderError(
                "我没有听清这次回答，再录一次，或者改用文字输入。",
                code="asr_empty",
                status_code=422,
                retryable=True,
            )
        return text
