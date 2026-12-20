"""Smoke-test the real SiliconFlow path before an interview demo.

This makes four small REAL requests (a few cents at most):
  1. LLM coaching reply (structured JSON)
  2. TTS synthesis of the reply
  3. ASR transcription of that synthesized audio
  4. LLM summary review

Usage (from the project root, after configuring .env):
    python scripts/check_siliconflow.py

The default bash/zsh syntax for secrets:
    export SILICONFLOW_API_KEY="sk-..."
Or put the key in a local .env file (never commit it).
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import Settings  # noqa: E402
from app.providers.base import ProviderError  # noqa: E402
from app.providers.siliconflow import SiliconFlowProvider  # noqa: E402
from app.scenarios import MOCK_STEPS, get_scenario  # noqa: E402
from app.schemas import ChatHistoryItem  # noqa: E402


def _print_reply(reply) -> None:
    print(f"  reply_en : {reply.reply_en}")
    print(f"  reply_zh : {reply.reply_zh}")
    if reply.correction:
        print(
            "  correction: "
            f"{reply.correction.original!r} -> {reply.correction.better!r}"
        )
    else:
        print("  correction: (none)")
    print(f"  praise   : {reply.praise}")


def main() -> int:
    settings = Settings.from_env()
    if not settings.siliconflow_api_key:
        print("没有检测到 SILICONFLOW_API_KEY。")
        print("请先在项目根目录的 .env 或当前终端环境变量里配置它，再运行本脚本。")
        return 2
    if settings.echo_mode in {"demo", "mock", "offline"}:
        print(f"ECHO_MODE={settings.echo_mode} 会强制演示模式；请改为 auto 或 live 后再测真实接口。")
        return 2

    provider = SiliconFlowProvider(settings)
    scenario = get_scenario("cafe")
    assert scenario is not None
    opening = ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])
    sample = MOCK_STEPS["cafe"][0]["sample_answer"]
    history = [opening]
    started = time.time()
    print("Provider :", settings.siliconflow_base_url)
    print("Models   :", settings.llm_model, "/", settings.asr_model, "/", settings.tts_model)
    print()
    try:
        print("[1/4] LLM reply …")
        reply = provider.reply(scenario, sample, history)
        _print_reply(reply)

        print("\n[2/4] TTS …")
        audio, mime = provider.synthesize(reply.reply_en)
        preview_path = ROOT / ".tmp" / "ai-smoke-reply.mp3"
        preview_path.parent.mkdir(exist_ok=True)
        preview_path.write_bytes(audio)
        print(f"  received {len(audio):,} bytes ({mime})")
        print(f"  试听文件：{preview_path}")

        print("\n[3/4] ASR round-trip (TTS output -> transcribe) …")
        transcript = provider.transcribe(audio, "smoke-reply.mp3", mime)
        print(f"  transcript: {transcript}")

        print("\n[4/4] Summary …")
        history = history + [
            ChatHistoryItem(role="user", content=sample),
            ChatHistoryItem(role="coach", content=reply.reply_en),
        ]
        summary = provider.summarize(scenario, history)
        scores = ", ".join(f"{item.label} {item.score}" for item in summary.scores)
        print(f"  headline : {summary.headline}")
        print(f"  scores   : {scores}")
        print(f"  next     : {summary.next_steps[0]}")
    except ProviderError as exc:
        print(f"\nFAILED [{exc.code}]: {exc.message}")
        if exc.code in {
            "provider_auth",
            "provider_forbidden",
            "provider_balance",
            "provider_not_found",
            "provider_bad_model",
        }:
            print("请检查：Key 是否来自硅基流动（不是阿里云/其他平台）、模型名是否仍可用、账户余额/免费额度。")
        return 1
    except Exception as exc:  # noqa: BLE001 - diagnostic script
        print(f"\nFAILED: {type(exc).__name__}: {exc}")
        return 1

    print(f"\n✅ 四步真实接口链路全部通过，总耗时 {time.time() - started:.1f}s")
    print("下一步：把 .env 保持为 ECHO_MODE=auto，重启服务，用手机打开并完整走一轮语音练习。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
