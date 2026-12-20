r"""Download and verify the free local Whisper ASR model (one-time setup).

Usage from the project root:
    .\.venv\Scripts\python -m pip install -r requirements-local-asr.txt
    .\.venv\Scripts\python -m scripts.setup_local_asr

The model is small.en (English-only, ~480 MB) from Systran/faster-whisper-small.en.
Audio stays on this computer. No ASR API fee or API key is needed.
If huggingface.co is slow in your network, this script uses the hf-mirror.com
file URLs directly (the JSON API of the mirror is not required).
"""

from __future__ import annotations

import os
import shutil
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL_DIR = ROOT / ".models" / "whisper-small.en"
DEFAULT_REPO = "Systran/faster-whisper-small.en"
MODEL_FILES = ["config.json", "tokenizer.json", "vocabulary.txt", "model.bin"]


def _download(url: str, target: Path) -> None:
    partial = target.with_suffix(target.suffix + ".part")
    try:
        with urllib.request.urlopen(url, timeout=120) as response, partial.open("wb") as handle:
            shutil.copyfileobj(response, handle, length=1024 * 1024)
        if partial.stat().st_size < 100:
            raise OSError("downloaded file is unexpectedly small")
        partial.replace(target)
    finally:
        if partial.exists():
            partial.unlink()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        import faster_whisper  # noqa: F401
    except Exception as error:  # noqa: BLE001
        print("本地语音依赖尚未安装：", error)
        print("请先运行：")
        print(r"  .\.venv\Scripts\python -m pip install -r requirements-local-asr.txt")
        return 2

    endpoint = os.getenv("HF_ENDPOINT", "https://hf-mirror.com").rstrip("/")
    model_dir = Path(os.getenv("LOCAL_WHISPER_MODEL_PATH", str(DEFAULT_MODEL_DIR)))
    if not model_dir.is_absolute():
        model_dir = ROOT / model_dir
    model_dir.mkdir(parents=True, exist_ok=True)
    print(f"模型目录：{model_dir}")
    print(f"下载源：{endpoint}/{DEFAULT_REPO}")
    for filename in MODEL_FILES:
        target = model_dir / filename
        expected = 483545366 if filename == "model.bin" else None
        if target.exists() and target.stat().st_size > 100 and (expected is None or target.stat().st_size == expected):
            print(f"[skip] {filename} ({target.stat().st_size:,} bytes)")
            continue
        url = f"{endpoint}/{DEFAULT_REPO}/resolve/main/{filename}"
        print(f"[download] {filename} <- {url}")
        _download(url, target)
        print(f"[saved] {target} ({target.stat().st_size:,} bytes)")

    print("\n加载本地模型做一次真实转写自检 …")
    started = time.perf_counter()
    from faster_whisper import WhisperModel

    model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", cpu_threads=8)
    sample = ROOT / "static" / "audio" / "mock" / "cafe-1.mp3"
    segments, _info = model.transcribe(
        str(sample),
        language="en",
        beam_size=5,
        without_timestamps=True,
        condition_on_previous_text=False,
        vad_filter=False,
    )
    text = " ".join(segment.text.strip() for segment in segments if segment.text.strip()).strip()
    print(f"转写结果：{text}")
    print(f"用时：{time.perf_counter() - started:.1f}s（含模型加载）")
    if not text:
        print("模型没有返回文字，请检查磁盘与模型文件是否完整。")
        return 1
    print("\n成功。请确认 .env 中有：")
    print(f"LOCAL_WHISPER_MODEL_PATH={model_dir.relative_to(ROOT) if model_dir.is_relative_to(ROOT) else model_dir}")
    print("然后重启 uvicorn。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
