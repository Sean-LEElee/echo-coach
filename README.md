# EchoCoach · 回声口语

[![tests](https://github.com/Sean-LEElee/echo-coach/actions/workflows/tests.yml/badge.svg)](https://github.com/Sean-LEElee/echo-coach/actions/workflows/tests.yml)

> 48 小时 MVP 的 v0.3.1：**欢迎页 + 本机账号登录/注册 → 学习诊断与 7 天路径 → 自动错题复习 → Pro 原型**，接入真正免费的 **智谱 GLM-4.7-Flash** 与**本机 Whisper 麦克风识别**。

> **只想知道怎么打开、看哪里？** 先看 [START_HERE_INTERVIEWER.md](START_HERE_INTERVIEWER.md)（面试官查看指南）。

![EchoCoach 欢迎页](docs/screenshots/01-welcome.png)

这是一次**产品与体验层面的逆向复刻**：拆解 Speak 的对话式入学访谈、个性化课程、错题复习、连续学习和会员方案，再用自己的界面、代码和公开 AI 接口重建。不反编译 Speak，不复制其品牌、素材、课程内容或私有接口。本项目与 Speak 官方无关。

## v0.3 已实现的账号与学习闭环

```text
首次打开 → 欢迎页 → 注册 / 登录
  → 首访 4 问学习诊断
  → 学习画像 + 7 天路径（4 次场景 + 3 次错题复习）
  → 完成今日场景对话 → 结构化纠错 + 复盘
  → 纠错自动进入错题本 → 复习 → 掌握
  → 路径自动推进到下一项
  → Pro 方案页 / 本地 7 天体验 → 学习周报
```

| 模块 | 能演示什么 |
|---|---|
| **欢迎与登录注册** | 首次打开先见品牌欢迎页；注册昵称/邮箱/密码并校验，登录基于邮箱 + 密码；退出/重新登录、账号卡；每账号学习数据独立（本机） |
| **首访学习诊断** | 4 个问题：目标（面试/职场/日常）、自评起点、首要改善点、每日时长；后端按规则生成学习画像与 7 天路径 |
| **学习画像与路径** | 每个目标生成 4 次真实场景 + 3 次错题回炉；首页显示「今日任务 · DAY n」，抽屉查看完整路径，进度自动推进 |
| **4 个场景** | 面试自我介绍、咖啡店点单、酒店入住、**英文会议发言**（新增职场场景）；每个 4 轮 |
| **纠错 → 错题本** | 每轮纠错在复盘生成时自动写入错题本，记录来源场景、错误类型、出现次数、是否掌握 |
| **错题复习** | 「回忆 → 显示更自然的表达 → 还不熟 / 掌握了」；底部导航有 4 个入口并显示待复习角标 |
| **学习统计** | 练习次数、开口轮数、平均表现；复习页显示待复习 / 已掌握 / 累计错题 |
| **Pro 方案原型** | 免费/Pro 对比、¥39/月演示定价、7 天本机体验、明确标注不扣款、不收集银行卡；「Pro 学习周报」为体验解锁的真实新功能 |
| **免费真实模型** | 默认自动接入智谱 **GLM-4.7-Flash**（官方定价输入/输出免费、200K 上下文、国内直连、OpenAI 兼容 JSON）；配 `ZHIPU_API_KEY` 即有真实对话、纠错、复盘 |
| **免费麦克风识别** | 本机 Whisper `small.en`（faster-whisper，CPU int8）：按住说 → 本地转写 → 智谱 GLM 回复；不用 ASR API、不按分钟收费，录音转写在本机完成；项目已下载好模型并配置在 `.env` |
| **可选神经语音** | 配 `SILICONFLOW_API_KEY` 后使用托管 ASR 与 CosyVoice 朗读；没有时用免费本地 Whisper + 浏览器英文朗读；不配任何 Key 仍是零 Key 演示模式 |

### 从视频拆解到功能落地

从 Speak 的 4 分 18 秒录屏中提炼出的最大价值不是“再加一个聊天框”，而是这条商业闭环：**对话式入学访谈 → 给出个性化反馈/路径 → 每日练习 → 复习错题 → 让用户持续回来 → 解锁付费权益**。

v0.2 学习闭环与后续规划见 [docs/GROWTH_LOOP.md](docs/GROWTH_LOOP.md)；免费模型选型与接入见 [docs/FREE_MODEL.md](docs/FREE_MODEL.md)；本机账号边界见 [docs/ACCOUNTS.md](docs/ACCOUNTS.md)。

## 手机界面

| 首开欢迎页 | 注册账号 | 学习诊断 |
|---|---|---|
| ![欢迎页](docs/screenshots/01-welcome.png) | ![注册](docs/screenshots/02-register.png) | ![学习诊断](docs/screenshots/03-onboarding-goal.png) |

| 学习画像与 7 天路径 | 今日任务 | 对话中的结构化纠错 |
|---|---|---|
| ![学习画像](docs/screenshots/04-learning-profile.png) | ![今日路径](docs/screenshots/05-home-today-path.png) | ![纠错](docs/screenshots/08-workplace-correction.png) |

| 复盘自动收进错题本 | 错题复习 | 账号与路径进度 |
|---|---|---|
| ![复盘](docs/screenshots/09-summary-with-learning-loop.png) | ![复习](docs/screenshots/12-review-answer.png) | ![我的](docs/screenshots/23-profile-account.png) |

| Pro 方案（演示定价） | Pro 学习周报 | 免费真实模型模式（无语音 Key） |
|---|---|---|
| ![Pro](docs/screenshots/19-paywall.png) | ![周报](docs/screenshots/21-pro-weekly-report.png) | ![免费模型模式](docs/screenshots/29-free-mode-session.png) |

更多：[7 天路径抽屉](docs/screenshots/06-seven-day-path-sheet.png)、[第 2 天错题回炉](docs/screenshots/10-home-day-2-review.png)、[复习提问](docs/screenshots/11-review-question.png)、[复习完成](docs/screenshots/14-review-complete-final.png)、[已掌握错题本](docs/screenshots/15-review-hub-mastered.png)、[免费模型状态](docs/screenshots/28-free-model-status.png)、[浏览器的免费模式回复](docs/screenshots/30-free-mode-reply.png)、[退出登录确认](docs/screenshots/24-logout-confirm.png)、[登录后恢复学习进度](docs/screenshots/26-home-after-login.png)、[第二账号数据隔离](docs/screenshots/27-second-account-isolated.png)、[实时模式录音](docs/screenshots/31-live-recording.png)、[本地 Whisper 按住说](docs/screenshots/34-local-whisper-recording.png)、[本地 Whisper 识别后回复](docs/screenshots/35-local-whisper-reply.png)。

## 本地运行（零 Key 演示模式）

要求：Python 3.12+。Node 只用于可选的浏览器 UI 测试，应用运行不需要 Node。

**Windows PowerShell：**

```powershell
cd echo-coach
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux：**

```bash
cd echo-coach
python3 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

打开 <http://127.0.0.1:8000>。第一次进入是欢迎页：先注册本机账号（昵称、邮箱、密码）再进入 4 步学习诊断（3 分钟），也允许「暂时跳过」直接体验自由练习。登录、退出、重新登录均已可操作，学习进度按账号分开保存。

> 若是在这次交付的同一台 Windows 机器上，`.venv` 已装好依赖，可直接从项目目录运行 `.\\.venv\\Scripts\\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`。项目目录里的 `.env` 仍为空时是演示模式。

### 演示模式的推荐走线

1. 首次打开欢迎页 → 注册新账号（也可退出后在登录页用同一邮箱登录）→ 进入学习诊断。
2. 选择「职场沟通 → 能完成简单对话 → 语法更准确 → 10 分钟」→ 查看学习画像 → 进入 7 天路径。
3. 首页「今日任务 · DAY 1」→ 开始今日练习 → 用 4 条示例回答完成「英文会议发言」→ 查看复盘。
4. 返回首页：任务自动变成「DAY 2 · 错题回炉」，底部「复习」出现 3 个待复习角标；复盘自动收进 3 个错题。
5. 开始复习：看错句 → 先自己小声改 → 显示更自然表达 → 点「掌握了 / 还不熟」；完成后路径推进到 DAY 3。
6. 我的 → 账号卡可退出/重新登录 → Pro 方案 → 开启 7 天本机体验 → 查看 Pro 学习周报。

这条闭环全部可离线于外部 AI 服务、无需 API Key 完成。

## 接上免费真实 AI（一个智谱 Key）

1. 在 [智谱开放平台](https://bigmodel.cn) 注册，在 [API Keys](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) 新建**标准 API Key**（不是 Coding Plan Key）。
2. 复制 `.env.example` 为 `.env`，填入（只放服务端，不要发在聊天里）：

   ```dotenv
   ECHO_MODE=auto
   ZHIPU_API_KEY=sk-你的智谱key
   ```

3. 重启服务，看「我的」：`AI 在线` / `Zhipu GLM` / `glm-4.7-flash`，状态标签含「真实对话 · 语音识别 · 浏览器朗读」即表示本地 Whisper 已加载；进入场景会出现「按住说」。再跑真实模型冒烟（两个小请求，免费）：

   ```powershell
   .\.venv\Scripts\python -m scripts.check_zhipu
   ```

   **截至 2026-12-18 官方价格表显示 GLM-4.7-Flash 输入/输出免费、200K 上下文**；免费额度、限流与实名要求以控制台为准。详见 [docs/FREE_MODEL.md](docs/FREE_MODEL.md)。

4. **免费麦克风识别**（当前这台机器已装好）：需要在新机器上重新安装时，执行 `.\.venv\Scripts\python -m pip install -r requirements-local-asr.txt`，再执行 `.\.venv\Scripts\python -m scripts.setup_local_asr` 下载约 480MB 模型；`.env` 保持 `LOCAL_WHISPER_MODEL_PATH=.models/whisper-small.en`。模型与实测见 [docs/LOCAL_ASR.md](docs/LOCAL_ASR.md)。

5. （可选）想要神经 TTS 或托管 ASR，再在 `.env` 加 `SILICONFLOW_API_KEY=...` 并重启；会变成智谱免费 LLM + SiliconFlow 语音的混合模式。没有 Key 不影响当前免费本地 Whisper + 浏览器朗读。完整硅基路线、计费估算和模型选择见 [docs/API_SETUP.md](docs/API_SETUP.md)。

> **边界：** 学习诊断/7 天路径/错题本/复习/Pro 体验/周报仍是本地规则与本机数据；免费模型只负责对话、纠错、复盘。账号是本机账号，不接服务端、不发邮件验证码；Pro 没有接支付；周报不是 AI 深度报告。

## 部署到 iPhone 演示

iPhone Safari 需要 **HTTPS** 才能使用麦克风。最快用临时 Cloudflare 隧道，或在任意容器平台用自带 [Dockerfile](Dockerfile) 部署。

详见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)（临时隧道、容器、真机检查清单、现场应急、原生 IPA 边界）。

## 架构

```mermaid
flowchart LR
    iPhone["iPhone Safari / PWA"] -->|"HTTPS · 录音原始字节"| API["FastAPI 单进程"]
    API --> Static["静态前端 HTML/CSS/JS + PWA"]
    API --> Service["CoachService 对话 / 复盘编排"]
    API --> Plan["plans.py 7 天路径规则引擎"]
    Service -->|"demo"| Mock["MockProvider 预置脚本 + 20 段音频"]
    Service -->|"free · text"| GLM["ZhipuProvider · GLM-4.7-Flash"]
    Service -->|"free · mic"| Whisper["LocalWhisperProvider · small.en 本机转写"]
    Service -->|"optional voice"| SF["SiliconFlowProvider · ASR/TTS"]
    SF --> Chat["/chat/completions · Qwen3.5-27B"]
    SF --> ASR["/audio/transcriptions · Qwen3-ASR"]
    SF --> TTS["/audio/speech · CosyVoice2"]
    Static --> Local["localStorage：账号 + 每账号独立的学习数据"]
```

一轮实时语音：录音 → 原始字节上传 → 服务端 ffmpeg 转 16k 单声道 WAV → **本机 Whisper small.en** 转写 → 智谱 GLM 返回严格 JSON → 校验/纠错原文 grounding → 浏览器朗读（或可选神经 TTS）→ 播放。ASR 在本机完成，不调用外部语音识别 API。

学习数据全部存在浏览器本机，并按账号隔离：

- `echo.users.v1` / `echo.session.v1`：本机账号注册表（PBKDF2 加盐哈希）与当前登录 id
- `echo.records.v1.<userId>`：每次练习复盘
- `echo.learner.v1.<userId>`：首访答案、7 天路径、已完成任务 ID
- `echo.mistakes.v1.<userId>`：错题、来源、复习次数、掌握状态
- `echo.subscription.v1.<userId>`：Pro 本地体验状态（7 天到期）
- `echo.settings.v1.<userId>`：自动朗读、中文辅助

没有服务端账号与云端同步，适合本地演示；换浏览器或清站点数据会看不到账号。账号流程与边界见 [docs/ACCOUNTS.md](docs/ACCOUNTS.md)。

## 关键取舍

- **先做闭环深度，再做功能宽度**：新增的每个模块都接入已有练习状态机，不是孤立页面；错题和路径会真随练习结果改变。
- **起点是自评，不冒充正式测评**：学习画像明确写「自评起点，不是正式等级证书」。没有伪造“某月某日达到高级英语”的保证。
- **诊断规则透明、可测试**：108 种目标×起点×重点×时长组合都有后端测试，不靠 LLM 随机生成路径。
- **没有声学发音评分**：复盘仅基于文字；仍不评价口音、语调。实时语音能用的是 ASR 转写质量。
- **Pro 是商业模式原型**：明示演示定价、不会扣款、规划中权益未实现；本地体验让“Pro 学习周报”真实可打开，演示后可在「我的」里恢复免费版。
- **不把彩排演示说成真实 AI**：右上角「演示模式」=预置脚本；「AI 在线」=真实服务。两条链路均可完整讲产品。
- **免费不是假装免费**：GLM-4.7-Flash 官方定价页明示免费（以厂商实时的控制台/协议为准）；麦克风用本机 Whisper（无按分钟费用、录音转写在本机，模型约 480MB 需下载一次）。只下载文本模型、不做本地 Whisper 时，界面会诚实退回“文字模式”，不会假装能用麦克风。真正付费的托管 ASR/神经 TTS 永远是可选项。
- **账号流程是原型，不冒充生产认证**：密码只在本机做 PBKDF2 哈希、数据按账号分桶；没有服务端、邮箱验证、找回密码和跨端。演示时主动说明，比藏起来更可信。

## 测试

```powershell
# 后端、路径引擎与接口契约
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
.\.venv\Scripts\python -m pytest -q

# 手机端端到端 UI（需要本地服务在 8000、Edge、Node 18+）
npm install
node tests\ui-check.mjs

# 完整实时语音回环（假麦克风、假 Provider，不消耗真实 API）
# 终端 A：python tests/fake_live_server.py
$env:ECHO_BASE_URL = "http://127.0.0.1:8001"
node tests\ui-live-check.mjs

# 免费 GLM 模式（无语音 Key）：文字回答 + 浏览器朗读
# 终端 A（PowerShell）：$env:ECHO_FAKE_MODE='free'; $env:ECHO_FAKE_PORT='8002'; python tests\fake_live_server.py
$env:ECHO_BASE_URL = "http://127.0.0.1:8002"
node tests\ui-free-check.mjs

# 免费本地 Whisper 真实转写（假 LLM，不花 API 钱；用假麦克风播放 cafe-1 音频）
# 终端 A：$env:ECHO_FAKE_MODE='local'; $env:ECHO_FAKE_PORT='8003'; python tests\fake_live_server.py
# 需先有 test-results/ui-local/fake-mic-cafe.wav（可用 ffmpeg 从 static/audio/mock/cafe-1.mp3 转 48k 单声道 WAV）
$env:ECHO_BASE_URL = "http://127.0.0.1:8003"
node tests\ui-local-asr-check.mjs
```

v0.3.1 测试结果见 [docs/TEST_REPORT.md](docs/TEST_REPORT.md)：**152 个后端测试**、**27 个编号手机端 UI 截图流程**（另含 375 小屏检查）、**假麦克风实时模式回归**、**免费模型浏览器的文字/朗读链路**、**真实本机 Whisper 的录音→识别→回复浏览器链路**均通过。真实智谱账户成功返回与真实 iPhone 真机仍需用户按清单验收（不会把 Mock 测试说成真实调用；真实智谱端点的 401 已实测；本机 Whisper 真实转写已实测）。

## 目录

```text
echo-coach/
├─ app/
│  ├─ main.py                    FastAPI 路由（对话/识别/计划/复盘）与静态资源
│  ├─ service.py                 模式 / 轮次 / 音频 / 复盘编排
│  ├─ plans.py                   v0.2 学习画像与 7 天路径规则引擎
│  ├─ scenarios.py               4 个场景、预置脚本、复盘
│  ├─ prompts.py                 对话与复盘的严格教学提示词
│  ├─ schemas.py                 Pydantic 数据结构
│  └─ providers/                 MockProvider / ZhipuProvider / SiliconFlowProvider
├─ static/
│  ├─ index.html / css / js      无构建步骤的移动端 PWA（约 3,600 行原生 JS）
│  ├─ icons/ audio/mock/        原创图标、20 段预置演示音频
│  ├─ manifest.webmanifest / sw.js
├─ docs/                         视频拆解、增长闭环、采购、部署、演示稿、测试
├─ scripts/                      图标/音频生成、真实 API 冒烟
├─ tests/                        152 个 pytest + 四套 Playwright UI 回归
├─ requirements.txt / Dockerfile / .env.example
```

## 文档索引

- [GROWTH_LOOP.md](docs/GROWTH_LOOP.md)：从 Speak 录屏看到的产品结构、v0.2 落地映射、下一步业务路线
- [FREE_MODEL.md](docs/FREE_MODEL.md)：为什么选免费 GLM-4.7-Flash、三步骤、真实能力边界与限制
- [LOCAL_ASR.md](docs/LOCAL_ASR.md)：免费本地 Whisper 麦克风识别：安装、实测速度/准确度、隐私与限制
- [ACCOUNTS.md](docs/ACCOUNTS.md)：欢迎/注册/登录/退出的流程、数据隔离与生产化边界
- [REVERSE_ENGINEERING.md](docs/REVERSE_ENGINEERING.md)：Speak 产品拆解、复刻边界、答辩话术
- [DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)：3 分钟面试演示逐字稿与追问回答
- [API_SETUP.md](docs/API_SETUP.md)：API 采购、费用估算、效果判断与升级方案
- [DEPLOYMENT.md](docs/DEPLOYMENT.md)：部署到 iPhone 演示与应急清单
- [TEST_REPORT.md](docs/TEST_REPORT.md)：测试结果、未验证边界与修补记录

## 生产化路线（明确还没做）

1. **真实支付与权益网关**：现在只是本地演示按钮与 `localStorage`，没有订单、支付回调、退款、订阅合规。Pro 场景包与 AI 深度周报也仍是规划。
2. **真实间隔重复**：现在“掌握了”是二值自评并移出待复习；下一步按 1/3/7 天间隔、题目难度与遗忘曲线调度。
3. **发音测评**：接入音素级语音测评，与表达准确拆开；不能拿 ASR 转写质量冒充发音分。
4. **真实账号与多端同步**：目前只有本机账号；生产化需要服务端用户库、邮箱/短信验证/OAuth、密码重置、服务端持久化、隐私与数据删除、企业管理员权限、费用限制。
5. **更深的 B 端业务**：行业场景包（生物医药、外贸、客服）、企业自传资料生成场景、团队学习看板，才是更容易收到企业预算的方向。
