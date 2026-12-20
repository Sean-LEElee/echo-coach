# EchoCoach 回声口语 · 面试官查看指南

> 版本：v0.3.1 · 48 小时 MVP · 独立教学演示项目，与 Speak 官方无关

GitHub 仓库：<https://github.com/Sean-LEElee/echo-coach>

这是一个**移动端 AI 口语陪练 PWA**：用 Speak 的录屏反推产品结构，重新设计并实现了一个从“首次注册”到“看见进步”的完整学习闭环。

## 1. 最快的验收方式（零 Key、免配置，约 5 分钟）

压缩包内**不含 `.env`、API Key、`.venv`、`.models` 模型**，所以默认是**演示模式**：对话和纠错来自预置脚本，所有按钮、路径、错题、登录、Pro 周报都可真实操作，不需要任何账号或费用。

要求：Python 3.12+（Windows / macOS / Linux），无需 Node、无需 Docker、无需联网。

**Windows PowerShell（在解压后的项目目录）：**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux：**

```bash
python3 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

打开 <http://127.0.0.1:8000>。如果浏览器还缓存过旧版本，按 `Ctrl+Shift+R` 强制刷新一次。

**推荐演示路线：**

1. 欢迎页 → 注册新账号（任意邮箱、≥8 位含字母数字的密码；账号仅存在本机）。
2. 4 步学习诊断：选「职场沟通 → 能完成简单对话 → 语法更准确 → 10 分钟」→ 查看学习画像 → 进入 7 天路径。
3. 首页「今日任务 · DAY 1」→ 开始练习 → 用 4 条示例回答完成「英文会议发言」→ 查看复盘；返回首页会自动变成「DAY 2 · 错题回炉」。
4. 开始复习：看错句 → 显示更自然表达 → 点「掌握了 / 还不熟」；完成后路径推进到 DAY 3。
5. 我的 → 账号卡可退出/重新登录 → Pro 方案 → 开启 7 天本机体验 → 查看 Pro 学习周报。

## 2. 想验证真实 AI 和麦克风？

压缩包为了安全不带 Key，默认不启用真实模型。若需要体验真实 AI + 麦克风，需要在本机配置：

- **真实文本模型**：智谱 GLM-4.7-Flash（官方定价输入/输出免费）；复制 `.env.example` 为 `.env`，填 `ZHIPU_API_KEY=你的标准API Key`，重启服务。详见 [docs/FREE_MODEL.md](docs/FREE_MODEL.md)。
- **免费麦克风识别**：本机 Whisper `small.en`（faster-whisper，CPU 转写，录音只在本机转写，无按分钟费用，模型约 461MB，首次使用需下载一次）。安装 `requirements-local-asr.txt` 后运行 `python -m scripts.setup_local_asr`，并在 `.env` 设置 `LOCAL_WHISPER_MODEL_PATH=.models/whisper-small.en`。详见 [docs/LOCAL_ASR.md](docs/LOCAL_ASR.md)。
- 只配智谱 Key 或只配本地 Whisper 但不下载模型时，界面会诚实显示「文字模式」；不会假装有麦克风识别。

**隐私提醒：** 不要把 `.env`、API Key 或含密钥的截图发给任何人；这个发布 zip 已排除 `.env` 与 `.models`。

## 3. 建议重点检查什么

| 看什么 | 在哪里 | 对应能力 |
|---|---|---|
| 欢迎页、注册、登录、退出、账号隔离 | 打开首页 /「我的」 | 从首次打开到账号的完整入口 |
| 4 问诊断 → 学习画像 → 7 天路径 | 首次注册后 | 个性化规则引擎，108 种组合有测试 |
| 课堂对话 → 结构化纠错 → 复盘 | 今日任务 / 任一场景 | 教学闭环与严格 JSON 校验 |
| 错题自动入库 → 主动回忆 → 掌握 → 路径推进 | 复盘后首页「复习」 | 学习数据是真的在联动，不是静态页面 |
| 会员方案、本地体验、学习周报 | 「我的」 | 商业闭环原型（演示定价，不扣款） |
| 研究/设计思路 | [docs/GROWTH_LOOP.md](docs/GROWTH_LOOP.md)、[docs/REVERSE_ENGINEERING.md](docs/REVERSE_ENGINEERING.md) | 产品拆解、取舍与下一步业务方向 |
| 接口与代码结构 | [README.md](README.md)、`app/`、`static/` | FastAPI + 原生 JS PWA，无构建步骤 |

## 4. 测试与真实边界

- 后端 **152 个 pytest 全部通过**（4 场景、20 段预置音频、108 种学习路径组合、结构化输出校验、账号本地逻辑、本地 Whisper 接线）。
- Playwright 手机端 UI 全流程通过：欢迎 → 注册 → 诊断 → 练习 → 错题 → 复习 → Pro → 周报 → 退出 → 错误密码 → 重新登录 → 第二账号隔离。
- 真实本机 Whisper 转写已实测：5–10 秒音频约 2–3 秒；headless Edge 模拟麦克风录制并真实转写通过。
- 真实智谱 GLM 回复已成功返回一条；随后复盘请求遇到智谱免费模型 `429` 限流，完整两步 smoke 未一次跑完（不把 Mock 当真实）。
- 账号是本机 localStorage 账号，不是云端后端；没有真实支付；错题复习是二值自评，不是间隔重复算法；周报是本地统计；不评分口音/发音。

完整证据与未完成项见 [docs/TEST_REPORT.md](docs/TEST_REPORT.md)。

## 5. 截图与视频

- 截图：`docs/screenshots/`（欢迎页、注册、学习路径、错题复习、Pro 周报、本地 Whisper 按住说等）。
- 若招聘方希望在线直接点开：需要把应用部署到带 HTTPS 的服务器，并在部署环境配置模型 Key；不能把 `127.0.0.1:8000` 本地地址发给别人。部署见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。
- 如果只发文件：建议发送本 zip 的**原始压缩包**或清理后的仓库链接，不要发送本地浏览器录屏里出现 API Key 的画面。
