# 测试与验收记录（v0.3 / v0.3.1）

测试时间：2026-12-18（v0.3）+ 2026-12-19（v0.3.1 本地 Whisper）。环境：Windows + Python 3.12.14（项目 `.venv`）+ Node.js 24 + Microsoft Edge（Playwright Core 1.66.1，无头模式）。

## 结果总览

| 检查 | 命令 / 场景 | 结果 |
|---|---|---|
| 后端 / 业务契约 / 免费模型适配器 / 本地 ASR | `.\.venv\Scripts\python -m pytest -q` | **152 passed**（v0.3 新增 9 个 GLM 适配器与回退测试；v0.3.1 新增 4 个本地 Whisper provider/接线测试） |
| 零 Key 手机端端到端 | `node tests\ui-check.mjs`（`127.0.0.1:8000`） | **通过，27 个编号截图 + 2 张 375 小屏截图** |
| 完整实时语音回环（假麦克风、假 Provider） | `node tests\ui-live-check.mjs`（假实时服务 `:8001`） | **通过** |
| 免费 GLM 模式前端（假 Provider，无 ASR/TTS Key） | `node tests\ui-free-check.mjs`（假服务 `:8002`, `ECHO_FAKE_MODE=free`） | **通过，3 张截图** |
| 免费本地 Whisper 麦克风识别（真实模型 + 假麦克风 + 假 LLM） | `node tests\ui-local-asr-check.mjs`（假服务 `:8003`, `ECHO_FAKE_MODE=local`） | **通过，2 张截图；真实转写成功** |
| 本机真实 Whisper 转写 API | POST `/api/transcribe`（`static/audio/mock/cafe-1.mp3`） | **通过，约 2.51 s；返回完整英文转写** |
| 真实智谱端点连通 + 错误映射 | 无效测试 Key 走 `scripts/check_zhipu.py` | **通过**：真实端点返回 401，被映射成 `provider_auth`，没有产生模型费用 |
| 用户真实智谱 Key 的对话 / 复盘 | 用户填入 Key 后运行 `python -m scripts.check_zhipu` | **部分通过**：真实 `glm-4.7-flash` 教练回复成功；随后复盘请求遇到智谱 `429 该模型当前访问量过大`（免费档限流），完整两步 smoke 待限流恢复后重跑；Key 有效，非 401 |
| 真实 iPhone 真机 | 按 `docs/DEPLOYMENT.md` 清单人工验收 | **待真机验收**；本机没有真机可自动操作 |
| Docker 构建 | `docker build -t echo-coach .` | 本机无 Docker，**未执行** |

## 后端 / 契约测试（152 个）

v0.2 的 139 个测试继续通过；新增 `tests/test_zhipu_provider.py` 的 9 个测试：

- `auto` 模式在存在 `ZHIPU_API_KEY` 时选 `zhipu` / `glm-4.7-flash`；只有硅基 Key 时仍选旧 SiliconFlow 全链路；`ECHO_MODE=demo` 强制演示。
- 智谱请求契约：正确 URL `/api/paas/v4/chat/completions`、Bearer、`model=glm-4.7-flash`、`stream=false`、`response_format={"type":"json_object"}`、`thinking={"type":"disabled"}`、消息顺序正确、结构化纠错原文 grounding。
- 首次非法 JSON 时带纠正提示自动重试一次并成功；最终失败返回 `provider_invalid_output`。
- 第 4 轮强制 `closing=true` + 清空 `next_goal`；不可验证的纠正被丢弃；复盘评分按 completeness/accuracy/range 排序。
- 401→`provider_auth`、429/1302→`provider_rate_limit`、404→`provider_bad_request`。
- 仅智谱 Key 的服务健康：`mode=live`、`provider=Zhipu GLM`、`model=glm-4.7-flash`、`voice=browser-tts`、`features={llm:live, asr:unavailable, tts:browser}`；回复 `audio=None`；`/api/transcribe` → `asr_unavailable`，`/api/speak` → `tts_browser`。
- 智谱 + SiliconFlow 两个 Key 时：`provider=Zhipu GLM + SiliconFlow Voice`、features 全部 live、语音 provider 已接线。
- v0.2 原有 139 个测试（四场景/20 音频/严格 JSON/复盘/108 种学习路径/硅基 provider）全部回归通过。
- v0.3.1 新增 4 个（`tests/test_local_whisper.py`）：本地 Whisper 将临时 WAV 传给模型并清理、缺少模型时给出 `setup_local_asr` 指引、`CoachService` 接线为 `llm=live / asr=live / tts=browser` 且 `speak→tts_browser`、模型加载失败不影响文字练习（回退 `asr=unavailable` + notice）。

## 零 Key 端到端：欢迎 → 账号 → 学习闭环（27 张编号截图）

全新浏览器上下文，从第一次打开始：

1. **欢迎页**：品牌、价值文案、三张能力卡、登录/注册按钮；无横向溢出；截图 `01-welcome.png`。
2. **注册页**：4 个字段；填不一致两次密码 + 勾选同意提交，内联报错「两次输入的密码不一致」；修正后注册成功，自动进入学习诊断。验证 `echo.users.v1` 只含哈希（64 hex 加盐 PBKDF2）、salt 32 hex，不含明文；`echo.session.v1` 有 userId；截图 `02-register.png`。
3. **v0.2 学习闭环**：4 问诊断 → 学习画像（7 项）→ DAY1 英文会议发言 4 轮 → 81 分复盘 → 自动收 3 个错题 + DAY1 打卡 → DAY2 错题回炉 → 第一题「还不熟」其余「掌握了」→ 重练 1 个 → 全部掌握 → DAY3。所有旧闭环断言在**按账号 scoped 的 storage 键**上通过，截图 `03`–`16`。
4. 旧功能回归：文字回答咖啡店场景、历史记录打开保存的复盘、设置开关读写、清空 records 后错题仍在；截图 `17`–`22`。
5. **账号卡**：显示昵称 Lin / lin@example.com / 退出登录；退出确认后回到欢迎页，`echo.session.v1` 为空，但 `users` 与该账号的 3 个错题仍在；截图 `23-profile-account.png`、`24-logout-confirm.png`。
6. **登录**：登录页无昵称/确认密码字段；错误密码不进入应用并显示统一提示；正确密码重新进入原账号首页，7 天路径仍为 DAY3、错题仍 3 个、已清空的记录仍为空；截图 `25-login.png`、`26-home-after-login.png`。
7. **同浏览器第二个账号**：退出 Lin → 注册 `second@example.com` → 进入诊断，scoped records/mistakes/learner 均为空，跳过诊断后的「我的」显示「先定制属于你的学习路径 / 0 次练习」；退出后再登录 Lin 仍恢复其原数据；截图 `27-second-account-isolated.png`。
8. **375×667 新上下文**：欢迎页、注册页、学习诊断均无横向溢出；注册后仍可「暂时跳过」进入静态首页与学习路径入口；额外截图 `welcome-375.png`、`onboarding-375.png`。
9. 全程 `pageerror` / `console.error` 为 0。

## 免费 GLM 模式浏览器链路（3 张截图）

`tests/fake_live_server.py` 设置 `ECHO_FAKE_MODE=free`，用真实 `CoachService` + 本地假 Provider（不发起外部模型请求），`Settings(zhipu_api_key=..., siliconflow_api_key="")`，验证前端对 `llm=live / asr=unavailable / tts=browser` 的真实分支：

- 注册 → 跳过诊断 → 首页 `AI 在线`；我的页显示 `Zhipu GLM`、`真实对话 · 文字回答 · 浏览器朗读`、`glm-4.7-flash` 与说明文案。
- 进入咖啡店：无 `#talk-btn`、无语音录制区；显示「免费模型 · 文字模式」标签和说明「已接入真实免费模型…配置语音服务后可按住说」。
- 开场消息带朗读按钮；用测试 stub 的 `speechSynthesis` 验证 `autoRead` 调用了 `en-US` 英文 voice，并朗读开场文本。
- 文字输入回答后调用 `/api/reply`，收到新教练回复并显示浏览器朗读按钮；`autoRead` 自动朗读新回复。证明 `/api/transcribe`、`/api/speak` 没有被调用——不误触发付费语音。
- 截图：`test-results/ui-free/01-profile-free-model-status.png`、`02-free-mode-session.png`、`03-free-mode-reply-browser-tts.png`。

## 完整实时语音回归（3 张截图）

`tests/fake_live_server.py` 默认模式（`siliconflow_api_key` + `FakeLiveProvider`）验证 v0.3 账号接入没有破坏旧实时链路：

- 注册 → 跳过诊断 → `AI 在线` → 进入咖啡店 → 假麦克风按住 1.1 秒、按钮进入录音态 → 上传原始音频 → 假 ASR → 假结构化回复 → 假 TTS 播放；之后切换文字输入第二轮。截图在 `test-results/ui-live/`。

## v0.3 发现/处理的问题

- 新增账号门禁后，旧 UI 测试直接等待学习诊断会失败；已更新 `ui-check/ui-live-check/ui-free-check`，新增共享注册 helper，并同步所有存储断言到按账号 scoped key。
- 第二账号测试防止 localStorage 全局键串数据：现在每个账号的数据独立，并且第一账号的旧 v0.2 数据会在本机首次注册时迁移过去（迁移逻辑在 `adoptLegacyData`）。
- 免费模型分支特意验证不出现「按住说」假入口，也不调用 `/api/transcribe`、`/api/speak`；避免在只有免费文本模型时误导用户。
- 文案/文档将「零 Key 演示」「免费 LLM 模式」「完整语音模式」分开写，不能用前者的测试结果冒充后者真实调用。

## v0.3.1 免费本地 Whisper 麦克风识别（2026-12-19）

- 同样用用户的智谱 Key 直接调用 `glm-asr-2512`，真实端点返回 `429 {"error":{"code":"1113","message":"余额不足或无可用资源包,请充值。"}}`。官方定价页显示 ASR 约 0.012 元/分钟，不是免费档；因此不采用，改成本地 Whisper。
- 在本机安装 `faster-whisper 1.2.1`、`ctranslate2 4.9.4` 等（`requirements-local-asr.txt`，Windows/Python 3.12 固定版本）。过程中发现 PyAV 19 与 faster-whisper 1.2.1 的 `metadata_errors` 参数不兼容，改用 PyAV 16.1.0；开始转写时 onnxruntime 原生崩溃，所以本地路径关闭可选 VAD，不加载 onnxruntime，模型本身正常。
- 下载 `Systran/faster-whisper-small.en` 至 `.models/whisper-small.en`，大小约 483 MB；不放入发布 zip。`.env` 已设 `LOCAL_WHISPER_MODEL_PATH=.models/whisper-small.en`、`LOCAL_WHISPER_THREADS=8`。
- 真实本机模型：加载约 1.0–1.5 s；5.57 s 音频 2.33 s，7.37 s 2.46 s，10.2 s 2.48 s，6.46 s 2.09 s。输出与音频内容一致（详见 `docs/LOCAL_ASR.md`）。
- 真实运行中的 `/api/health`：`version=0.3.1, mode=live, provider=Zhipu GLM, features={llm:live, asr:live, tts:browser}, voice=browser-tts`；`/api/transcribe`（真实 mp3 上传）约 2.51 s，返回 `Got it! One medium latte with oat milk. Would you like that hot or iced?`。
- `ui-local-asr-check.mjs`：Chromium `--use-file-for-fake-audio-capture` 把 `cafe-1.mp3` 转的 WAV 当麦克风输入；真实按住录音按钮、上传、`/api/transcribe` 真实本地 Whisper 输出文字，`/api/reply` 使用本地假 Provider 返回（不花 LLM 费用）；未调用 `/api/speak`。截图 `test-results/ui-local/01-local-whisper-recording.png`、`02-local-whisper-reply.png`。
- 原有 27 张 UI、3 张 free、3 张 live 截图流程是 v0.3 在较早时点采集的；本地 Whisper 新增了 `docs/LOCAL_ASR.md` 与 `ui-local-asr-check.mjs`，没有重写旧截图。

## 仍未自动验证 / 已知边界

- 用户 Key 已填并实测：真实免费模型 **第一条教练回复成功**；之后复盘时遇到智谱 `429 当前访问量过大`（免费模型限流），所以完整的对话+复盘两步 smoke 尚未在本机一次通过。不要把它写成“完整真实链路已全部通过”。
- 账号只是本机 localStorage 程序：没有服务端账号、邮箱/短信验证、密码找回、OAuth、多端同步或安全审计；密码虽用 PBKDF2 加盐哈希，但不能替代生产认证系统。详见 `docs/ACCOUNTS.md`。
- 浏览器朗读依赖系统英文语音包和浏览器手势策略；iOS Safari 首次自动朗读可能被拦截，点击「听 Mia 说」即可。Headless 测试使用 speechSynthesis stub 验证调用路径，未验证 iPhone 实际发声质量。
- 麦克风识别现在由本地 Whisper 真实工作（已验证）；神经 TTS 仍使用浏览器朗读，若需更好听可再配 `SILICONFLOW_API_KEY`。SiliconFlow 的托管 ASR/TTS 真实成功调用仍需真实 Key。
- 免费模型的价格、限流、可用性由智谱控制；当前依据是 2026-12-18 的官方文档，后续变动以控制台为准。
- Pro 没有真实支付；复习是二值自评，不是间隔重复算法；周报是本地统计，不是 AI 深度报告；没有声学发音评分。
- 真机 iPhone、Docker build 仍未验证。
