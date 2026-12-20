# 真实 AI 接入与购买建议

更新时间：2026-12-18。价格与活动会变化，最终以服务商控制台和结算页为准。

## 免费首选：智谱 GLM-4.7-Flash（v0.3 已接入）

如果目标是“先用真实模型，不先付钱”，先只配一个 **智谱标准 API Key**，对应模型 `glm-4.7-flash`：

- 官方免费模型页写明：GLM-4.7-Flash 是 30B 级模型、200K 上下文、支持 JSON/函数调用/流式，且**输入、输出、缓存免费**：[模型页](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash)、[API 定价](https://docs.bigmodel.cn/cn/guide/start/pricing.md)。
- 兼容 OpenAI Chat Completions，国内入口 `https://open.bigmodel.cn/api/paas/v4/chat/completions`。本机已实测该地址可达（无效 Key 返回 401，应用会映射为可理解的 `provider_auth`）。
- EchoCoach 会自动关闭 GLM-4.7 的 Thinking 降低延迟，用 `response_format={"type":"json_object"}` 拿结构化纠错/复盘。
- 这是**文本模型**：没有麦克风识别和神经语音合成。只配它时，应用会变成：真实 AI 对话与复盘 + 文字作答 + 浏览器英文朗读（免费）。配置 `SILICONFLOW_API_KEY` 才开启真正的按住说话与语音合成。

### 三步接入

1. 在 [智谱开放平台](https://bigmodel.cn) 注册并登录，完成页面要求的实名/验证步骤；在 [API Keys](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) 新建一个**标准 API Key**（不要用 Coding Plan Key）。
2. 在项目根目录复制 `.env.example` 为 `.env`，填入：

   ```dotenv
   ECHO_MODE=auto
   ZHIPU_API_KEY=sk-你的智谱key
   ```

   不需要把 Key 发到聊天里，也不要把 `.env` 提交到代码仓库。
3. 重启服务后看「我的」右上/状态卡应为 `AI 在线`、`Zhipu GLM`、`glm-4.7-flash`；再运行真实冒烟（两次小请求）：

   ```powershell
   .\.venv\Scripts\python -m scripts.check_zhipu
   ```

更细的选择理由、限制和排错见 [FREE_MODEL.md](FREE_MODEL.md)。

## 可选：需要完整语音闭环时，再配硅基流动

如果不想买硅基流动：麦克风识别已经改用**免费的本地 Whisper small.en**（见 [LOCAL_ASR.md](LOCAL_ASR.md)），朗读用浏览器英文语音；智谱负责对话。若还想要**托管语音识别或神经 TTS（更自然的朗读音色）**，再考虑一个硅基流动 Key 同时覆盖大模型、语音识别和语音合成（也可以和智谱 Key 混用：智谱负责免费对话，硅基流动负责语音）：

- 对话模型：`Qwen/Qwen3.5-27B`（默认；输入 ¥0.60 / 百万 Token、输出 ¥4.80 / 百万 Token）
- 语音识别：`Qwen/Qwen3-ASR-1.7B`（¥0.00022 / 秒音频）
- 语音合成：`FunAudioLLM/CosyVoice2-0.5B`（¥0.05 / 千 UTF-8 字节；默认音色 `FunAudioLLM/CosyVoice2-0.5B:anna`）
- 备选识别模型：`FunAudioLLM/SenseVoiceSmall`（主模型若报模型不存在，适配器自动再试一次）

来源：[硅基流动价格总览](https://www.siliconflow.cn/pricing)、[Qwen3.5-27B 模型页](https://www.siliconflow.cn/models/Qwen%2FQwen3.5-27B)、[Qwen3-ASR-1.7B 模型页](https://www.siliconflow.cn/models/Qwen%2FQwen3-ASR-1.7B)、[CosyVoice2 模型页](https://www.siliconflow.cn/models/FunAudioLLM%2FCosyVoice2-0.5B)、[TTS 使用说明](https://docs.siliconflow.cn/docs/userguide/capabilities/text-to-speech)。

### 一次 4 轮练习大概花多少钱

按公开单价和「约 10 秒回答 × 4 轮、约 5 次 TTS」粗算：

| 项目 | 粗略用量 | 估算 |
|---|---|---|
| LLM 对话 + 复盘 | 约 5 千输入 Token、1.5 千输出 Token | ≈ ¥0.01 |
| 语音识别 | 约 40–50 秒音频 | ≈ ¥0.01 |
| 语音合成 | 约 600–900 UTF-8 字节 | ≈ ¥0.03–0.05 |
| 合计 | 一次完整练习 | **约 ¥0.05–0.15（含重试与保守余量）** |

实际费用受回答长短、思考模式、重试、模型价格与免费额度影响。先充小额并按量使用即可；不要一上来买很大的资源包。平台偶尔会有新用户体验额度或模型限免，开通时以控制台显示为准，不要把它写死在预算里。

## 采购和配置步骤

1. 打开 [硅基流动控制台](https://cloud.siliconflow.cn/) 注册并完成必要的实名认证。
2. 在 [API Key 页面](https://cloud.siliconflow.cn/account/ak) 创建一个新 Key，立即复制保存。不要发到微信群、聊天窗口、截图或代码仓库。
3. 在「模型」或「价格」页确认 `Qwen/Qwen3.5-27B`、`Qwen/Qwen3-ASR-1.7B`、`FunAudioLLM/CosyVoice2-0.5B` 对当前账号可用；查看账户余额 / 免费额度。
4. 在账户充值页按需充一小笔金额（支持方式以页面为准），并留意「余额不足」会让真实演练直接失败。
5. 在项目根目录复制 `.env.example` 为 `.env`，只填 Key：

   ```dotenv
   ECHO_MODE=auto
   SILICONFLOW_API_KEY=sk-你的真实key
   ```

6. 先运行检查脚本（会真实调用四次，费用约几毛钱以内）：

   ```powershell
   .\.venv\Scripts\python -m scripts.check_siliconflow
   ```

   通过后会打印对话、纠错、TTS 字节数、TTS 音频再识别出的文字、复盘摘要，并把试听音频存到 `.tmp/ai-smoke-reply.mp3`。

7. **亲耳听试听文件**。如果女声太机械，先改 `TTS_VOICE` 换一个预置音色；如果模型返回格式不稳定或质量不够，再考虑下一节的升级。
8. 保持服务运行（或重新启动），用 iPhone 打开 HTTPS 地址。首页右上角应为「AI 在线」，进入场景后底部出现「按住说」。

## 怎么判断「效果好不好」

不要只用一两个词判断。运行 `scripts/check_siliconflow.py`，再在手机上做 3 次真实口语练习，记录下面四项：

| 项目 | 观察什么 | 不达标先改什么 |
|---|---|---|
| 识别 | 常见中国口音英文能否正确转写；专有名词是否总错 | `ASR_MODEL`，或在服务端加提示词上下文、换 ASR 服务 |
| 教练回复 | 是否直接回应用户内容、是否每次只问一个问题、是否在角色里 | 改 `app/prompts.py` 的回复约束；检查模型是否总在思考导致慢 |
| 纠错 | 是否挑到真正值得改的一处；是否把正确句子改错；原文是否对得上 | 提示词里强调「不确定就 `correction: null`」；对话模型从 27B 升至更大的指令模型 |
| 声音 | 是否自然、是否听得清、是否愿意继续听 | 先换 TTS 音色；仍不满意再升级语音厂商 |

当前代码还会做一层硬校验：模型返回的 `original` 必须真实出现在用户这句话里，否则这条纠错直接丢弃。它不能保证模型判断永远正确，但能防止把不存在的原文展示给用户。

## 效果不满意时的升级顺序

### 1. 零成本 / 低成本调优

- 语音听起来不够自然：换 `TTS_VOICE`，例如 `FunAudioLLM/CosyVoice2-0.5B:claire`、`:alex`、`:david`（以模型页和试听为准）。
- 回复慢：确认 `.env` 中 `LLM_ENABLE_THINKING=false`；默认已关闭思考模式。短回复 `max_tokens` 已限制。
- 对话质量一般：把 `LLM_MODEL` 换成同平台更强的非思考/指令模型；保持 `response_format=json_object` 兼容。
- 修正教学提示词后重新跑 `pytest` 与真实冒烟，避免修一处坏一处。

### 2. 升级到阿里云百炼（官方通义语音链路）

适合场景：硅基流动的 ASR/TTS 已经可用，但**语音自然度或识别准确率明显影响演示效果**，愿意接受更多控制台配置。

- 一个阿里云账号可覆盖：`qwen-plus`（或当前更强 Qwen 文本模型）、`qwen3-asr-flash`、`qwen3-tts-flash` / 当前 Qwen-TTS 模型。
- 首次开通百炼的新人通常有各模型免费额度，**仅华北 2（北京）地域**且需实名认证，有效期 90 天；额度耗尽是否自动停止可自行设置，别让演示时欠费。
- 可选的官方 TTS 音色更多，英语可选择英文女声；但接口与硅基流动不同：需要额外的百炼适配器（TTS 返回音频 URL 或二进制；ASR 需要按文档传音频，通常要 `workspaceId` / 对应地域域名）。
- 参考：[百炼新人免费额度](https://help.aliyun.com/zh/model-studio/new-free-quota)、[Qwen-TTS HTTP API](https://help.aliyun.com/zh/model-studio/qwen-tts-api)、[Qwen-ASR HTTP API](https://help.aliyun.com/zh/model-studio/qwen-asr-api-reference)、[模型价格](https://help.aliyun.com/zh/model-studio/model-pricing)。

**怎么做：** 把 `scripts/check_siliconflow.py` 的输出和一段试听音频保存下来，对比后再决定；届时给 `app/providers/` 增加一个同接口的 `BailianProvider`，在配置里切换，不改前端。

### 3. 对声音要求更高

- 火山引擎豆包语音：中文语音自然度强，但账号、音色和计费项更多；适合中文讲解或中英混合。
- ElevenLabs / MiniMax Audio：英文表现力好，但通常需要海外账号或额外合规/网络配置，成本更高，不建议作为 48 小时第一选择。

**不要在 MVP 阶段同时接三家。** 先把一个真实链路走通，再用实际听感决定是否加钱。

## 常见故障

| 现象 | 先查 |
|---|---|
| 首页是「演示模式」 | `.env` 是否存在；Key 是否为空；是否在修改后重启了服务。`ECHO_MODE` 是否为 `demo`。 |
| `provider_auth` / 401 | Key 是否来自硅基流动；是否复制完整；是否过期或被删；不要把阿里云 Key 填到硅基流动配置。 |
| `provider_forbidden` / 403 | 是否完成实名认证、Key 是否被限制了权限、所选模型是否对当前账号开通。 |
| `provider_balance` / 402 或欠费报错 | 控制台余额、免费额度、所选模型是否有额度；充值后再试。 |
| `provider_bad_model` 或 404 | `.env` 中的模型 ID 是否仍上线。ASR 主模型失败时适配器会尝试一次 `SenseVoiceSmall`，其余模型需手动核对。 |
| 识别回来是空 / 乱码 | 是否麦克风真的录到声音；服务器是否能访问外网；服务器是否已安装 `imageio-ffmpeg`；查看后端日志中 ffmpeg 失败原因。 |
| 说话按钮没反应 / 直接变文字输入 | 手机打开的是不是 HTTPS；是否点击了允许麦克风；是否在微信内置浏览器（请改用 Safari / Chrome）；桌面无麦克风也会降级。 |
| 第一次进来只有文字没有声音 | 手机是否处于静音/媒体音量为 0；点气泡下方「听 Mia 说」；iOS 可能阻止自动播放，手动点一次即可。 |

不要为了排查把 Key 打印到日志、前端页面或错误响应。当前 `ProviderError` 的文案不含密钥。
