# 免费真实模型：为什么选智谱 GLM-4.7-Flash

核查日期：2026-12-18。模型、价格与免费政策由厂商调整，最终以[智谱 API 定价页](https://docs.bigmodel.cn/cn/guide/start/pricing.md)和账户控制台为准。

## 选择结论

**默认免费 LLM：`glm-4.7-flash`（智谱 BigModel）。**

官方[免费模型页](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash)写明：30B 级模型、200K 上下文、最大输出 128K，支持思考模式、流式、JSON 结构化输出与函数调用；[官方价格表](https://docs.bigmodel.cn/cn/guide/start/pricing.md)中 GLM-4.7-Flash 的输入、输出、缓存命中均标为**免费**。它的标准 API 入口是 `https://open.bigmodel.cn/api/paas/v4`，兼容 OpenAI Chat Completions。

为什么适合这个 MVP：

- **质量够用**：官方定位 30B 级 SOTA，擅长多轮指令遵循、对话与角色扮演；EchoCoach 每轮只需要“下一句回复 + 一条纠错”的严格 JSON，不追求长链推理。
- **国内可用**：不需要 VPN。本机验证 `open.bigmodel.cn` 可达，无效 Key 请求返回 401，被我们的适配器安全映射成 `provider_auth`。
- **免费、注册即得**：不需要先充值；一个标准 API Key 即可跑真实对话与复盘。**不要**误建 Coding Plan Key，标准 API 与 Coding Plan Key 在智谱是分开管理的。
- **OpenAI 兼容**：现有严格 JSON、重试、原文 grounding、错误映射等工程约束可以继续复用。

暂不选 Google Gemini 免费档：它的免费额度也很大，但本机当前网络直连 `ai.google.dev` 超时，而且需要额外的网络条件与 Google AI Studio 账户。OpenRouter 的免费模型也受网络与限流影响。对一个要在国内面试现场演示的项目，先选能稳定直连的官方免费档更实际。

## 已接入的能力

| 项目 | 只配 `ZHIPU_API_KEY`（免费 LLM 模式） | 再配 `SILICONFLOW_API_KEY` | 两者都不配 |
|---|---|---|---|
| 对话、纠错、复盘 | 真实 GLM-4.7-Flash | 真实 GLM-4.7-Flash（可用 `LLM_PROVIDER=siliconflow` 改用硅基文本 LLM） | 预置脚本（演示模式） |
| 麦克风识别 | 未配置（前端显示文字模式） | 真实 Qwen3-ASR | 预置脚本 |
| 语音播报 | 浏览器英文 `speechSynthesis` | SiliconFlow 神经 TTS | 预置 MP3 |
| 学习诊断 / 7 天路径 / 错题复习 / 周报 | 本机规则与数据 | 本机规则与数据 | 本机规则与数据 |

> **v0.3.1 更新（本机已配置）：** 麦克风识别现在使用免费的**本地 Whisper small.en**，不再依赖付费的托管 ASR。当前 `.env` 已设置 `LOCAL_WHISPER_MODEL_PATH=.models/whisper-small.en`，所以这台预览的健康状态是 `asr=live, tts=browser`：可以按住说，录音只在本机转写，智谱负责真实回复，朗读用浏览器。详细安装、实测与限制见 [LOCAL_ASR.md](LOCAL_ASR.md)。下表中“只配智谱 Key”指没有配置 `LOCAL_WHISPER_MODEL_PATH` 的纯文字回退。

只配智谱 Key 的链路已经通过“假 Provider”浏览器测试（验证前端模式切换、文字输入、浏览器语音、没有误调付费 ASR/TTS 接口）。**真实成功回复**仍需你填入自己的 Key 后运行 `scripts/check_zhipu.py`——我们不会拿 Mock 测试冒充真实账户调用。

## 三步启用

1. 打开 <https://bigmodel.cn> 注册登录，按页面要求完成实名/验证；在 [API Keys](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) 新建**标准 API Key**。
2. 在项目根目录把 `.env.example` 复制为 `.env`（只在本机，不要提交），填入：

   ```dotenv
   ECHO_MODE=auto
   ZHIPU_API_KEY=sk-你的key
   ```

   不需要改 `ZHIPU_MODEL`，默认就是 `glm-4.7-flash`。
3. 重启服务（`python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`），进入「我的」确认状态卡是：
   - `AI 在线`
   - 提供方 `Zhipu GLM`
   - 状态标签 `真实对话 · 语音识别 · 浏览器朗读`（已配置本地 Whisper 时；未配置时显示 `真实对话 · 文字回答 · 浏览器朗读`）

   然后运行真实冒烟（两个小请求，不收费）：

   ```powershell
   .\.venv\Scripts\python -m scripts.check_zhipu
   ```

   成功会打印真实英文回复、纠错和复盘；如果 Key 有问题会输出中文原因和 `provider_auth` / `provider_rate_limit` 等错误码。

## 适配器实现要点

- 文件：`app/providers/zhipu.py`；配置在 `app/config.py`；编排在 `app/service.py`。
- 端点：`POST {ZHIPU_BASE_URL}/chat/completions`，Bearer 鉴权。
- 请求：`model=glm-4.7-flash`、`stream=false`、`response_format={"type":"json_object"}`、`thinking={"type":"disabled"}`。GLM-4.7 默认开启思考；每轮口语纠错关闭思考以降低延迟（[官方思考模式文档](https://docs.bigmodel.cn/cn/guide/capabilities/thinking-mode.md)）。
- 复用了现有教练 system prompt 与严格 Pydantic 校验；模型 JSON 不合法时带着错误再试一次，仍不行返回可重试的 `provider_invalid_output`。
- 纠错原文必须是用户本轮回答的子串，否则丢弃该纠错；第 4 轮强制 `closing=true` 并清空 `next_goal`。
- 复盘要求三项评分键各一次并按 completeness / accuracy / range 排序。
- 错误：401→`provider_auth`，403→`provider_forbidden`，429/1302/1305→`provider_rate_limit`，400/404→`provider_bad_request`，5xx/超时/网络→可重试错误；前端给出中文提示，不泄露 Key。
- `LLM_PROVIDER=auto`（默认）时优先智谱；只有一个硅基流动 Key 时继续走原全语音路线；`LLM_PROVIDER=siliconflow` 可在两个 Key 都在时明确指定旧 LLM。

## 免费档的限制与预期管理

- 官方价格页把 GLM-4.7-Flash 列为免费，但**免费≠无限并发**。免费档限速/并发与实名认证要求以控制台当前显示为准；若出现 429，等几秒再试。我们的错误提示和重试出口已准备好，不把固定 RPM 写死在代码里。
- 免费模型或政策将来可能变更。若某天 `glm-4.7-flash` 不再免费/下线，替换 `ZHIPU_MODEL` 或改用 `LLM_PROVIDER=siliconflow` 即可，适配器与提示词不用大改。
- 它是文本模型，不做声学发音评分；没有语音 Key 时“按住说”不会假装可用，界面会明确显示“免费模型 · 文字模式”。
- 浏览器朗读依赖系统的英文语音包：Edge/Chrome 通常可用；iOS Safari 也支持，但首次自动朗读可能被浏览器手势策略拦截，点击“听 Mia 说”即可。如果系统没有英文语音，仍然可以看文字继续练。
- 真实 Key 的成功返回还未在本机验证（本机没有用户 Key）；已验证的是：真实端点连通、真实 401 映射、MockTransport 全链路、假 Provider 浏览器链路。

## 相关文件

- 一键真实冒烟：[check_zhipu.py](../scripts/check_zhipu.py)
- 适配器测试：[test_zhipu_provider.py](../tests/test_zhipu_provider.py)
- 采购与语音路线：[API_SETUP.md](API_SETUP.md)
