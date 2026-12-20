# 免费麦克风识别：本机 Whisper（v0.3.1）

## 结论

现在 EchoCoach 的实时链路是：

```text
按住麦克风录音
  → 浏览器上传短音频
  → 本机 faster-whisper small.en 转写（不发送到语音识别 API）
  → 智谱 GLM-4.7-Flash 真实教练回复 / 纠错
  → 浏览器英文语音朗读
```

- **不花语音识别费**，不需要新增 Key；用的是本机 CPU。
- 录音仍会作为对话内容发送给智谱模型（用于生成回复与复盘）；只有 Whisper 转写这一步在本机运行。
- TTS（Mia 朗读）仍然是浏览器 `speechSynthesis`；如果追加 `SILICONFLOW_API_KEY`，则改用 SiliconFlow 的神经 TTS，并按原来的 `speech_live` 路径走。
- 只配置 `ZHIPU_API_KEY`、不配置 `LOCAL_WHISPER_MODEL_PATH` 时，仍回退到“免费文本模型 · 文字回答 + 浏览器朗读”。

## 为什么没用智谱的 GLM-ASR-2512

同一个智谱 Key 也能调用 `glm-asr-2512`，接口是 `POST https://open.bigmodel.cn/api/paas/v4/audio/transcriptions`。实测该账号返回：`429 {"error":{"code":"1113","message":"余额不足或无可用资源包,请充值。"}}`。官方价格页显示 GLM-ASR-2512 输入约 `16 元/百万 Token`（约 **0.012 元/分钟**，来源：[GLM-ASR-2512](https://docs.bigmodel.cn/cn/guide/models/sound-and-video/glm-asr-2512) / [API 定价](https://docs.bigmodel.cn/cn/guide/start/pricing.md)）。它不是免费档，需要先充值。因此本机改为**完全免费的本地 Whisper small.en**；如果以后愿意充值，也可以再接 GLM-ASR。

## 本机已经配置了什么

- 项目虚拟环境已安装 `faster-whisper 1.2.1`、`ctranslate2 4.9.4` 等；
- 模型已下载到 `.models/whisper-small.en/`：`config.json`、`tokenizer.json`、`vocabulary.txt`、`model.bin`（约 **483 MB**，来源 `Systran/faster-whisper-small.en`，经 `hf-mirror.com` 直链下载）；
- `.env` 已增加：

  ```dotenv
  LOCAL_WHISPER_MODEL_PATH=.models/whisper-small.en
  LOCAL_WHISPER_THREADS=8
  ```

- 当前 `/api/health` 返回：`mode=live`、`features={llm:live, asr:live, tts:browser}`、`voice=browser-tts`、`provider=Zhipu GLM`；可开始真实按住说话。

## 实测（本机 Windows、16 逻辑线程、CPU int8）

真实模型转写（非模拟）：

| 示例音频 | 音频时长 | 转写耗时 | 转写结果（节选） |
|---|---|---|---|
| `cafe-1.mp3` | 5.57 s | 2.33 s | “Got it! One medium latte with oat milk. Would you like that hot or iced?” |
| `cafe-2.mp3` | 7.37 s | 2.46 s | “Of course, I'll make it half sweet. Anything to eat with that? …” |
| `interview-1.mp3` | 10.2 s | 2.48 s | “Nice to meet you, Shanu. That's a clear introduction. Now, could you tell me about a project …” |
| `standup-1.mp3` | 6.46 s | 2.09 s | “Thanks! The testing numbers sound useful. Are there any risks to the Friday beta launch?” |

- 模型加载约 1.0–1.5 秒；4 段转写总耗时约 9.4 秒（不含加载）。
- **浏览器按住说话实测**：用 `ui-local-asr-check.mjs` + Chromium 假麦克风播放 `cafe-1.mp3`，UI 按真实录音 → 上传 → `/api/transcribe` → 本地 Whisper 识别 → `/api/reply` 走完，识别结果包含 “medium latte with oat milk … hot or iced”。LLM 回复部分用本地假 Provider，不花钱；转写是真实本机模型。
- 实测直接 POST `/api/transcribe`（`cafe-1.mp3`）约 **2.5 秒**，返回：`Got it! One medium latte with oat milk. Would you like that hot or iced?`
- 后端 152 个测试通过，包括本地 ASR 接线、临时文件清理、缺模型时回退文字模式等。

## 重新安装 / 排错

要求：Windows x64 + Python 3.12（本项目当前环境）。模型下载约 480 MB，只需一次。

```powershell
cd E:\DeepSeek\WorkPlace\echo-coach
.\.venv\Scripts\python.exe -m pip install -r requirements-local-asr.txt
.\.venv\Scripts\python.exe -m scripts.setup_local_asr
```

若安装依赖时 pip 解析卡住，可逐个包 `--no-deps` 安装，或参考 `requirements-local-asr.txt` 的精确版本；本项目已安装完成，不需要再次执行。`scripts/setup_local_asr.py` 会优先使用 `HF_ENDPOINT`（默认 `https://hf-mirror.com`）直接下载四个模型文件并做一次真实转写自检。

若模型路径为空/文件损坏：服务不会崩，健康接口会退回 `asr=unavailable`、`tts=browser` 并在 notice 中说明；可以继续文字练习，或按上面的步骤修复。

## 限制

- 模型是 **small.en**：只适合英语口音/表达（不是多语言模型）；不是声学发音评分工具，只给转写文本。
- 测试环境 CPU int8，加载约 1 秒、5–10 秒音频转写约 2–3 秒；低配电脑/手机浏览器（本地模型跑在服务器 Windows 上，手机只是客户端）可能更慢。
- 没有开启 VAD（可选 VAD 会加载 onnxruntime，本机该版本崩溃，且短句不需要）；过长的空白/长录音可能带来额外耗时。练习录音由前端限制在 4 轮、单轮短回答。
- 模型文件 `.models/` 不进发布包（Git 与 zip 都排除），需要时用脚本下载一次；打包不是换电脑即用麦克风。
- Docker 镜像默认也不包含模型和 `faster-whisper` 依赖；当前免费麦克风是针对本机 Windows 预览配置。容器部署若也要本地 ASR，需要把 `requirements-local-asr.txt` 安装进镜像、复制模型并下载模型文件，目前尚未为 Docker 验证。
- 录音/转写日志不会保存到磁盘（转写临时 wav 用后删除）；上传的录音内容还会送给智谱 GLM 生成回复与复盘，隐私说明仍适用。
