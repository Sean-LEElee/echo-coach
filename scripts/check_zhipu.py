r"""Smoke-test the free GLM-4.7-Flash path (two small REAL requests).

Get a standard API Key (not a Coding Plan key) from:
    https://bigmodel.cn/usercenter/proj-mgmt/apikeys
Put it in the project .env:
    ZHIPU_API_KEY=...
Then run from the project root:
    .\.venv\Scripts\python -m scripts.check_zhipu

Official free model docs (checked 2026-12-18):
    https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash
Price table: input/output/context caching all shown as 免费 for GLM-4.7-Flash.
Rates, availability and key permissions are controlled by BigModel and can
change; this script uses a standard API Key, not a Coding Plan key.
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import Settings  # noqa: E402
from app.providers.base import ProviderError  # noqa: E402
from app.providers.zhipu import ZhipuProvider  # noqa: E402
from app.scenarios import MOCK_STEPS, get_scenario  # noqa: E402
from app.schemas import ChatHistoryItem  # noqa: E402


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    settings = Settings.from_env()
    if not settings.zhipu_api_key:
        print("没有检测到 ZHIPU_API_KEY。")
        print("1) 在 https://bigmodel.cn 注册并完成需要的实名认证")
        print("2) 在 API Keys 页面新建标准 API Key（不是 Coding Plan Key）")
        print("3) 将 ZHIPU_API_KEY=... 写入项目根目录 .env 后重新运行")
        return 2
    if settings.echo_mode in {"demo", "mock", "offline"}:
        print(f"ECHO_MODE={settings.echo_mode} 会强制演示模式；请改为 auto 或 live 后再测。")
        return 2

    provider = ZhipuProvider(settings)
    scenario = get_scenario("cafe")
    assert scenario is not None
    opening = ChatHistoryItem(role="coach", content=scenario["opening"]["reply_en"])
    sample = MOCK_STEPS["cafe"][0]["sample_answer"]
    history = [opening]
    print("Endpoint:", settings.zhipu_base_url)
    print("Model   :", settings.zhipu_model, "(free GLM text model)")
    started = time.time()
    try:
        print("\n[1/2] 真实模型回复与纠错 …")
        reply = provider.reply(scenario, sample, history)
        print("  reply_en :", reply.reply_en)
        print("  reply_zh :", reply.reply_zh)
        if reply.correction:
            print(
                "  correction:",
                repr(reply.correction.original),
                "->",
                repr(reply.correction.better),
            )
        else:
            print("  correction: (none)")
        print("  praise   :", reply.praise)
        history.extend(
            [
                ChatHistoryItem(role="user", content=sample),
                ChatHistoryItem(role="coach", content=reply.reply_en),
            ]
        )
        print("\n[2/2] 真实复盘 JSON …")
        summary = provider.summarize(scenario, history)
        print("  headline :", summary.headline)
        print("  overall  :", round(sum(s.score for s in summary.scores) / len(summary.scores)))
        print("  strengths:", summary.strengths)
        print(f"\n成功：GLM-4.7-Flash 真实调用可用，用时 {time.time() - started:.1f}s。")
        print("语音说明：本脚本验证免费 LLM；没有配 SILICONFLOW_API_KEY 时，应用用文字回答 + 浏览器朗读。")
        return 0
    except ProviderError as error:
        print(f"\n调用失败 [{error.code}]：{error}")
        print("请核对 Key、model 是否为 glm-4.7-flash、账号能否免费调用；若限流稍后重试。")
        return 1
    except Exception as error:  # noqa: BLE001
        print(f"\n未预期错误：{type(error).__name__}: {error}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
