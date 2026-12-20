import { icon } from "./icons.js";

/* -------------------------------------------------------------------------- */
/*  EchoCoach MVP — a dependency-free mobile-first PWA front end.              */
/*  The backend is FastAPI; the mode switches between scripted demo and live  */
/*  AI with one environment variable, while this UI stays the same.            */
/* -------------------------------------------------------------------------- */

const view = document.getElementById("view");
const bottomNav = document.getElementById("bottom-nav");
const sheetRoot = document.getElementById("sheet-root");
const toastRoot = document.getElementById("toast-root");
const audioEl = document.getElementById("global-audio");

const STORAGE = {
  settings: "echo.settings.v1",
  records: "echo.records.v1",
  learner: "echo.learner.v1",
  mistakes: "echo.mistakes.v1",
  subscription: "echo.subscription.v1",
  onboardingSkipped: "echo.onboardingSkipped.v1",
};
const AUTH_STORAGE = { users: "echo.users.v1", session: "echo.session.v1" };
const DEFAULT_SETTINGS = { autoRead: true, showTranslation: true };
const SCENARIO_ICONS = {
  interview: "briefcase",
  cafe: "coffee",
  hotel: "hotel",
  standup: "presentation",
};
const CORRECTION_LABELS = {
  grammar: "语法",
  vocabulary: "用词",
  naturalness: "自然度",
  completeness: "完整度",
};
const MAX_RECORDS = 40;
const ONBOARDING_STEPS = [
  {
    key: "goal",
    label: "你的目标",
    bubble: "先告诉我，你现在最想用英语搞定什么？",
    title: "你想先赢下\n哪一个场景？",
    helper: "选最接近你现在需求的一个，之后随时可以重新评估。",
    options: [
      { value: "interview", icon: "briefcase", accent: "lime", title: "面试 / 求职", desc: "自我介绍、项目经历、求职动机" },
      { value: "workplace", icon: "presentation", accent: "violet", title: "职场沟通", desc: "会议汇报、风险说明、回应追问" },
      { value: "daily", icon: "coffee", accent: "peach", title: "旅行与日常", desc: "咖啡店点单、酒店入住、日常交流" },
    ],
  },
  {
    key: "confidence",
    label: "你的起点",
    bubble: "现在开口说英语，你更接近哪种状态？",
    title: "先认识\n你的起点。",
    helper: "这是自评，不是正式等级考试；只为安排合适的练习难度。",
    options: [
      { value: "starter", icon: "sparkles", accent: "peach", title: "刚开始敢说", desc: "能说单词或短句，想先把一句话说完整", badge: "A2" },
      { value: "steady", icon: "target", accent: "lime", title: "能完成简单对话", desc: "日常有基础，但说得还不够稳、不够自然", badge: "B1" },
      { value: "expressive", icon: "crown", accent: "violet", title: "已经能表达自己", desc: "想把观点说得更有逻辑、更有说服力", badge: "B2" },
    ],
  },
  {
    key: "focus",
    label: "你的重点",
    bubble: "如果只能先改一件事，你最想改什么？",
    title: "你想把力气\n先花在哪？",
    helper: "Mia 会在前三天把这件事放在反馈的第一位。",
    options: [
      { value: "confidence", icon: "mic", accent: "lime", title: "先敢开口", desc: "把一句话说完整，比说得完美更重要" },
      { value: "accuracy", icon: "check", accent: "sky", title: "语法更准确", desc: "把最容易反复犯的语法问题挑出来改正" },
      { value: "naturalness", icon: "sparkles", accent: "peach", title: "表达更自然", desc: "少一点中式英语，多一点地道的说法" },
      { value: "vocabulary", icon: "bookOpen", accent: "violet", title: "词汇更丰富", desc: "有话可说，也能换着方式表达" },
    ],
  },
  {
    key: "minutes",
    label: "你的节奏",
    bubble: "每天留多少时间给口语，最容易坚持？",
    title: "最后一步，\n定一个做得到的节奏。",
    helper: "宁可每天都来 5 分钟，也不要一周只来一次 2 小时。",
    options: [
      { value: 5, icon: "timer", title: "5 分钟", desc: "轻量开始，先把开口变成每天的小习惯" },
      { value: 10, icon: "timer", title: "10 分钟", desc: "推荐节奏：主线练习 + 当天复盘刚刚好" },
      { value: 15, icon: "timer", title: "15 分钟", desc: "沉浸一点：每次多留一点复述和复习时间" },
    ],
  },
];

let currentUser = resolveCurrentUser();
let activeUserId = currentUser?.id || null;

const state = {
  ready: false,
  bootError: null,
  currentUser,
  authMode: "login",
  authError: null,
  authBusy: false,
  health: null,
  scenarios: [],
  screen: "home",
  sheet: null,
  settings: loadSettings(),
  records: loadRecords(),
  learner: loadLearner(),
  mistakes: loadMistakes(),
  subscription: loadSubscription(),
  onboarding: null,
  review: null,
  paywallFrom: "profile",
  session: null,
  sessionBusy: false,
  summaryView: null,
  summaryLoading: false,
  summaryError: null,
  summaryBack: "home",
  draftText: "",
  playingId: null,
};

const hold = {
  active: false,
  pointerId: null,
  sessionId: null,
  started: false,
  startAt: 0,
  timer: null,
  limitTimer: null,
};

let toastTimer = null;

/* ---------------------------------- utils --------------------------------- */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isLive() {
  return state.health?.mode === "live";
}

function scenarioById(id) {
  return state.scenarios.find((scenario) => scenario.id === id) ?? null;
}

function scenarioIcon(id) {
  return SCENARIO_ICONS[id] ?? "sparkles";
}

function brandMark(extraClass = "") {
  return `<span class="brand-symbol ${extraClass}" aria-hidden="true"><i></i><i></i><i></i></span>`;
}

function greetingNow() {
  const hour = new Date().getHours();
  if (hour < 5) return "夜深了";
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function dateLabel(date = new Date()) {
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return `${date.getMonth() + 1}月${date.getDate()}日 · ${weekdays[date.getDay()]}`;
}

function recordTimeLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return sameDay ? `今天 ${hh}:${mm}` : `${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm}`;
}

function modePill() {
  if (!state.health) return "";
  return state.health.mode === "live"
    ? `<span class="mode-pill mode-pill--live"><span class="live-dot"></span>AI 在线</span>`
    : `<span class="mode-pill mode-pill--demo">演示模式</span>`;
}

function scopedKey(base) {
  return activeUserId ? `${base}.${activeUserId}` : null;
}

function loadSettings() {
  const key = scopedKey(STORAGE.settings);
  if (!key) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "{}");
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  const key = scopedKey(STORAGE.settings);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(state.settings));
  } catch {
    /* localStorage may be blocked in private contexts; settings still work in memory. */
  }
}

function loadRecords() {
  const key = scopedKey(STORAGE.records);
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && item.summary && item.scenario)
      : [];
  } catch {
    return [];
  }
}

function saveRecords() {
  const key = scopedKey(STORAGE.records);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(state.records.slice(0, MAX_RECORDS)));
  } catch {
    /* Ignore quota or privacy-mode errors. */
  }
}

function loadLearner() {
  const key = scopedKey(STORAGE.learner);
  if (!key) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "null");
    return parsed && parsed.plan && Array.isArray(parsed.plan.tasks) ? parsed : null;
  } catch {
    return null;
  }
}

function saveLearner() {
  const key = scopedKey(STORAGE.learner);
  if (!key) return;
  try {
    if (state.learner) localStorage.setItem(key, JSON.stringify(state.learner));
    else localStorage.removeItem(key);
  } catch {
    /* ignore storage restrictions */
  }
}

function loadMistakes() {
  const key = scopedKey(STORAGE.mistakes);
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && item.original && item.better)
      : [];
  } catch {
    return [];
  }
}

function saveMistakes() {
  const key = scopedKey(STORAGE.mistakes);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(state.mistakes.slice(0, 80)));
  } catch {
    /* ignore storage restrictions */
  }
}

function loadSubscription() {
  const key = scopedKey(STORAGE.subscription);
  if (!key) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "null");
    if (!parsed || parsed.tier !== "pro") return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSubscription() {
  const key = scopedKey(STORAGE.subscription);
  if (!key) return;
  try {
    if (state.subscription) {
      localStorage.setItem(key, JSON.stringify(state.subscription));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore storage restrictions */
  }
}

/* ------------------------------ local accounts ----------------------------- */

function getStoredUsers() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AUTH_STORAGE.users) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt } : null;
}

function resolveCurrentUser() {
  try {
    const userId = localStorage.getItem(AUTH_STORAGE.session);
    if (!userId) return null;
    return publicUser(getStoredUsers().find((user) => user.id === userId));
  } catch {
    return null;
  }
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomHex(byteCount = 16) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function hashPassword(password, saltHex) {
  if (!globalThis.crypto?.subtle) throw new Error("当前环境不是安全上下文，无法安全保存账号。请使用 HTTPS 地址。");
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    material,
    256,
  );
  return bytesToHex(bits);
}

function adoptLegacyData(userId) {
  // v0.1/v0.2 stored one device-level data set. The first account created on
  // this device adopts it so existing demo records are not lost.
  try {
    for (const base of Object.values(STORAGE)) {
      const raw = localStorage.getItem(base);
      if (raw !== null) {
        localStorage.setItem(`${base}.${userId}`, raw);
        localStorage.removeItem(base);
      }
    }
  } catch {
    /* migration is best-effort */
  }
}

function loadActiveUserData() {
  state.settings = loadSettings();
  state.records = loadRecords();
  state.learner = loadLearner();
  state.mistakes = loadMistakes();
  state.subscription = loadSubscription();
}

function activateUser(user) {
  activeUserId = user.id;
  currentUser = publicUser(user);
  state.currentUser = currentUser;
  try {
    localStorage.setItem(AUTH_STORAGE.session, user.id);
  } catch {
    /* ignore */
  }
  loadActiveUserData();
}

function statsFor(records) {
  const total = records.length;
  const turns = records.reduce((sum, record) => sum + (Number(record.answers) || 0), 0);
  const average = total
    ? Math.round(
        records.reduce((sum, record) => sum + Number(record.summary?.overall || 0), 0) / total,
      )
    : 0;
  return { total, turns, average };
}

function isProActive() {
  return Boolean(
    state.subscription &&
      state.subscription.tier === "pro" &&
      (!state.subscription.expiresAt ||
        new Date(state.subscription.expiresAt).getTime() > Date.now()),
  );
}

function planProgress(learner = state.learner) {
  if (!learner?.plan?.tasks?.length) return { done: 0, total: 0, nextTask: null, completed: new Set() };
  const completed = new Set(learner.completedTaskIds || []);
  const done = learner.plan.tasks.filter((task) => completed.has(task.id)).length;
  return {
    done,
    total: learner.plan.tasks.length,
    nextTask: learner.plan.tasks.find((task) => !completed.has(task.id)) || null,
    completed,
  };
}

function dueMistakes() {
  return state.mistakes.filter((item) => !item.mastered);
}

function completeNextPlanTask(type) {
  const learner = state.learner;
  if (!learner?.plan?.tasks?.length) return null;
  const completed = new Set(learner.completedTaskIds || []);
  const task = learner.plan.tasks.find((item) => item.type === type && !completed.has(item.id));
  if (!task) return null;
  learner.completedTaskIds = [...completed, task.id];
  saveLearner();
  return task;
}

function recordMistakesFromSession(session) {
  const corrections = session.messages
    .filter((message) => message.role === "coach" && message.correction)
    .map((message) => message.correction);
  if (!corrections.length) return 0;
  const now = new Date().toISOString();
  let newlyAdded = 0;
  // Reverse the unshift order so the review queue follows conversation order.
  for (const correction of [...corrections].reverse()) {
    const key = `${correction.original.trim().toLowerCase()}||${correction.better.trim().toLowerCase()}`;
    let existing = state.mistakes.find(
      (item) =>
        `${item.original.trim().toLowerCase()}||${item.better.trim().toLowerCase()}` === key,
    );
    if (existing) {
      existing.seenCount = (Number(existing.seenCount) || 1) + 1;
      existing.lastSeenAt = now;
      existing.mastered = false;
      existing.reason = correction.reason;
      existing.type = correction.type || existing.type;
      existing.scenarioId = session.scenario.id;
      existing.scenarioTitle = session.scenario.title;
    } else {
      state.mistakes.unshift({
        id: uid(),
        original: correction.original,
        better: correction.better,
        reason: correction.reason,
        type: correction.type || "grammar",
        scenarioId: session.scenario.id,
        scenarioTitle: session.scenario.title,
        createdAt: now,
        lastSeenAt: now,
        seenCount: 1,
        reviewCount: 0,
        mastered: false,
        lastReviewedAt: null,
      });
      newlyAdded += 1;
    }
  }
  saveMistakes();
  return newlyAdded;
}

/* ----------------------------------- API ---------------------------------- */

async function api(path, options = {}) {
  const { timeoutMs = 90000, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(path, { ...fetchOptions, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("等待的时间有点久，请再试一次。");
    }
    throw new Error("网络没有连上，请检查网络后再试。");
  } finally {
    clearTimeout(timeout);
  }
  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const message =
      data?.error?.message ||
      (typeof data?.detail === "string" ? data.detail : null) ||
      `这次请求没有成功（${response.status}），请再试一次。`;
    const error = new Error(message);
    error.code = data?.error?.code;
    error.retryable = data?.error?.retryable ?? true;
    throw error;
  }
  return data;
}

/* --------------------------------- audio ---------------------------------- */

function updatePlaybackUI() {
  document.querySelectorAll('[data-action="play-audio"]').forEach((button) => {
    const playing = state.playingId === button.dataset.msgId;
    button.classList.toggle("is-playing", playing);
    button.innerHTML = playing
      ? `<span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>正在播放</span>`
      : `${icon("volume")}<span>听 Mia 说</span>`;
    button.setAttribute("aria-label", playing ? "暂停 Mia 的语音" : "播放 Mia 的语音");
  });
  const hint = document.getElementById("composer-hint");
  if (hint && state.screen === "session" && state.session?.phase === "ready") {
    hint.textContent = state.playingId
      ? "Mia 正在说 · 按住按钮可以打断并回答"
      : "按住按钮，用英语回答";
  }
}

function stopAudio() {
  try {
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
  } catch {
    /* ignore */
  }
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  state.playingId = null;
  updatePlaybackUI();
}

function canUseBrowserTts() {
  return "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

function speakWithBrowser(messageId, text) {
  if (!canUseBrowserTts()) {
    toast("当前浏览器不支持朗读，可以直接阅读文字。", "warn");
    return false;
  }
  const synth = window.speechSynthesis;
  try {
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.98;
    utterance.pitch = 1;
    const voices = synth.getVoices?.() || [];
    const preferred =
      voices.find(
        (voice) =>
          /^en[-_]?US/i.test(voice.lang) &&
          /samantha|aria|jenny|google us english|zira|ava|allison/i.test(voice.name),
      ) || voices.find((voice) => /^en/i.test(voice.lang));
    if (preferred) utterance.voice = preferred;
    const clear = () => {
      if (state.playingId === messageId) {
        state.playingId = null;
        updatePlaybackUI();
      }
    };
    utterance.onend = clear;
    utterance.onerror = clear;
    state.playingId = messageId;
    updatePlaybackUI();
    synth.speak(utterance);
    return true;
  } catch {
    state.playingId = null;
    updatePlaybackUI();
    toast("浏览器朗读没有启动，可以直接阅读文字。", "warn");
    return false;
  }
}

async function playMessageAudio(messageId, { auto = false } = {}) {
  const session = state.session;
  if (!session) return;
  const message = session.messages.find((item) => item.id === messageId);
  if (!message) return;
  if (!message.audio_url) {
    if (message.browserVoice && canUseBrowserTts()) {
      if (state.playingId === messageId && window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        state.playingId = null;
        updatePlaybackUI();
        return;
      }
      speakWithBrowser(messageId, message.content_en);
    }
    return;
  }

  if (state.playingId === messageId && !audioEl.paused) {
    audioEl.pause();
    state.playingId = null;
    updatePlaybackUI();
    return;
  }

  audioEl.pause();
  audioEl.dataset.messageId = messageId;
  audioEl.src = message.audio_url;
  state.playingId = messageId;
  updatePlaybackUI();
  try {
    await audioEl.play();
  } catch {
    if (state.playingId === messageId) {
      state.playingId = null;
      updatePlaybackUI();
    }
    if (!auto) toast("这段语音暂时播放不了，可以继续看文字。", "warn");
  }
}

audioEl.addEventListener("ended", () => {
  if (audioEl.dataset.messageId === state.playingId) {
    state.playingId = null;
    updatePlaybackUI();
  }
});

audioEl.addEventListener("error", () => {
  if (audioEl.dataset.messageId === state.playingId) {
    state.playingId = null;
    updatePlaybackUI();
    toast("语音加载失败，可以先看文字或继续回答。", "warn");
  }
});

/* -------------------------------- recorder -------------------------------- */

class PhoneRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.mimeType = "";
    this.startedAt = 0;
  }

  async prepare() {
    if (!window.isSecureContext) {
      const error = new Error("insecure_context");
      error.name = "InsecureContextError";
      throw error;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      const error = new Error("unsupported");
      error.name = "UnsupportedError";
      throw error;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    stream.getTracks().forEach((track) => track.stop());
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      const error = new Error("unsupported");
      error.name = "UnsupportedError";
      throw error;
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const candidates = [
      "audio/mp4",
      "audio/mp4;codecs=mp4a.40.2",
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
    ];
    this.mimeType = candidates.find((type) => {
      try {
        return window.MediaRecorder.isTypeSupported(type);
      } catch {
        return false;
      }
    }) || "";
    this.mediaRecorder = this.mimeType
      ? new MediaRecorder(this.stream, { mimeType: this.mimeType, audioBitsPerSecond: 128000 })
      : new MediaRecorder(this.stream);
    this.chunks = [];
    this.mediaRecorder.addEventListener("dataavailable", (event) => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    });
    this.startedAt = performance.now();
    this.mediaRecorder.start();
  }

  async stop() {
    const recorder = this.mediaRecorder;
    if (!recorder) return null;
    const duration = performance.now() - this.startedAt;
    return new Promise((resolve, reject) => {
      const finalize = () => {
        const mime = (recorder.mimeType || this.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(this.chunks, { type: mime });
        this.cleanup();
        resolve({ blob, mime, duration });
      };
      if (recorder.state === "inactive") {
        finalize();
        return;
      }
      recorder.addEventListener("stop", finalize, { once: true });
      recorder.addEventListener(
        "error",
        () => {
          this.cleanup();
          reject(new Error("录音没有成功，请再试一次。"));
        },
        { once: true },
      );
      try {
        recorder.stop();
      } catch {
        this.cleanup();
        reject(new Error("录音没有成功，请再试一次。"));
      }
    });
  }

  cleanup() {
    if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.mediaRecorder = null;
    this.chunks = [];
  }

  cancel() {
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
        this.mediaRecorder.stop();
      }
    } catch {
      /* ignore */
    }
    this.cleanup();
  }
}

const recorder = new PhoneRecorder();

/* ------------------------------ shared views ------------------------------- */

function renderTopbar() {
  return `
    <header class="topbar">
      <button class="brand-button" type="button" data-action="go-home" aria-label="EchoCoach 首页">
        ${brandMark()}
        <span class="brand-word">EchoCoach</span>
      </button>
      <div class="topbar-right">
        ${modePill()}
        <button class="icon-btn" type="button" data-action="go-profile" aria-label="打开设置与我的">
          ${icon("user")}
        </button>
      </div>
    </header>
  `;
}

function renderBootLoading() {
  return `
    <div class="boot-screen">
      ${brandMark("brand-symbol--boot")}
      <p class="boot-eyebrow">EchoCoach</p>
      <h1>Find your <em>voice.</em></h1>
      <p class="boot-copy">正在准备你的口语练习…</p>
      <div class="boot-dots" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
  `;
}

function renderBootError() {
  return `
    <div class="boot-screen boot-screen--error">
      ${brandMark("brand-symbol--boot")}
      <h1>暂时没有连上服务</h1>
      <p class="boot-copy">${escapeHTML(state.bootError || "请检查网络后再试一次。")}</p>
      <button class="primary-button primary-button--compact" type="button" data-action="retry-boot">
        <span>重新连接</span>${icon("refresh")}
      </button>
      <small>如果是第一次在手机上打开，请确认使用的是 HTTPS 地址。</small>
    </div>
  `;
}

function heroTitle(title) {
  if (!title) return "";
  let split = 0;
  if (title.length >= 6) split = 2;
  else if (title.length === 5) split = 3;
  else if (title.length === 4) split = 2;
  if (!split) return escapeHTML(title);
  return `${escapeHTML(title.slice(0, split))}<br>${escapeHTML(title.slice(split))}`;
}

function renderHeroCard(scenario) {
  const iconName = scenarioIcon(scenario.id);
  return `
    <article class="hero-card accent-${scenario.accent} reveal" style="--delay: .08s">
      <div class="hero-top">
        <span class="hero-kicker">${icon("sparkles")} 今日推荐</span>
        <span class="hero-meta">${escapeHTML(scenario.level)} · ${scenario.minutes} 分钟</span>
      </div>
      <div class="hero-art" aria-hidden="true">
        <span class="hero-orbit hero-orbit--one"></span>
        <span class="hero-orbit hero-orbit--two"></span>
        <div class="hero-orb"><i></i><i></i><i></i><i></i></div>
        <span class="hero-chip hero-chip--one">Your turn!</span>
        <span class="hero-chip hero-chip--two">Nice.</span>
        <span class="hero-spark">${icon("sparkles")}</span>
      </div>
      <p class="hero-en">${escapeHTML(scenario.english_title)}</p>
      <h2>${heroTitle(scenario.title)}</h2>
      <p class="hero-tagline">${escapeHTML(scenario.tagline)}</p>
      <button class="hero-cta" type="button" data-action="select-scenario" data-id="${scenario.id}">
        <span>开始这 5 分钟</span>
        <span class="cta-circle">${icon("arrowRight")}</span>
      </button>
      <span class="hero-watermark" aria-hidden="true">${icon(iconName)}</span>
    </article>
  `;
}

function renderScenarioCard(scenario, index = 0) {
  return `
    <button class="scenario-card accent-${scenario.accent} reveal" style="--delay: ${0.14 + index * 0.06}s"
      type="button" data-action="select-scenario" data-id="${scenario.id}">
      <span class="scenario-icon">${icon(scenarioIcon(scenario.id))}</span>
      <span class="scenario-info">
        <span class="scenario-meta">${escapeHTML(scenario.kicker)}<i></i>${escapeHTML(scenario.level)} · ${scenario.minutes} 分钟</span>
        <span class="scenario-title">${escapeHTML(scenario.title)}</span>
        <span class="scenario-tagline">${escapeHTML(scenario.tagline)}</span>
      </span>
      <span class="scenario-go">${icon("arrowUpRight")}</span>
    </button>
  `;
}

function planArtMarkup() {
  return `
    <div class="hero-art" aria-hidden="true">
      <span class="hero-orbit hero-orbit--one"></span>
      <span class="hero-orbit hero-orbit--two"></span>
      <div class="hero-orb"><i></i><i></i><i></i><i></i></div>
      <span class="hero-chip hero-chip--one">Day by day</span>
      <span class="hero-chip hero-chip--two">Keep going!</span>
      <span class="hero-spark">${icon("sparkles")}</span>
    </div>
  `;
}

function renderPlanHero(learner) {
  const plan = learner.plan;
  const { done, total, nextTask, completed } = planProgress(learner);
  const dots = plan.tasks
    .map((task) => {
      const cls = completed.has(task.id) ? "is-done" : task.id === nextTask?.id ? "is-current" : "";
      return `<i class="${cls}"></i>`;
    })
    .join("");
  if (!nextTask) {
    return `
      <article class="hero-card hero-card--plan accent-lime reveal" style="--delay: .08s">
        <div class="hero-top">
          <span class="hero-kicker">${icon("sparkles")} 7-DAY PATH COMPLETE</span>
          <span class="hero-meta">${total}/${total} 已完成</span>
        </div>
        ${planArtMarkup()}
        <p class="hero-en">You showed up.</p>
        <h2>七天路径<br>全部完成</h2>
        <p class="hero-tagline">复盘每一次开口，再决定要不要开启下一轮挑战。</p>
        <div class="hero-path-row">
          <span class="hero-path-caption">${escapeHTML(plan.goal_label)} · ${escapeHTML(plan.level)}</span>
          <button class="hero-path-link" type="button" data-action="open-plan">查看完整路径 ${icon("chevronRight")}</button>
        </div>
        <button class="hero-cta" type="button" data-action="open-plan">
          <span>回顾我的 7 天路径</span><span class="cta-circle">${icon("arrowRight")}</span>
        </button>
        <span class="hero-watermark" aria-hidden="true">${icon("listChecks")}</span>
      </article>
    `;
  }
  const isReview = nextTask.type === "review";
  const scenario = isReview ? null : scenarioById(nextTask.scenario_id);
  const accent = scenario?.accent || "lime";
  const english = isReview ? "Review & grow" : scenario?.english_title || "Your next step";
  const displayTitle = isReview ? "错题回炉" : scenario?.title || nextTask.title;
  const watermark = isReview ? "refresh" : scenarioIcon(nextTask.scenario_id);
  return `
    <article class="hero-card hero-card--plan accent-${accent} reveal" style="--delay: .08s">
      <div class="hero-top">
        <span class="hero-kicker">${icon("listChecks")} 今日任务 · DAY ${nextTask.day}</span>
        <span class="hero-meta">${escapeHTML(plan.level)} · ${nextTask.estimated_minutes} 分钟</span>
      </div>
      ${planArtMarkup()}
      <p class="hero-en">${escapeHTML(english)}</p>
      <h2>${heroTitle(displayTitle)}</h2>
      <p class="hero-tagline">${escapeHTML(nextTask.description)}</p>
      <div class="hero-path-row">
        <div class="hero-path-dots" aria-label="路径已完成 ${done} / ${total}">${dots}</div>
        <button class="hero-path-link" type="button" data-action="open-plan">7 天路径 ${icon("chevronRight")}</button>
      </div>
      <button class="hero-cta" type="button" data-action="start-plan-task" data-task-id="${nextTask.id}">
        <span>${isReview ? "开始今日复习" : "开始今日练习"}</span>
        <span class="cta-circle">${icon("arrowRight")}</span>
      </button>
      <span class="hero-watermark" aria-hidden="true">${icon(watermark)}</span>
    </article>
  `;
}

function renderPlanNudge() {
  return `
    <section class="plan-nudge reveal" style="--delay: .04s">
      <div class="plan-nudge-icon">${icon("sparkles")}</div>
      <div class="plan-nudge-copy">
        <strong>3 分钟，定制你的 7 天口语路径</strong>
        <p>告诉 Mia 你的目标、当前状态和每天能练多久。</p>
      </div>
      <button class="plan-nudge-arrow" type="button" data-action="start-onboarding" aria-label="开始定制学习路径">${icon("arrowRight")}</button>
    </section>
  `;
}

function renderHome() {
  const featured = state.scenarios.find((scenario) => scenario.featured) || state.scenarios[0];
  if (!featured) return renderBootError();
  const hasPlan = Boolean(state.learner?.plan);
  const listedScenarios = hasPlan
    ? state.scenarios
    : state.scenarios.filter((scenario) => scenario.id !== featured.id);
  const live = isLive();
  return `
    <div class="screen home-screen">
      ${renderTopbar()}
      <div class="page-content home-content">
        <section class="welcome reveal">
          <p class="eyebrow">${greetingNow()} <span class="eyebrow-dot"></span> ${dateLabel()}</p>
          <h1>今天，开口<br><em>说两句。</em></h1>
          <p class="welcome-sub">和 Mia 用 5 分钟，把一个真实场景说顺。</p>
        </section>

        ${!hasPlan ? renderPlanNudge() : ""}
        ${hasPlan ? renderPlanHero(state.learner) : renderHeroCard(featured)}

        <div class="section-head">
          <h2>${hasPlan ? "自由练习" : "更多场景"}</h2>
          <span class="section-note">${listedScenarios.length} 个真实对话</span>
        </div>
        <div class="scenario-list">
          ${listedScenarios.map((scenario, index) => renderScenarioCard(scenario, index)).join("")}
        </div>

        <div class="home-note reveal" style="--delay: .28s">
          <span class="home-note-icon">${icon(live ? "mic" : "info")}</span>
          <p>${
            live
              ? "按住按钮说英语。Mia 会回应你、纠正一处重点，再把对话带到下一步。"
              : "现在是演示模式：点选示例回答，体验完整对话、纠错与复盘。配置 AI Key 后切换为真实语音。"
          }</p>
        </div>
      </div>
    </div>
  `;
}

function renderStats(records) {
  const stats = statsFor(records);
  return `
    <div class="journey-stats reveal">
      <div class="stat-cell"><strong>${stats.total}</strong><span>次练习</span></div>
      <div class="stat-divider"></div>
      <div class="stat-cell"><strong>${stats.turns}</strong><span>轮开口</span></div>
      <div class="stat-divider"></div>
      <div class="stat-cell"><strong>${stats.total ? stats.average : "—"}</strong><span>平均表现</span></div>
    </div>
  `;
}

function renderHistory() {
  const records = state.records;
  return `
    <div class="screen history-screen">
      ${renderTopbar()}
      <div class="page-content">
        <section class="subpage-head reveal">
          <p class="eyebrow">YOUR JOURNEY</p>
          <h1>每一次开口，<br><em>都算数。</em></h1>
          <p>练习复盘保存在这台设备上，回来时还能再看看。</p>
        </section>
        ${renderStats(records)}
        ${
          records.length
            ? `<div class="record-list">
                ${records
                  .map(
                    (record, index) => `
                  <button class="record-card accent-${record.scenario.accent} reveal" style="--delay: ${0.1 + index * 0.05}s"
                    type="button" data-action="open-record" data-id="${escapeHTML(record.id)}">
                    <span class="record-score"><strong>${record.summary.overall}</strong><small>表现</small></span>
                    <span class="record-info">
                      <span class="record-meta">${recordTimeLabel(record.createdAt)} · ${escapeHTML(record.scenario.title)}</span>
                      <span class="record-headline">${escapeHTML(record.summary.headline)}</span>
                      <span class="record-snippet">${escapeHTML(record.summary.overview)}</span>
                    </span>
                    <span class="record-arrow">${icon("arrowUpRight")}</span>
                  </button>`,
                  )
                  .join("")}
              </div>`
            : `<div class="empty-state reveal">
                <div class="empty-art" aria-hidden="true">
                  <span class="empty-ring"></span>
                  <span class="empty-mic">${icon("mic")}</span>
                  <span class="empty-star">${icon("sparkles")}</span>
                </div>
                <h2>你的第一段对话，<br>还在等你开口。</h2>
                <p>完成一次练习后，Mia 的复盘会收在这里。</p>
                <button class="primary-button primary-button--compact" type="button" data-action="go-home">
                  <span>去选一个场景</span>${icon("arrowRight")}
                </button>
              </div>`
        }
      </div>
    </div>
  `;
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function renderProfile() {
  const live = isLive();
  const health = state.health || {};
  const features = health.features || {};
  const featureSummary = live
    ? [
        features.llm === "live" ? "真实对话" : "",
        features.asr === "live" ? "语音识别" : features.asr === "unavailable" ? "文字回答" : "",
        features.tts === "live" ? "语音合成" : features.tts === "browser" ? "浏览器朗读" : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "预置脚本 · 预置音频";
  const records = state.records;
  const installed = isStandalone();
  const learner = state.learner;
  const plan = learner?.plan;
  const progress = planProgress(learner);
  const accountName = state.currentUser?.name || "Learner";
  const accountInitial = Array.from(accountName.trim())[0]?.toUpperCase() || "E";
  const proActive = isProActive();
  const proUntil = proActive && state.subscription.expiresAt
    ? new Date(state.subscription.expiresAt).toLocaleDateString("zh-CN", { month: "long", day: "numeric" })
    : "";
  return `
    <div class="screen profile-screen">
      <header class="topbar">
        <button class="brand-button" type="button" data-action="go-home" aria-label="EchoCoach 首页">
          ${brandMark()}<span class="brand-word">EchoCoach</span>
        </button>
        <div class="topbar-right">${modePill()}</div>
      </header>
      <div class="page-content">
        <section class="profile-head reveal">
          <p class="eyebrow">YOUR SPACE</p>
          <h1>你的练习空间</h1>
          <p>不追求一次说对，只追求下一次更敢开口。</p>
        </section>

        <section class="account-card reveal" style="--delay: .02s">
          <span class="account-avatar" aria-hidden="true">${escapeHTML(accountInitial)}</span>
          <div class="account-copy">
            <p class="eyebrow">ACCOUNT · 本机账号</p>
            <h2>${escapeHTML(accountName)}</h2>
            <p>${escapeHTML(state.currentUser?.email || "")}</p>
          </div>
          <button class="text-switch account-logout" type="button" data-action="ask-logout">退出登录</button>
        </section>

        <section class="profile-path-card reveal" style="--delay: .03s">
          <div class="profile-path-top">
            <span class="eyebrow">MY LEARNING PATH</span>
            ${plan ? `<span class="path-level-chip">${escapeHTML(plan.level)} · ${escapeHTML(plan.level_label)}</span>` : ""}
          </div>
          ${
            plan
              ? `<h2>${escapeHTML(plan.profile_title)}</h2>
                 <p class="profile-path-summary">${escapeHTML(plan.goal_label)} · ${escapeHTML(plan.focus_label)} · 每天 ${plan.daily_minutes} 分钟</p>
                 <div class="path-progress-row">
                   <div class="path-progress-bar"><i style="width: ${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%"></i></div>
                   <span>${progress.done}/${progress.total}</span>
                 </div>
                 <div class="profile-path-next">
                   <span class="profile-path-next-icon">${icon(progress.nextTask?.type === "review" ? "refresh" : "target")}</span>
                   <div><small>${progress.nextTask ? `下一项 · DAY ${progress.nextTask.day}` : "7 天路径已完成"}</small><strong>${escapeHTML(progress.nextTask?.title || "回顾你的成长记录")}</strong></div>
                 </div>
                 <div class="profile-path-actions">
                   <button class="primary-small" type="button" data-action="open-plan">${progress.nextTask ? "查看学习路径" : "回顾完整路径"} ${icon("arrowRight")}</button>
                   <button class="text-switch" type="button" data-action="start-onboarding">重新评估</button>
                 </div>`
              : `<h2>先定制一条属于你的学习路径</h2>
                 <p class="profile-path-summary">用 3 分钟回答 4 个小问题，Mia 会给你一份 7 天练习安排。</p>
                 <button class="primary-button primary-button--compact" type="button" data-action="start-onboarding"><span>开始学习诊断</span>${icon("arrowRight")}</button>`
          }
        </section>

        ${renderStats(records)}

        <section class="status-card ${live ? "status-card--live" : "status-card--demo"} reveal" style="--delay: .08s">
          <div class="status-top">
            <span class="status-icon">${icon(live ? "sparkles" : "info")}</span>
            <div>
              <p class="status-kicker">AI STATUS</p>
              <h2>${live ? "实时 AI 已连接" : "零 Key 演示模式"}</h2>
            </div>
            <span class="status-badge">${live ? "LIVE" : "DEMO"}</span>
          </div>
          <p class="status-desc">${escapeHTML(health.notice || "正在读取服务状态…")}</p>
          <div class="status-tags">
            <span>${escapeHTML(health.provider || "demo-rules")}</span>
            <span>${escapeHTML(featureSummary)}</span>
          </div>
          ${
            live
              ? `<p class="status-foot">模型：${escapeHTML(health.model || "—")}</p>`
              : `<p class="status-foot">接入真实 AI：在项目目录的 <code>.env</code> 填入 ZHIPU_API_KEY（免费 GLM-4.7-Flash）或 SILICONFLOW_API_KEY，然后重启服务。</p>`
          }
          </section>

        <section class="profile-pro-card ${proActive ? "is-pro" : ""} reveal" style="--delay: .1s">
          <div class="pro-row">
            <span class="pro-icon">${icon("crown")}</span>
            <div class="pro-copy">
              <p class="status-kicker">ECHOCOACH PRO</p>
              <h2>${proActive ? "Pro 体验进行中" : "解锁完整学习方案"}</h2>
              <p>${proActive ? `本地演示体验${proUntil ? ` · 至 ${proUntil}` : ""}` : "更多场景、智能复习与进阶学习报告"}</p>
            </div>
            <button class="primary-small pro-open-btn" type="button" data-action="open-paywall">${proActive ? "查看方案" : "去了解"} ${icon("arrowRight")}</button>
          </div>
        </section>

        <section class="settings-card reveal" style="--delay: .12s" aria-label="播放设置">
          <label class="setting-row">
            <span class="setting-icon">${icon("volume")}</span>
            <span class="setting-copy"><strong>自动朗读 Mia</strong><small>每轮回复到达后自动播放语音</small></span>
            <input type="checkbox" data-setting="autoRead" ${state.settings.autoRead ? "checked" : ""} />
            <span class="switch" aria-hidden="true"></span>
          </label>
          <div class="setting-divider"></div>
          <label class="setting-row">
            <span class="setting-icon">${icon("sparkles")}</span>
            <span class="setting-copy"><strong>中文辅助</strong><small>在 Mia 的英文回复下显示中文</small></span>
            <input type="checkbox" data-setting="showTranslation" ${state.settings.showTranslation ? "checked" : ""} />
            <span class="switch" aria-hidden="true"></span>
          </label>
        </section>

        <section class="install-card reveal" style="--delay: .16s">
          <span class="install-icon">${icon("share")}</span>
          <div>
            <h3>${installed ? "已从主屏幕打开" : "把 EchoCoach 放到主屏幕"}</h3>
            <p>${
              installed
                ? "你现在正在以独立 App 模式使用，全屏、无地址栏。"
                : "iPhone 用 Safari 打开本页 → 点「分享」→「添加到主屏幕」。"
            }</p>
          </div>
        </section>

        <section class="minor-actions reveal" style="--delay: .2s">
          <button class="minor-button" type="button" data-action="open-about">
            <span>${icon("info")} 关于这个 MVP</span>${icon("chevronRight")}
          </button>
          <button class="minor-button minor-button--danger" type="button" data-action="ask-clear-records" ${
            records.length ? "" : "disabled"
          }>
            <span>${icon("trash")} 清空练习记录</span>${icon("chevronRight")}
          </button>
        </section>

        <footer class="profile-footer">
          <span>EchoCoach · 48h MVP · v${escapeHTML(health.version || "0.3.0")}</span>
          <span>独立教学演示项目，与 Speak 官方无关。</span>
        </footer>
      </div>
    </div>
  `;
}

/* ------------------------------- bottom nav ------------------------------- */

function renderBottomNav() {
  const visible = ["home", "review", "history", "profile"].includes(state.screen);
  bottomNav.className = `bottom-nav ${visible ? "" : "is-hidden"}`;
  if (!visible) {
    bottomNav.innerHTML = "";
    return;
  }
  const tabs = [
    { id: "home", label: "练习", icon: "home" },
    { id: "review", label: "复习", icon: "bookOpen", badge: dueMistakes().length },
    { id: "history", label: "记录", icon: "history" },
    { id: "profile", label: "我的", icon: "user" },
  ];
  bottomNav.innerHTML = tabs
    .map(
      (tab) => `
      <button class="nav-item ${state.screen === tab.id ? "is-active" : ""}" type="button"
        data-action="go-${tab.id}" ${state.screen === tab.id ? 'aria-current="page"' : ""}>
        <span class="nav-glyph">${icon(tab.icon)}${tab.badge ? `<em class="nav-badge">${tab.badge > 99 ? "99+" : tab.badge}</em>` : ""}</span><span>${tab.label}</span>
      </button>`,
    )
    .join("");
}

/* --------------------------------- sheets --------------------------------- */

function setSheet(sheet) {
  state.sheet = sheet;
  renderSheet();
}

function renderSheet() {
  if (!state.sheet) {
    sheetRoot.innerHTML = "";
    sheetRoot.classList.remove("is-open");
    return;
  }
  let content = "";
  if (state.sheet.type === "scenario") {
    const scenario = scenarioById(state.sheet.scenarioId);
    if (scenario) {
      content = `
        <div class="sheet-scenario accent-${scenario.accent}">
          <div class="sheet-topline">
            <span class="sheet-kicker">${escapeHTML(scenario.kicker)} · ${escapeHTML(scenario.level_label)}</span>
            <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">
              ${icon("x")}
            </button>
          </div>
          <div class="sheet-banner">
            <span class="sheet-banner-icon">${icon(scenarioIcon(scenario.id))}</span>
            <div>
              <p class="serif-accent">${escapeHTML(scenario.english_title)}</p>
              <h2>${escapeHTML(scenario.title)}</h2>
            </div>
          </div>
          <p class="sheet-description">${escapeHTML(scenario.description)}</p>
          <div class="sheet-facts">
            <div><span>对话轮数</span><strong>${state.health?.mode === "live" ? 4 : scenario.demo_steps?.length || 4} 轮</strong></div>
            <div><span>预计用时</span><strong>${scenario.minutes} 分钟</strong></div>
            <div><span>难度</span><strong>${escapeHTML(scenario.level)}</strong></div>
          </div>
          <h3 class="sheet-section-title">练完你会用到</h3>
          <ul class="goal-list">
            ${scenario.goals.map((goal) => `<li><span>${icon("check")}</span>${escapeHTML(goal)}</li>`).join("")}
          </ul>
          <div class="coach-preview">
            <span class="mini-orb" aria-hidden="true"><i></i><i></i><i></i></span>
            <div>
              <span class="coach-preview-label">Mia 会先说</span>
              <p>“${escapeHTML(scenario.opening.reply_en)}”</p>
            </div>
          </div>
          <button class="primary-button" type="button" data-action="start-session" data-id="${scenario.id}">
            <span class="button-label">开始对话</span>${icon("arrowRight")}
          </button>
          <p class="sheet-footnote">${
            isLive()
              ? "开始时会请求一次麦克风权限；之后按住按钮就能说话。"
              : "演示模式将使用预置的示例回答和预置语音，不会调用任何 AI 服务。"
          }</p>
        </div>
      `;
    }
  } else if (state.sheet.type === "hint") {
    const scenario = state.session?.scenario;
    content = `
      <div class="sheet-hint">
        <div class="sheet-topline">
          <span class="sheet-kicker">A LITTLE HELP</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">
            ${icon("x")}
          </button>
        </div>
        <h2>第一句，可以这样开头</h2>
        <p class="sheet-description">这些句型是台阶，不是标准答案。换成你自己的信息就好。</p>
        <div class="hint-goal"><span>${icon("target")}</span>${escapeHTML(state.session?.currentGoal || "用完整的句子回答 Mia")}</div>
        <div class="hint-list">
          ${(scenario?.hints || []).map((hint, index) => `<div class="hint-sentence"><span>0${index + 1}</span>${escapeHTML(hint)}</div>`).join("")}
        </div>
        <button class="primary-button" type="button" data-action="close-sheet"><span>我试试看</span>${icon("mic")}</button>
      </div>
    `;
  } else if (state.sheet.type === "confirm-clear") {
    content = `
      <div class="sheet-confirm">
        <div class="sheet-topline">
          <span class="sheet-kicker">CLEAR RECORDS</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">
            ${icon("x")}
          </button>
        </div>
        <h2>清空全部练习记录？</h2>
        <p class="sheet-description">复盘、统计和练习记录都会从这台设备上删除，此操作无法撤销。</p>
        <div class="sheet-action-row">
          <button class="secondary-button" type="button" data-action="close-sheet">先留着</button>
          <button class="danger-button" type="button" data-action="confirm-clear-records">${icon("trash")} 确认清空</button>
        </div>
      </div>
    `;
  } else if (state.sheet.type === "plan" && state.learner?.plan) {
    const learner = state.learner;
    const plan = learner.plan;
    const progress = planProgress(learner);
    content = `
      <div class="sheet-plan">
        <div class="sheet-topline">
          <span class="sheet-kicker">YOUR 7-DAY PATH</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">
            ${icon("x")}
          </button>
        </div>
        <h2>${escapeHTML(plan.profile_title)}</h2>
        <p class="sheet-description">${escapeHTML(plan.goal_label)} · ${escapeHTML(plan.focus_label)} · 每天 ${plan.daily_minutes} 分钟。清单可以按自己的节奏完成；完成一轮后，下一项会自动接上。</p>
        <div class="sheet-plan-progress">
          <div class="path-progress-bar"><i style="width: ${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%"></i></div>
          <span>${progress.done}/${progress.total} 已完成</span>
        </div>
        <div class="sheet-plan-list">
          ${plan.tasks
            .map((task) => {
              const done = progress.completed.has(task.id);
              const current = progress.nextTask?.id === task.id;
              return `<div class="sheet-plan-task ${done ? "is-done" : ""} ${current ? "is-current" : ""}">
                <span class="sheet-task-day"><small>DAY</small><strong>${task.day}</strong></span>
                <span class="sheet-task-copy"><em>${task.type === "review" ? "错题复习" : escapeHTML(task.scenario_title)} · ${task.estimated_minutes} 分钟</em><strong>${escapeHTML(task.title)}</strong><small>${escapeHTML(task.description)}</small></span>
                <span class="sheet-task-state">${done ? icon("check") : current ? icon("arrowRight") : ""}</span>
              </div>`;
            })
            .join("")}
        </div>
        ${
          progress.nextTask
            ? `<button class="primary-button" type="button" data-action="start-plan-task" data-task-id="${progress.nextTask.id}"><span>${progress.nextTask.type === "review" ? "开始下一项 · 错题复习" : "开始下一项 · " + escapeHTML(progress.nextTask.scenario_title)}</span>${icon("arrowRight")}</button>`
            : `<div class="sheet-plan-finished">${icon("sparkles")} 7 天路径已全部完成，去自由练习里继续开口吧。</div>`
        }
        <div class="sheet-plan-links">
          <button class="text-switch" type="button" data-action="start-onboarding">${icon("refresh")} 重新评估路径</button>
          <button class="text-switch" type="button" data-action="close-sheet">稍后再练</button>
        </div>
      </div>
    `;
  } else if (state.sheet.type === "forgot-password") {
    content = `
      <div class="sheet-confirm">
        <div class="sheet-topline">
          <span class="sheet-kicker">ACCOUNT HELP</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">${icon("x")}</button>
        </div>
        <h2>忘记密码？</h2>
        <p class="sheet-description">这是本机演示账号，没有连接邮箱服务器，所以暂时不能发送重置链接。你可以回到注册页，用另一个邮箱创建新账号；两个账号的学习记录互不影响。</p>
        <button class="primary-button" type="button" data-action="close-sheet"><span>知道了</span>${icon("check")}</button>
      </div>
    `;
  } else if (state.sheet.type === "confirm-logout") {
    content = `
      <div class="sheet-confirm">
        <div class="sheet-topline">
          <span class="sheet-kicker">SIGN OUT</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">${icon("x")}</button>
        </div>
        <h2>退出当前账号？</h2>
        <p class="sheet-description">你的学习路径、复盘与错题会保留在这台设备上；下次登录同一账号会继续。</p>
        <div class="sheet-action-row">
          <button class="secondary-button" type="button" data-action="close-sheet">继续学习</button>
          <button class="primary-button" type="button" data-action="confirm-logout"><span>退出登录</span>${icon("arrowRight")}</button>
        </div>
      </div>
    `;
  } else if (state.sheet.type === "about") {
    content = `
      <div class="sheet-about">
        <div class="sheet-topline">
          <span class="sheet-kicker">ABOUT THIS BUILD</span>
          <button class="icon-btn icon-btn--soft" type="button" data-action="close-sheet" aria-label="关闭">
            ${icon("x")}
          </button>
        </div>
        <div class="about-brand">${brandMark("brand-symbol--about")}<div><h2>EchoCoach</h2><p>回声口语 · 一个 48 小时 MVP</p></div></div>
        <p class="sheet-description">它借鉴 Speak 的核心学习闭环：真实场景对话 → 即时纠错 → 练习复盘。界面、品牌与代码均为本次演示独立制作，与 Speak 官方无关。</p>
        <div class="about-grid">
          <div><strong>已实现</strong><span>欢迎页 · 本机账号 · 移动端 PWA · 4 个场景 · 7 天学习路径 · 错题复习 · 结构化纠错 · 复盘 · 本地记录</span></div>
          <div><strong>真实 AI 模式</strong><span>智谱 GLM-4.7-Flash 提供免费真实对话与复盘；可选 SiliconFlow 语音识别与合成；仅智谱 Key 时用文字回答 + 浏览器朗读</span></div>
          <div><strong>明确没做</strong><span>服务端账号与多端同步 · 邮箱验证/找回密码 · 声学发音打分 · 实时全双工 · 真实支付</span></div>
        </div>
        <p class="sheet-footnote">演示模式里的回答与点评来自预置脚本，配置 API Key 后切换到实时 AI。</p>
        <button class="primary-button" type="button" data-action="close-sheet"><span>知道了</span>${icon("check")}</button>
      </div>
    `;
  }
  sheetRoot.innerHTML = `
    <button class="sheet-backdrop" type="button" data-action="close-sheet" aria-label="关闭弹窗" tabindex="-1"></button>
    <section class="sheet-panel" role="dialog" aria-modal="true" aria-label="练习详情">
      <div class="sheet-handle" aria-hidden="true"></div>
      ${content}
    </section>
  `;
  sheetRoot.classList.add("is-open");
}

/* -------------------------------- session UI ------------------------------- */

function coachAvatarHTML(extraClass = "") {
  return `<span class="coach-avatar ${extraClass}" aria-hidden="true"><i></i><i></i><i></i></span>`;
}

function audioButtonInner(playing) {
  return playing
    ? `<span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>正在播放</span>`
    : `${icon("volume")}<span>听 Mia 说</span>`;
}

function renderCoachMessage(message, showTranslation, animate) {
  const playing = state.playingId === message.id;
  let audioHtml = "";
  if (message.audio_url || message.browserVoice) {
    audioHtml = `<button class="audio-pill ${playing ? "is-playing" : ""}" type="button" data-action="play-audio" data-msg-id="${message.id}" aria-label="${playing ? "暂停 Mia 的语音" : "播放 Mia 的语音"}">${audioButtonInner(playing)}</button>`;
  } else if (message.audio_loading) {
    audioHtml = `<span class="audio-pending"><i class="tiny-spinner"></i>语音准备中…</span>`;
  }

  let feedbackHtml = "";
  if (message.correction) {
    const correction = message.correction;
    feedbackHtml = `
      <div class="feedback-card">
        <div class="feedback-head">
          <span class="feedback-title">${icon("sparkles")} 表达升级</span>
          <span class="feedback-type">${escapeHTML(CORRECTION_LABELS[correction.type] || "表达")}</span>
        </div>
        <div class="feedback-compare">
          <p class="feedback-original">${escapeHTML(correction.original)}</p>
          <p class="feedback-better"><span>${icon("arrowRight")}</span>${escapeHTML(correction.better)}</p>
        </div>
        <p class="feedback-reason">${escapeHTML(correction.reason)}</p>
        ${message.praise ? `<p class="feedback-praise">${icon("check")} ${escapeHTML(message.praise)}</p>` : ""}
      </div>
    `;
  } else if (message.praise) {
    feedbackHtml = `
      <div class="praise-card">
        <span class="praise-check">${icon("check")}</span>
        <span>${escapeHTML(message.praise)}</span>
      </div>
    `;
  }

  return `
    <div class="message-row message-row--coach ${animate ? "message-new" : ""}" data-msg-id="${message.id}">
      ${coachAvatarHTML()}
      <div class="coach-message-content">
        <div class="coach-bubble">
          <p class="coach-en">${escapeHTML(message.content_en)}</p>
          ${showTranslation && message.content_zh ? `<p class="coach-zh">${escapeHTML(message.content_zh)}</p>` : ""}
        </div>
        ${audioHtml ? `<div class="coach-actions">${audioHtml}</div>` : ""}
        ${feedbackHtml}
      </div>
    </div>
  `;
}

function renderUserMessage(message, animate) {
  return `
    <div class="message-row message-row--user ${animate ? "message-new" : ""}" data-msg-id="${message.id}">
      <div class="user-bubble">
        <span class="user-tag">YOU</span>
        <p>${escapeHTML(message.content)}</p>
      </div>
    </div>
  `;
}

function renderTypingIndicator(label = "Mia 正在想怎么回应") {
  return `
    <div class="message-row message-row--coach typing-row">
      ${coachAvatarHTML()}
      <div class="coach-bubble coach-bubble--typing">
        <span>${escapeHTML(label)}</span>
        <span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>
    </div>
  `;
}

function goalRow(goal) {
  if (!goal) return "";
  return `
    <div class="current-goal">
      <span class="goal-icon">${icon("target")}</span>
      <span class="goal-copy"><small>本轮任务</small><strong>${escapeHTML(goal)}</strong></span>
    </div>
  `;
}

function renderVoiceComposer(session, goal) {
  const playing = Boolean(state.playingId);
  return `
    <div class="voice-composer">
      ${goalRow(goal)}
      <div class="voice-controls">
        <button class="side-control" type="button" data-action="open-hint" aria-label="看句型提示">
          <span class="side-control-icon">${icon("lightbulb")}</span><span>提示</span>
        </button>
        <button class="talk-button" id="talk-btn" type="button" aria-label="按住说话">
          <span class="talk-idle">${icon("mic")}<span>按住说</span></span>
        </button>
        <button class="side-control" type="button" data-action="toggle-input" aria-label="改用文字回答">
          <span class="side-control-icon">${icon("keyboard")}</span><span>打字</span>
        </button>
      </div>
      <p class="composer-hint" id="composer-hint">${
        playing ? "Mia 正在说 · 按住按钮可以打断并回答" : "按住按钮，用英语回答"
      }</p>
    </div>
  `;
}

function renderTextComposer(session, goal) {
  const demo = !session.live;
  const canSwitch = demo || session.voiceAvailable;
  const freeTextOnly = session.live && !session.voiceAvailable;
  return `
    <div class="text-composer">
      <div class="text-composer-top">
        <span class="mini-goal">${icon("target")} ${escapeHTML(goal || "用英语回答 Mia")}</span>
        ${
          canSwitch
            ? `<button class="text-switch" type="button" data-action="toggle-input">${icon(demo ? "sparkles" : "mic")} ${demo ? "返回示例回答" : "换成语音"}</button>`
            : `<span class="text-mode-tag">${icon("sparkles")} 免费模型 · 文字模式</span>`
        }
      </div>
      <div class="text-entry">
        <textarea id="answer-input" rows="2" maxlength="1200" enterkeyhint="send"
          placeholder="用英语写下你的回答…" aria-label="用英语写下你的回答">${escapeHTML(state.draftText)}</textarea>
        <button class="send-button" id="send-answer" type="button" data-action="send-text" aria-label="发送回答" ${
          state.draftText.trim() ? "" : "disabled"
        }>${icon("send")}</button>
      </div>
      <p class="composer-hint">${
        demo
          ? "演示模式：自定义回答也会得到预置回复，不会调用大模型。"
          : freeTextOnly
            ? "已接入真实免费模型：先以文字回答；Mia 会用浏览器语音朗读。配置语音服务后可按住说。"
            : "文字回答同样会被记录、纠错并生成复盘。"
      }</p>
    </div>
  `;
}

function renderDemoComposer(session, goal) {
  const index = session.answers;
  const step = session.scenario.demo_steps?.[index];
  if (!step) {
    return `<div class="completion-composer"><button class="primary-button" type="button" data-action="finish-session"><span>查看练习复盘</span>${icon("arrowRight")}</button></div>`;
  }
  return `
    <div class="demo-composer">
      ${goalRow(goal)}
      <div class="demo-card">
        <div class="demo-card-head">
          <span class="demo-label">演示模式 · 示例回答 ${index + 1}/${session.maxTurns}</span>
          <button class="text-switch" type="button" data-action="toggle-input">${icon("keyboard")} 自己打字</button>
        </div>
        <button class="sample-answer" type="button" data-action="use-sample">
          <span class="sample-answer-text">${escapeHTML(step.sample_answer)}</span>
          <span class="sample-answer-send">${icon("send")}</span>
        </button>
        <p class="demo-note">${icon("info")} 下面是预置脚本，不会调用语音识别或大模型；配置 API Key 后重启即可真人式开口。</p>
      </div>
    </div>
  `;
}

function renderProcessingComposer(label, detail) {
  return `
    <div class="processing-composer">
      <span class="processing-spinner" aria-hidden="true"></span>
      <div><strong>${escapeHTML(label)}</strong><p>${escapeHTML(detail)}</p></div>
    </div>
  `;
}

function renderErrorComposer(session) {
  return `
    <div class="error-composer" role="alert">
      <div class="error-copy">
        <span class="error-symbol">!</span>
        <div><strong>刚才没接上</strong><p>${escapeHTML(session.error?.message || "请再试一次。")}</p></div>
      </div>
      <div class="error-actions">
        <button class="secondary-small" type="button" data-action="cancel-pending">取消这一步</button>
        <button class="primary-small" type="button" data-action="retry-pending">${icon("refresh")} 重试</button>
      </div>
    </div>
  `;
}

function renderComposer(session) {
  const goal = session.currentGoal || "";
  if (session.phase === "transcribing") {
    return renderProcessingComposer("正在听懂你…", "把刚才的语音变成文字");
  }
  if (session.phase === "thinking") {
    return renderProcessingComposer("Mia 正在想怎么回应…", "组织一句自然的反馈和追问");
  }
  if (session.phase === "summarizing") {
    return renderProcessingComposer("Mia 正在整理你的表达…", "准备练习复盘");
  }
  if (session.phase === "error") {
    return renderErrorComposer(session);
  }
  if (session.phase === "complete") {
    return `
      <div class="completion-composer">
        <div class="completion-note">${icon("sparkles")}<span>${session.answers} 轮对话完成，听听 Mia 怎么说</span></div>
        <button class="primary-button" type="button" data-action="finish-session">
          <span>查看练习复盘</span>${icon("arrowRight")}
        </button>
      </div>
    `;
  }
  if (session.inputMode === "text") {
    return renderTextComposer(session, goal);
  }
  if (session.live) {
    return renderVoiceComposer(session, goal);
  }
  return renderDemoComposer(session, goal);
}

function renderSession() {
  const session = state.session;
  if (!session) return renderBootError();
  const showTranslation = state.settings.showTranslation;
  const segments = Array.from({ length: session.maxTurns }, (_, index) => {
    let status = "";
    if (index < session.answers) status = "is-done";
    else if (index === session.answers && session.phase !== "complete") status = "is-current";
    return `<i class="${status}"></i>`;
  }).join("");
  const messages = session.messages
    .map((message) => {
      const animate = message.id === session.animateId;
      return message.role === "coach"
        ? renderCoachMessage(message, showTranslation, animate)
        : renderUserMessage(message, animate);
    })
    .join("");
  const showTyping =
    session.phase === "thinking" && session.messages[session.messages.length - 1]?.role === "user";
  return `
    <div class="screen session-screen ${session.live ? "session-screen--live" : "session-screen--demo"}">
      <header class="session-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="leave-session" aria-label="退出本次练习">
          ${icon("arrowLeft")}
        </button>
        <div class="session-title">
          <h1>${escapeHTML(session.scenario.title)}</h1>
          <p><span class="online-dot"></span>Mia · ${session.live ? "实时 AI 教练" : "演示脚本"}</p>
        </div>
        <span class="session-count"><strong>${session.answers}</strong>/${session.maxTurns}</span>
      </header>
      <div class="turn-track" aria-label="已完成 ${session.answers} / ${session.maxTurns} 轮">${segments}</div>
      <section class="chat-scroll" id="chat-scroll" aria-label="对话记录">
        <div class="chat-date-chip">${session.scenario.kicker} · ${escapeHTML(session.scenario.level)}</div>
        <div class="chat-thread">
          ${messages}
          ${showTyping ? renderTypingIndicator() : ""}
        </div>
      </section>
      <footer class="composer">${renderComposer(session)}</footer>
    </div>
  `;
}

/* -------------------------------- summary UI ------------------------------- */

function renderSummaryLoading() {
  return `
    <div class="screen summary-screen summary-screen--waiting">
      <header class="summary-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="summary-back" aria-label="返回">
          ${icon("arrowLeft")}
        </button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>练习复盘</span></div>
        <span class="summary-mode">整理中</span>
      </header>
      <div class="summary-wait">
        <div class="waiting-art" aria-hidden="true">
          <span class="waiting-ring waiting-ring--one"></span>
          <span class="waiting-ring waiting-ring--two"></span>
          <span class="waiting-orb"><i></i><i></i><i></i></span>
          <span class="waiting-spark">${icon("sparkles")}</span>
        </div>
        <p class="eyebrow">YOUR REVIEW IS BREWING</p>
        <h1>Mia 正在整理<br><em>你的表达。</em></h1>
        <p>把亮点、卡点和下一次练习建议，收进这一份复盘里。</p>
        <div class="waiting-dots" aria-hidden="true"><i></i><i></i><i></i></div>
      </div>
    </div>
  `;
}

function renderSummaryError() {
  return `
    <div class="screen summary-screen summary-screen--waiting">
      <header class="summary-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="summary-back" aria-label="返回">
          ${icon("arrowLeft")}
        </button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>练习复盘</span></div>
        <span class="summary-mode">出了点小状况</span>
      </header>
      <div class="summary-wait">
        <div class="error-orb" aria-hidden="true">!</div>
        <p class="eyebrow">ONE MORE TRY</p>
        <h1>复盘还没出来，<br><em>再试一次。</em></h1>
        <p>${escapeHTML(state.summaryError || "刚才的请求没有成功，你的对话还在。")}</p>
        <div class="summary-error-actions">
          <button class="primary-button primary-button--compact" type="button" data-action="retry-summary">
            <span>重新生成复盘</span>${icon("refresh")}
          </button>
          <button class="text-link" type="button" data-action="summary-home">先回到首页</button>
        </div>
      </div>
    </div>
  `;
}

function renderStrengthCards(strengths) {
  return strengths
    .map(
      (text, index) => `
      <div class="strength-item">
        <span class="strength-num">0${index + 1}</span>
        <p>${escapeHTML(text)}</p>
      </div>`,
    )
    .join("");
}

function renderImprovementCards(improvements) {
  return improvements
    .map(
      (item, index) => `
      <div class="upgrade-card">
        <div class="upgrade-head">
          <span class="upgrade-index">0${index + 1}</span>
          <h3>${escapeHTML(item.title)}</h3>
        </div>
        <div class="upgrade-compare">
          <div class="upgrade-row upgrade-row--before"><span>原来</span><p>${escapeHTML(item.original)}</p></div>
          <div class="upgrade-row upgrade-row--after"><span>更好</span><p>${escapeHTML(item.better)}</p></div>
        </div>
        <p class="upgrade-reason">${escapeHTML(item.reason)}</p>
      </div>`,
    )
    .join("");
}

function renderSummary() {
  if (state.summaryLoading) return renderSummaryLoading();
  if (state.summaryError) return renderSummaryError();
  const wrapped = state.summaryView;
  if (!wrapped) return renderSummaryError();
  const { summary, scenario } = wrapped;
  return `
    <div class="screen summary-screen accent-${scenario.accent}">
      <header class="summary-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="summary-back" aria-label="返回">
          ${icon("arrowLeft")}
        </button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>练习复盘</span></div>
        <span class="summary-mode">${wrapped.mode === "live" ? "AI 复盘" : "演示复盘"}</span>
      </header>
      <div class="page-content summary-content">
        <section class="summary-head reveal">
          <p class="eyebrow">${escapeHTML(scenario.kicker)} <span class="eyebrow-dot"></span> ${escapeHTML(scenario.title)}</p>
          <h1>${escapeHTML(summary.headline)}</h1>
          <p class="summary-overview">${escapeHTML(summary.overview)}</p>
        </section>

        <section class="score-card reveal" style="--delay: .06s">
          <div class="score-ring" style="--score: ${summary.overall}">
            <div class="score-ring-inner"><strong>${summary.overall}</strong><span>本次表现</span></div>
          </div>
          <div class="score-copy">
            <span class="score-eyebrow">${icon("sparkles")} MIA'S NOTE</span>
            <p>你完成了「${escapeHTML(scenario.title)}」的 ${Number(wrapped.answers) || 0} 轮对话。</p>
            <small>基于对话文字的形成性反馈，不是考试分数。</small>
          </div>
        </section>

        ${
          wrapped.newMistakes || wrapped.planTaskCompleted
            ? `<div class="summary-loop-strip reveal" style="--delay: .08s">
                ${wrapped.newMistakes ? `<span>${icon("bookOpen")} 已自动收进错题本 <strong>${wrapped.newMistakes}</strong> 个表达</span>` : ""}
                ${wrapped.planTaskCompleted ? `<span>${icon("check")} 已完成路径打卡</span>` : ""}
              </div>`
            : ""
        }

        <section class="metrics-card reveal" style="--delay: .1s" aria-label="能力维度">
          ${summary.scores
            .map(
              (score) => `
            <div class="metric-row">
              <div class="metric-top"><span>${escapeHTML(score.label)}</span><strong>${score.score}</strong></div>
              <div class="metric-bar" role="presentation"><i style="width: ${score.score}%"></i></div>
              <p>${escapeHTML(score.note)}</p>
            </div>`,
            )
            .join("")}
        </section>

        <section class="summary-block reveal" style="--delay: .14s">
          <div class="block-title"><span class="block-icon">${icon("check")}</span><h2>你做得好的地方</h2></div>
          <div class="strength-list">${renderStrengthCards(summary.strengths)}</div>
        </section>

        <section class="summary-block reveal" style="--delay: .18s">
          <div class="block-title"><span class="block-icon block-icon--coral">${icon("sparkles")}</span><h2>下次这样说，会更自然</h2></div>
          <div class="upgrade-list">${renderImprovementCards(summary.improvements)}</div>
        </section>

        <section class="next-steps reveal" style="--delay: .22s">
          <p class="eyebrow">NEXT PRACTICE</p>
          <h2>下一步，这样练</h2>
          <ol>
            ${summary.next_steps.map((item) => `<li><span></span><p>${escapeHTML(item)}</p></li>`).join("")}
          </ol>
        </section>

        <p class="text-disclaimer">${icon("info")} 本次评分与建议由 AI 依据文字对话生成，不包含声学发音评分，也不是标准化考试结果。</p>

        <div class="summary-actions">
          <button class="primary-button" type="button" data-action="practice-again" data-id="${scenario.id}">
            <span>再练一次</span>${icon("refresh")}
          </button>
          <button class="secondary-button" type="button" data-action="summary-home">
            换个场景${icon("arrowRight")}
          </button>
        </div>
      </div>
    </div>
  `;
}

/* ----------------------------- welcome & auth ------------------------------- */

function openAuth(mode = "login") {
  state.authMode = mode === "register" ? "register" : "login";
  state.authError = null;
  state.authBusy = false;
  state.screen = "auth";
  state.sheet = null;
  render();
  view.scrollTop = 0;
}

function setAuthButtonBusy(busy) {
  const button = document.getElementById("auth-submit");
  if (!button) return;
  button.disabled = busy;
  const label = button.querySelector("span");
  if (label) {
    label.textContent = busy
      ? "正在验证…"
      : state.authMode === "login"
        ? "登录，继续练习"
        : "创建账号并开始";
  }
}

function showAuthError(message) {
  state.authError = message;
  state.authBusy = false;
  setAuthButtonBusy(false);
  const box = document.getElementById("auth-error");
  if (box) {
    box.classList.remove("hidden");
    const text = box.querySelector("span");
    if (text) text.textContent = message;
  }
}

async function submitAuth() {
  if (state.authBusy) return;
  const register = state.authMode === "register";
  const email = (document.getElementById("auth-email")?.value || "").trim().toLowerCase();
  const password = document.getElementById("auth-password")?.value || "";
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!validEmail) {
    showAuthError("请输入有效的邮箱地址。");
    return;
  }
  if (!password) {
    showAuthError("请输入密码。");
    return;
  }
  if (register && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
    showAuthError("密码至少 8 位，并且同时包含字母和数字。");
    return;
  }
  const users = getStoredUsers();
  let name = "";
  let confirm = "";
  if (register) {
    name = (document.getElementById("auth-name")?.value || "").trim();
    confirm = document.getElementById("auth-confirm")?.value || "";
    const agreed = Boolean(document.getElementById("auth-agree")?.checked);
    if (name.length < 2 || name.length > 20) {
      showAuthError("昵称需要 2–20 个字符。");
      return;
    }
    if (password !== confirm) {
      showAuthError("两次输入的密码不一致。");
      return;
    }
    if (!agreed) {
      showAuthError("请先勾选同意本机保存数据说明。");
      return;
    }
    if (users.some((user) => user.email === email)) {
      showAuthError("这个邮箱已经注册过，请直接登录。");
      return;
    }
  } else if (!users.some((user) => user.email === email)) {
    showAuthError("邮箱或密码不正确。");
    return;
  }

  state.authBusy = true;
  state.authError = null;
  setAuthButtonBusy(true);
  try {
    if (register) {
      if (!globalThis.crypto?.subtle) {
        throw new Error("当前不是 HTTPS 安全环境，无法安全保存账号。请通过 HTTPS 地址打开。");
      }
      const salt = randomHex(16);
      const passwordHash = await hashPassword(password, salt);
      const latestUsers = getStoredUsers();
      const newUser = {
        id: `usr_${randomHex(6)}`,
        name,
        email,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      if (latestUsers.length === 0) adoptLegacyData(newUser.id);
      latestUsers.push(newUser);
      try {
        localStorage.setItem(AUTH_STORAGE.users, JSON.stringify(latestUsers));
      } catch {
        throw new Error("浏览器存储空间不可用，无法创建账号。");
      }
      activateUser(newUser);
      finishAuthNavigation(true);
    } else {
      const record = users.find((user) => user.email === email);
      if (!record) throw new Error("邮箱或密码不正确。");
      const passwordHash = await hashPassword(password, record.salt);
      if (passwordHash !== record.passwordHash) throw new Error("邮箱或密码不正确。");
      activateUser(record);
      finishAuthNavigation(false);
    }
  } catch (error) {
    showAuthError(error?.message || "操作没有完成，请再试一次。");
  }
}

function finishAuthNavigation(isNewAccount) {
  const name = state.currentUser?.name || "";
  state.authBusy = false;
  state.authError = null;
  state.authMode = "login";
  state.sheet = null;
  state.onboarding = null;
  state.review = null;
  state.session = null;
  state.sessionBusy = false;
  state.summaryView = null;
  state.draftText = "";
  if (!state.learner && !onboardingIsSkipped()) {
    state.onboarding = newOnboardingState();
    state.screen = "onboarding";
  } else {
    state.screen = "home";
  }
  render();
  view.scrollTop = 0;
  toast(isNewAccount ? `欢迎加入，${name}。` : `欢迎回来，${name}。`, "info");
}

function logoutUser() {
  cancelActiveHold();
  stopAudio();
  try {
    localStorage.removeItem(AUTH_STORAGE.session);
  } catch {
    /* ignore */
  }
  currentUser = null;
  activeUserId = null;
  state.currentUser = null;
  state.settings = { ...DEFAULT_SETTINGS };
  state.records = [];
  state.learner = null;
  state.mistakes = [];
  state.subscription = null;
  state.onboarding = null;
  state.review = null;
  state.session = null;
  state.summaryView = null;
  state.summaryLoading = false;
  state.summaryError = null;
  state.sheet = null;
  state.authError = null;
  state.authMode = "login";
  state.paywallFrom = "profile";
  state.screen = "welcome";
  render();
  view.scrollTop = 0;
}

function renderWelcome() {
  const features = [
    { icon: "mic", title: "AI 口语陪练", desc: "真实场景、即时纠错" },
    { icon: "listChecks", title: "7 天学习路径", desc: "每天知道下一步练什么" },
    { icon: "bookOpen", title: "错题复习", desc: "把卡住的表达真正练会" },
  ];
  return `
    <div class="screen welcome-screen">
      <header class="welcome-topbar">
        <div class="brand-button">${brandMark()}<span class="brand-word">EchoCoach</span></div>
        <span class="welcome-edition">BETA</span>
      </header>
      <div class="page-content welcome-content">
        <section class="welcome-copy reveal">
          <p class="eyebrow">YOUR VOICE, EVERY DAY</p>
          <h1>从第一句开始，<br><em>把英语说成你的。</em></h1>
          <p class="welcome-lead">和 Mia 练真实场景，把每一次“卡住”，变成下一次能说出口的表达。</p>
        </section>

        <div class="welcome-art reveal" style="--delay: .06s" aria-hidden="true">
          <span class="welcome-orbit welcome-orbit--one"></span>
          <span class="welcome-orbit welcome-orbit--two"></span>
          <div class="welcome-orb"><i></i><i></i><i></i></div>
          <span class="welcome-bubble welcome-bubble--one">Nice to meet you!</span>
          <span class="welcome-bubble welcome-bubble--two">One small step.</span>
          <span class="welcome-spark">${icon("sparkles")}</span>
        </div>

        <div class="welcome-features reveal" style="--delay: .1s">
          ${features
            .map(
              (item) => `<div class="welcome-feature"><span>${icon(item.icon)}</span><div><strong>${item.title}</strong><small>${item.desc}</small></div></div>`,
            )
            .join("")}
        </div>

        <div class="welcome-actions reveal" style="--delay: .14s">
          <button class="primary-button" type="button" data-action="open-auth" data-mode="login">
            <span>登录</span>${icon("arrowRight")}
          </button>
          <button class="secondary-button" type="button" data-action="open-auth" data-mode="register">
            <span>注册新账号</span>${icon("sparkles")}
          </button>
        </div>
        <p class="welcome-legal">${icon("shield")} 演示版账号只保存在这台设备，不会发送邮件或短信验证码。</p>
      </div>
    </div>
  `;
}

function renderAuth() {
  const register = state.authMode === "register";
  return `
    <div class="screen auth-screen">
      <header class="onboarding-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="auth-back" aria-label="返回欢迎页">${icon("arrowLeft")}</button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>${register ? "创建账号" : "登录 EchoCoach"}</span></div>
        <span class="welcome-edition">本机账号</span>
      </header>
      <div class="page-content auth-content">
        <p class="eyebrow">${register ? "START YOUR PATH" : "WELCOME BACK"}</p>
        <h1>${register ? "第一次来？<br><em>先建个账号。</em>" : "欢迎回来，<br><em>继续开口。</em>"}</h1>
        <p class="auth-lead">${
          register
            ? "账号用于在这台设备保存学习路径、错题本与复盘。演示版不会向邮箱发送验证码。"
            : "登录后继续你的学习路径、错题本和练习复盘。"
        }</p>
        <form class="auth-form" id="auth-form" novalidate>
          ${
            register
              ? `<label class="auth-field"><span>昵称</span><div class="auth-input-wrap">${icon("user")}<input id="auth-name" name="name" type="text" autocomplete="nickname" maxlength="20" placeholder="怎么称呼你？" /></div></label>`
              : ""
          }
          <label class="auth-field"><span>邮箱</span><div class="auth-input-wrap">${icon("mail")}<input id="auth-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="name@example.com" /></div></label>
          <label class="auth-field"><span>密码</span><div class="auth-input-wrap">${icon("lock")}<input id="auth-password" name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" placeholder="${register ? "至少 8 位，包含字母和数字" : "输入你的密码"}" /></div></label>
          ${
            register
              ? `<label class="auth-field"><span>确认密码</span><div class="auth-input-wrap">${icon("lock")}<input id="auth-confirm" name="confirm" type="password" autocomplete="new-password" placeholder="再输入一次密码" /></div></label>`
              : ""
          }
          <div id="auth-error" class="auth-error ${state.authError ? "" : "hidden"}" role="alert">${icon("info")}<span>${escapeHTML(state.authError || "")}</span></div>
          ${
            register
              ? `<label class="auth-consent"><input id="auth-agree" type="checkbox" /><span>我同意演示版将学习数据保存在这台设备，并知晓本演示不发送验证邮件。</span></label>`
              : ""
          }
          <button class="primary-button auth-submit" id="auth-submit" type="submit" ${state.authBusy ? "disabled" : ""}>
            <span>${state.authBusy ? "正在验证…" : register ? "创建账号并开始" : "登录，继续练习"}</span>${icon("arrowRight")}
          </button>
        </form>
        <div class="auth-links">
          ${
            register
              ? `<span>已经有账号？</span><button class="text-switch" type="button" data-action="open-auth" data-mode="login">直接登录</button>`
              : `<button class="text-switch" type="button" data-action="open-auth" data-mode="register">没有账号？注册</button><button class="text-switch" type="button" data-action="forgot-password">忘记密码？</button>`
          }
        </div>
        <p class="auth-footnote">${icon("shield")} 密码仅在本机进行加盐哈希保存，不会上传服务器。本演示账号不等同于正式线上账号系统。</p>
      </div>
    </div>
  `;
}

/* ------------------------------- onboarding -------------------------------- */

function onboardingIsSkipped() {
  const key = scopedKey(STORAGE.onboardingSkipped);
  if (!key) return false;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function newOnboardingState(prefill = null) {
  return {
    step: 0,
    answers: {
      goal: prefill?.goal ?? null,
      confidence: prefill?.confidence ?? null,
      focus: prefill?.focus ?? null,
      minutes: prefill?.minutes ?? null,
    },
    loading: false,
    error: null,
    result: null,
  };
}

function beginOnboarding(prefill = false) {
  stopAudio();
  state.onboardingFrom = ["profile", "review"].includes(state.screen) ? state.screen : "home";
  state.onboarding = newOnboardingState(prefill ? state.learner?.answers : null);
  state.screen = "onboarding";
  state.sheet = null;
  state.draftText = "";
  render();
  view.scrollTop = 0;
}

function chooseOnboardingOption(field, rawValue) {
  const onboarding = state.onboarding;
  if (!onboarding || onboarding.loading) return;
  onboarding.answers[field] = field === "minutes" ? Number(rawValue) : rawValue;
  onboarding.error = null;
  if (onboarding.step < ONBOARDING_STEPS.length - 1) {
    onboarding.step += 1;
    render();
    view.scrollTop = 0;
    return;
  }
  generateLearningPlan();
}

async function generateLearningPlan() {
  const onboarding = state.onboarding;
  if (!onboarding) return;
  onboarding.loading = true;
  onboarding.error = null;
  render();
  try {
    const plan = await api("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(onboarding.answers),
    });
    if (state.screen !== "onboarding" || state.onboarding !== onboarding) return;
    onboarding.result = plan;
    onboarding.loading = false;
    render();
    view.scrollTop = 0;
  } catch (error) {
    if (state.screen !== "onboarding" || state.onboarding !== onboarding) return;
    onboarding.loading = false;
    onboarding.error = error.message || "学习路径没有生成成功，请再试一次。";
    render();
  }
}

function finishOnboarding() {
  const onboarding = state.onboarding;
  if (!onboarding?.result) return;
  state.learner = {
    answers: onboarding.answers,
    plan: onboarding.result,
    createdAt: new Date().toISOString(),
    completedTaskIds: [],
  };
  saveLearner();
  try {
    const key = scopedKey(STORAGE.onboardingSkipped);
    if (key) localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  state.onboarding = null;
  state.screen = "home";
  state.draftText = "";
  render();
  view.scrollTop = 0;
  toast("已为你排好 7 天学习路径。", "info");
}

function skipOnboarding() {
  const key = scopedKey(STORAGE.onboardingSkipped);
  try {
    if (key) localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
  const target = state.onboardingFrom === "profile" ? "profile" : "home";
  state.onboarding = null;
  state.screen = target;
  render();
}

function renderOnboardingGenerating() {
  return `
    <div class="screen onboarding-screen onboarding-screen--generating">
      <header class="onboarding-topbar">
        <div class="brand-button">${brandMark()}<span class="brand-word">EchoCoach</span></div>
        <span class="mode-pill mode-pill--demo">Mia 正在规划</span>
      </header>
      <div class="onboarding-generating">
        <div class="waiting-art" aria-hidden="true">
          <span class="waiting-ring waiting-ring--one"></span>
          <span class="waiting-ring waiting-ring--two"></span>
          <span class="waiting-orb"><i></i><i></i><i></i></span>
          <span class="waiting-spark">${icon("sparkles")}</span>
        </div>
        <p class="eyebrow">CRAFTING YOUR PATH</p>
        <h1>正在为你想一条<br><em>走得下去的路径。</em></h1>
        <p>把 4 个回答排成 7 天：4 次实战，3 次错题回炉。</p>
        <div class="waiting-dots" aria-hidden="true"><i></i><i></i><i></i></div>
      </div>
    </div>
  `;
}

function renderOnboardingResult(onboarding) {
  const plan = onboarding.result;
  return `
    <div class="screen onboarding-screen onboarding-screen--result">
      <header class="onboarding-topbar">
        <div class="brand-button">${brandMark()}<span class="brand-word">EchoCoach</span></div>
        <span class="mode-pill mode-pill--live">学习画像已生成</span>
      </header>
      <div class="page-content onboarding-result-content">
        <section class="result-intro reveal">
          <p class="eyebrow">YOUR LEARNING PROFILE</p>
          <h1>${escapeHTML(plan.profile_title)}</h1>
          <p class="result-summary">${escapeHTML(plan.profile_summary)}</p>
          <div class="result-tags">
            <span class="tag-strong">${icon("target")} ${escapeHTML(plan.goal_label)}</span>
            <span>自评起点 ${escapeHTML(plan.level)} · ${escapeHTML(plan.level_label)}</span>
            <span>重点 ${escapeHTML(plan.focus_label)}</span>
            <span>每天 ${plan.daily_minutes} 分钟</span>
          </div>
        </section>

        <section class="result-level-card reveal" style="--delay: .06s">
          <div class="result-level-icon">${icon("target")}</div>
          <div>
            <small>你的起点（自评）</small>
            <strong>${escapeHTML(plan.level)} · ${escapeHTML(plan.level_label)}</strong>
            <p>这不是正式等级证书，只用来决定练习的起步难度。</p>
          </div>
        </section>

        <div class="result-plan-head reveal" style="--delay: .1s">
          <h2>你的 7 天路径</h2>
          <span>4 次实战 + 3 次复习</span>
        </div>
        <div class="result-plan-list reveal" style="--delay: .12s">
          ${plan.tasks
            .map(
              (task) => `
              <div class="result-plan-row ${task.type === "review" ? "is-review" : ""}">
                <span class="result-day">D${task.day}</span>
                <div class="result-plan-copy">
                  <strong>${escapeHTML(task.title)}</strong>
                  <small>${task.type === "review" ? "错题复习" : escapeHTML(task.scenario_title)} · ${task.estimated_minutes} 分钟</small>
                </div>
                <span class="result-row-icon">${icon(task.type === "review" ? "refresh" : scenarioIcon(task.scenario_id))}</span>
              </div>`,
            )
            .join("")}
        </div>

        <button class="primary-button result-enter-button" type="button" data-action="finish-onboarding">
          <span>进入我的 7 天路径</span>${icon("arrowRight")}
        </button>
        <p class="text-disclaimer">${icon("info")} 起点来自你的自评；完成第一次练习后，Mia 的复盘才是对真实表达的反馈。</p>
      </div>
    </div>
  `;
}

function renderOnboarding() {
  const onboarding = state.onboarding;
  if (!onboarding) return renderHome();
  if (onboarding.result) return renderOnboardingResult(onboarding);
  if (onboarding.loading) return renderOnboardingGenerating();
  const step = ONBOARDING_STEPS[onboarding.step];
  const selected = onboarding.answers[step.key];
  const compact = step.key === "minutes";
  return `
    <div class="screen onboarding-screen onboarding-screen--question">
      <header class="onboarding-topbar">
        <div class="brand-button">${brandMark()}<span class="brand-word">EchoCoach</span></div>
        <button class="text-switch" type="button" data-action="skip-onboarding">暂时跳过</button>
      </header>
      <div class="onboarding-progress-wrap">
        <div class="onboarding-step-label"><span>STEP ${onboarding.step + 1} / ${ONBOARDING_STEPS.length}</span><span>${escapeHTML(step.label)}</span></div>
        <div class="onboarding-progress-bar"><i style="width: ${((onboarding.step + 1) / ONBOARDING_STEPS.length) * 100}%"></i></div>
      </div>
      <div class="onboarding-content">
        <div class="mia-prompt reveal">
          ${coachAvatarHTML("coach-avatar--large")}
          <div class="mia-prompt-bubble">${escapeHTML(step.bubble)}</div>
        </div>
        <h1 class="onboarding-title reveal" style="--delay: .04s">${escapeHTML(step.title).replace(/\n/g, "<br>")}</h1>
        <p class="onboarding-helper reveal" style="--delay: .07s">${escapeHTML(step.helper)}</p>
        <div class="onboarding-options ${compact ? "onboarding-options--compact" : ""}">
          ${step.options
            .map(
              (option, index) => `
              <button class="onboarding-option accent-${option.accent || "lime"} ${String(selected) === String(option.value) ? "is-selected" : ""}"
                type="button" data-action="onboarding-choose" data-field="${step.key}" data-value="${option.value}"
                style="--delay: ${0.09 + index * 0.045}s">
                ${option.badge ? `<span class="option-badge">${option.badge}</span>` : ""}
                <span class="option-icon">${icon(option.icon)}</span>
                <span class="option-copy"><strong>${escapeHTML(option.title)}</strong><small>${escapeHTML(option.desc)}</small></span>
                <span class="option-arrow">${icon("arrowRight")}</span>
              </button>`,
            )
            .join("")}
        </div>
        ${onboarding.error ? `<div class="onboarding-error" role="alert"><span>${escapeHTML(onboarding.error)}</span><button class="secondary-small" type="button" data-action="onboarding-retry-plan">${icon("refresh")} 再试一次</button></div>` : ""}
        <div class="onboarding-footer">
          ${onboarding.step > 0 ? `<button class="onboarding-back" type="button" data-action="onboarding-back">${icon("arrowLeft")} 上一题</button>` : `<span class="onboarding-footnote">约 3 分钟 · 4 个小问题</span>`}
          ${onboarding.step > 0 ? `<span class="onboarding-footnote">答案只保存在这台设备上</span>` : ""}
        </div>
      </div>
    </div>
  `;
}

/* --------------------------------- review --------------------------------- */

function startReview(queueIds = null) {
  const due = queueIds
    ? state.mistakes.filter((item) => queueIds.includes(item.id) && !item.mastered)
    : dueMistakes();
  if (!due.length) {
    toast("现在没有待复习的错题。", "info");
    return;
  }
  stopAudio();
  state.review = {
    queue: due.map((item) => item.id),
    index: 0,
    revealed: false,
    remembered: 0,
    again: 0,
    planMarked: false,
    completedTaskTitle: null,
  };
  state.screen = "review-session";
  state.sheet = null;
  render();
  view.scrollTop = 0;
}

function currentReviewMistake() {
  const review = state.review;
  if (!review) return null;
  const id = review.queue[review.index];
  return state.mistakes.find((item) => item.id === id) || null;
}

function renderReviewHub() {
  const due = dueMistakes();
  const mastered = state.mistakes.filter((item) => item.mastered);
  const nextTask = planProgress().nextTask;
  const needsPlanReview = nextTask?.type === "review";
  return `
    <div class="screen review-screen">
      ${renderTopbar()}
      <div class="page-content">
        <section class="subpage-head reveal">
          <p class="eyebrow">REVIEW &amp; GROW</p>
          <h1>错的，<br><em>练成会的。</em></h1>
          <p>每次纠错都会自动收进错题本。先回忆，再核对，把卡住的表达练成下次能说出口的句子。</p>
        </section>

        <div class="journey-stats reveal" style="--delay: .05s">
          <div class="stat-cell"><strong>${due.length}</strong><span>待复习</span></div>
          <div class="stat-divider"></div>
          <div class="stat-cell"><strong>${mastered.length}</strong><span>已掌握</span></div>
          <div class="stat-divider"></div>
          <div class="stat-cell"><strong>${state.mistakes.length}</strong><span>累计错题</span></div>
        </div>

        ${
          due.length
            ? `<section class="review-cta-card reveal" style="--delay: .08s">
                <div class="review-cta-head"><span class="block-icon block-icon--coral">${icon("refresh")}</span><div><p class="eyebrow">YOUR REVIEW</p><h2>${due.length} 个表达，等你练会</h2></div></div>
                <p>把原来的错句改对，再诚实地告诉自己：还不熟，还是已经掌握。</p>
                <button class="primary-button" type="button" data-action="start-review"><span>开始复习 · ${due.length} 题</span>${icon("arrowRight")}</button>
              </section>`
            : state.mistakes.length
              ? `<section class="review-done-card reveal" style="--delay: .08s">
                  <span class="review-done-icon">${icon("check")}</span>
                  <div><h2>今天的错题，都掌握了。</h2><p>可以回到练习里继续开口；新产生的纠错会自动回到这里。</p></div>
                  ${needsPlanReview ? `<button class="primary-button primary-button--compact" type="button" data-action="complete-review-quick"><span>完成今天的复习打卡</span>${icon("check")}</button>` : ""}
                </section>`
              : `<div class="empty-state review-empty reveal">
                  <div class="empty-art" aria-hidden="true">
                    <span class="empty-ring"></span>
                    <span class="empty-mic">${icon("bookOpen")}</span>
                    <span class="empty-star">${icon("sparkles")}</span>
                  </div>
                  <h2>还没有错题，<br>先去完成一次练习。</h2>
                  <p>你说出的每一句，Mia 都会认真听；值得改的表达会自动收进这里。</p>
                  <button class="primary-button primary-button--compact" type="button" data-action="go-home"><span>去完成第一次练习</span>${icon("arrowRight")}</button>
                </div>`
        }

        ${
          state.mistakes.length
            ? `<div class="section-head"><h2>我的错题本</h2><span class="section-note">${state.mistakes.length} 个表达</span></div>
               <div class="mistake-list">
                 ${state.mistakes
                   .map(
                     (item) => `
                   <article class="mistake-card ${item.mastered ? "is-mastered" : ""}">
                     <div class="mistake-top">
                       <span class="feedback-type">${escapeHTML(CORRECTION_LABELS[item.type] || "表达")}</span>
                       <span class="mistake-source">${escapeHTML(item.scenarioTitle || "口语练习")}</span>
                       ${item.mastered ? `<span class="mistake-mastered">${icon("check")} 已掌握</span>` : `<span class="mistake-due">待复习</span>`}
                     </div>
                     <p class="mistake-original">${escapeHTML(item.original)}</p>
                     <p class="mistake-better">${icon("arrowRight")} ${escapeHTML(item.better)}</p>
                     <p class="mistake-reason">${escapeHTML(item.reason)}</p>
                     <p class="mistake-foot">${item.reviewCount ? `已复习 ${item.reviewCount} 次` : "刚加入错题本"}${Number(item.seenCount) > 1 ? ` · 已出现 ${item.seenCount} 次` : ""}</p>
                   </article>`,
                   )
                   .join("")}
               </div>`
            : ""
        }
      </div>
    </div>
  `;
}

function renderReviewComplete(review) {
  const againCount = review.queue.filter((id) => {
    const item = state.mistakes.find((entry) => entry.id === id);
    return item && !item.mastered;
  }).length;
  return `
    <div class="screen review-session-screen review-session-screen--done">
      <header class="review-session-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="review-hub" aria-label="返回复习">${icon("x")}</button>
        <div class="review-session-title"><span>本轮复习</span><small>${review.remembered} 个记住了 · ${review.again} 个再练练</small></div>
        <span class="session-count"><strong>${review.queue.length}</strong>/${review.queue.length}</span>
      </header>
      <div class="review-complete-body">
        <div class="review-trophy" aria-hidden="true">${icon("check")}</div>
        <p class="eyebrow">REVIEW COMPLETE</p>
        <h1>这一轮，<br><em>练完了。</em></h1>
        <p>${againCount ? "还有几个表达不太熟，没关系——它们已经留在待复习里，下次再来。" : "全部记住了。新学的表达会在下一次开口时，真正变成你的。"}</p>
        ${review.completedTaskTitle ? `<div class="review-plan-badge">${icon("listChecks")} 已完成路径任务 · ${escapeHTML(review.completedTaskTitle)}</div>` : ""}
        <div class="review-result-stats">
          <div><strong>${review.remembered}</strong><span>已掌握</span></div>
          <div><strong>${review.again}</strong><span>还不熟</span></div>
        </div>
        <div class="review-result-actions">
          ${againCount ? `<button class="primary-button" type="button" data-action="review-retry-again"><span>再练还不熟的 ${againCount} 个</span>${icon("refresh")}</button>` : ""}
          <button class="${againCount ? "secondary-button" : "primary-button"}" type="button" data-action="review-hub"><span>返回错题本</span>${icon("arrowRight")}</button>
        </div>
      </div>
    </div>
  `;
}

function renderReviewSession() {
  const review = state.review;
  if (!review) return renderReviewHub();
  if (review.index >= review.queue.length) return renderReviewComplete(review);
  const item = currentReviewMistake();
  if (!item) return renderReviewHub();
  const total = review.queue.length;
  const current = review.index + 1;
  return `
    <div class="screen review-session-screen">
      <header class="review-session-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="exit-review" aria-label="退出本轮复习">${icon("arrowLeft")}</button>
        <div class="review-session-title"><span>错题复习</span><small>来自 ${escapeHTML(item.scenarioTitle || "口语练习")}</small></div>
        <span class="session-count"><strong>${current}</strong>/${total}</span>
      </header>
      <div class="review-progress-track"><i style="width: ${(current / total) * 100}%"></i></div>
      <div class="review-session-body">
        <div class="review-card review-card--prompt reveal">
          <div class="review-card-meta"><span class="feedback-type">${escapeHTML(CORRECTION_LABELS[item.type] || "表达")}</span><span>先自己想一想</span></div>
          <p class="eyebrow">SAY IT BETTER</p>
          <h1>这句话，怎样改<br>更自然？</h1>
          <blockquote class="review-original">“${escapeHTML(item.original)}”</blockquote>
          <p class="review-prompt-hint">${icon("mic")} 先小声说一遍，再查看更自然的版本。</p>
          ${!review.revealed ? `<button class="secondary-button review-reveal-button" type="button" data-action="review-reveal"><span>显示更自然的表达</span>${icon("chevronDown")}</button>` : ""}
        </div>
        ${
          review.revealed
            ? `<div class="review-answer-card reveal">
                <p class="review-answer-label">${icon("sparkles")} 更自然的表达</p>
                <p class="review-answer-text">${escapeHTML(item.better)}</p>
                <p class="review-answer-reason">${escapeHTML(item.reason)}</p>
              </div>
              <div class="review-grade-block reveal" style="--delay: .05s">
                <p class="review-self-check">刚才你想到了吗？诚实选一个，错题本会记住。</p>
                <div class="review-grade-row">
                  <button class="review-grade review-grade--again" type="button" data-action="review-grade" data-grade="again"><span>还不熟</span><small>下次继续练</small></button>
                  <button class="review-grade review-grade--good" type="button" data-action="review-grade" data-grade="good"><span>掌握了</span><small>移出待复习</small></button>
                </div>
              </div>`
            : ""
        }
      </div>
    </div>
  `;
}

/* ---------------------------- Pro paywall / report ------------------------- */

function openPaywall(from = "profile") {
  state.paywallFrom = from;
  state.screen = "paywall";
  state.sheet = null;
  stopAudio();
  render();
  view.scrollTop = 0;
}

function startProTrial() {
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  state.subscription = {
    tier: "pro",
    plan: "local-demo-trial",
    startedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    demo: true,
  };
  saveSubscription();
  render();
  view.scrollTop = 0;
  toast("已开启 7 天 Pro 体验（仅本机演示，不会扣款）", "info");
}

function cancelProTrial() {
  state.subscription = null;
  saveSubscription();
  render();
  view.scrollTop = 0;
  toast("已恢复到免费版（演示）。", "info");
}

function renderPaywall() {
  const active = isProActive();
  const expires = active && state.subscription.expiresAt
    ? new Date(state.subscription.expiresAt).toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" })
    : "";
  return `
    <div class="screen paywall-screen">
      <header class="summary-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="paywall-back" aria-label="返回">${icon("arrowLeft")}</button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>EchoCoach Pro</span></div>
        <span class="summary-mode">方案预览</span>
      </header>
      <div class="page-content paywall-content">
        <section class="paywall-hero reveal">
          <div class="paywall-crown">${icon("crown")}</div>
          <p class="eyebrow">GO FURTHER, EVERY DAY</p>
          <h1>把每天 5 分钟，<br><em>变成说得出口。</em></h1>
          <p>把“想学好英语”拆成每天做得到的一小步。</p>
        </section>

        <section class="paywall-price-card reveal" style="--delay: .06s">
          <div class="paywall-price-top"><span class="paywall-brand-chip">${icon("crown")} PRO</span><span class="paywall-trial-chip">7 天体验</span></div>
          <div class="paywall-price"><strong>¥39</strong><span>/ 月</span><small>演示定价 · 不会扣款</small></div>
          <div class="paywall-divider"></div>
          <ul class="paywall-feature-list">
            <li>${icon("check")}<span>全部基础场景与 7 天学习路径</span><em>已可用</em></li>
            <li>${icon("check")}<span>自动错题本与错题复习</span><em>已可用</em></li>
            <li>${icon("crown")}<span>Pro 学习周报：练习、错题与下一步建议</span><em>体验解锁</em></li>
            <li>${icon("sparkles")}<span>行业场景包 · 深度反馈报告</span><em>规划中</em></li>
          </ul>
        </section>

        ${
          active
            ? `<section class="paywall-active-card reveal" style="--delay: .1s">
                <div class="paywall-active-icon">${icon("check")}</div>
                <h2>Pro 体验已开启</h2>
                <p>本地体验有效期至 ${escapeHTML(expires)}。你可以打开本周学习报告看看。</p>
                <button class="primary-button" type="button" data-action="open-pro-report"><span>查看本周学习报告</span>${icon("arrowRight")}</button>
                <button class="text-link" type="button" data-action="cancel-pro-trial">恢复到免费版（演示）</button>
              </section>`
            : `<button class="primary-button paywall-cta reveal" style="--delay: .1s" type="button" data-action="start-pro-trial"><span>开启 7 天 Pro 体验（本机演示）</span>${icon("arrowRight")}</button>
               <p class="paywall-cta-note">无需银行卡 · 不自动续费 · 体验状态只保存在本机</p>`
        }

        <section class="paywall-free-card reveal" style="--delay: .14s">
          <div><span class="eyebrow">FREE · ¥0</span><h3>免费版也保留完整练习闭环</h3><p>选场景、4 轮对话、纠错、复盘和错题本都可以体验。</p></div>
          <button class="text-switch" type="button" data-action="paywall-back">先用免费版</button>
        </section>
        <p class="text-disclaimer">${icon("info")} 本页是产品与商业模式演示，不会发起支付、不会收集银行卡。标注「规划中」的权益尚未在本 MVP 实现。</p>
      </div>
    </div>
  `;
}

function reportData() {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekRecords = state.records.filter((record) => new Date(record.createdAt) >= weekStart);
  const stats = statsFor(weekRecords);
  const due = dueMistakes();
  const mastered = state.mistakes.filter((item) => item.mastered).length;
  const typeCounts = {};
  for (const item of state.mistakes) typeCounts[item.type] = (typeCounts[item.type] || 0) + 1;
  const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    weekRecords,
    total: stats.total,
    turns: stats.turns,
    average: stats.total ? stats.average : null,
    due: due.length,
    mastered,
    topType: topType ? CORRECTION_LABELS[topType] || "表达" : "尚无",
    nextTask: planProgress().nextTask,
    goal: state.learner?.plan?.goal_label || "英语口语",
    focus: state.learner?.plan?.focus_label || "开口习惯",
  };
}

function renderProReport() {
  if (!isProActive()) return renderPaywall();
  const report = reportData();
  return `
    <div class="screen pro-report-screen">
      <header class="summary-topbar">
        <button class="icon-btn icon-btn--soft" type="button" data-action="pro-report-back" aria-label="返回">${icon("arrowLeft")}</button>
        <div class="summary-brand">${brandMark("brand-symbol--small")}<span>学习周报</span></div>
        <span class="summary-mode">PRO REPORT</span>
      </header>
      <div class="page-content pro-report-content">
        <section class="subpage-head reveal">
          <p class="eyebrow">YOUR WEEK IN VOICE</p>
          <h1>把进步，<br><em>看得见。</em></h1>
          <p>本周你在为「${escapeHTML(report.goal)}」练习。下面是截至现在的学习快照。</p>
        </section>
        <div class="report-kpis reveal" style="--delay: .05s">
          <div><span>本周练习</span><strong>${report.total}<small> 次</small></strong></div>
          <div><span>开口轮数</span><strong>${report.turns}<small> 轮</small></strong></div>
          <div><span>本周平均</span><strong>${report.average ?? "—"}</strong></div>
          <div><span>已掌握表达</span><strong>${report.mastered}<small> 个</small></strong></div>
        </div>
        <section class="report-card reveal" style="--delay: .08s">
          <div class="block-title"><span class="block-icon block-icon--coral">${icon("target")}</span><h2>Mia 看到的两件事</h2></div>
          <div class="report-insight">
            <span class="report-insight-label">最常见错题类型</span>
            <strong>${escapeHTML(report.topType)}</strong>
            <p>${report.topType === "尚无" ? "完成一次练习后，这里会显示你最常遇到的表达问题。" : `下一次练习前，先花 1 分钟看看「${escapeHTML(report.topType)}」类错题，再开口会更有意识。`}</p>
          </div>
          <div class="report-insight">
            <span class="report-insight-label">建议下周先练</span>
            <strong>${escapeHTML(report.nextTask?.title || "自由复习 + 再练一次结业场景")}</strong>
            <p>你的重点仍是「${escapeHTML(report.focus)}」。${report.due ? `还有 ${report.due} 个错题待复习。` : "错题本目前没有待复习内容。"}</p>
          </div>
        </section>
        <section class="next-steps reveal" style="--delay: .12s">
          <p class="eyebrow">ONE SMALL STEP</p>
          <h2>今天就做这一件事</h2>
          <ol>
            <li><span></span><p>${report.due ? `先复习 ${report.due} 个错题，再完成一次场景练习。` : "完成一次 4 轮场景练习，并把纠错卡里的更好表达读两遍。"}</p></li>
          </ol>
        </section>
        <div class="summary-actions">
          <button class="primary-button" type="button" data-action="go-review"><span>去复习错题</span>${icon("arrowRight")}</button>
          <button class="secondary-button" type="button" data-action="pro-report-back">返回我的</button>
        </div>
        <p class="text-disclaimer">${icon("info")} 周报由本机练习记录与错题本生成，是形成性学习反馈，不是正式考试或能力认证。</p>
      </div>
    </div>
  `;
}

/* ------------------------------- root render ------------------------------- */

function scrollChatToBottom(smooth = false) {
  const scroller = document.getElementById("chat-scroll");
  if (!scroller) return;
  requestAnimationFrame(() => {
    try {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    } catch {
      scroller.scrollTop = scroller.scrollHeight;
    }
  });
}

function render() {
  if (!state.ready) {
    view.className = "view-root";
    view.innerHTML = state.bootError ? renderBootError() : renderBootLoading();
    bottomNav.className = "bottom-nav is-hidden";
    bottomNav.innerHTML = "";
    renderSheet();
    return;
  }

  const sameScreen = state.screen === render.lastScreen;
  const previousScroll = view.scrollTop;
  view.className = `view-root ${state.screen === "session" ? "view-root--session" : ""}`;
  if (state.screen === "welcome") view.innerHTML = renderWelcome();
  else if (state.screen === "auth") view.innerHTML = renderAuth();
  else if (state.screen === "onboarding") view.innerHTML = renderOnboarding();
  else if (state.screen === "home") view.innerHTML = renderHome();
  else if (state.screen === "review") view.innerHTML = renderReviewHub();
  else if (state.screen === "review-session") view.innerHTML = renderReviewSession();
  else if (state.screen === "history") view.innerHTML = renderHistory();
  else if (state.screen === "profile") view.innerHTML = renderProfile();
  else if (state.screen === "session") view.innerHTML = renderSession();
  else if (state.screen === "summary") view.innerHTML = renderSummary();
  else if (state.screen === "paywall") view.innerHTML = renderPaywall();
  else if (state.screen === "pro-report") view.innerHTML = renderProReport();
  else view.innerHTML = renderHome();

  renderBottomNav();
  renderSheet();
  toastRoot.classList.toggle(
    "toast-root--top",
    ["session", "review-session", "onboarding"].includes(state.screen),
  );

  if (state.screen === "session") {
    bindTalkButton();
    scrollChatToBottom(false);
    if (state.session?.animateId) {
      const animatedId = state.session.animateId;
      setTimeout(() => {
        if (state.session?.animateId === animatedId) state.session.animateId = null;
      }, 650);
    }
  } else if (sameScreen && !["onboarding", "review-session", "summary", "paywall", "pro-report"].includes(state.screen)) {
    view.scrollTop = previousScroll;
  } else {
    view.scrollTop = 0;
  }
  render.lastScreen = state.screen;
}

function toast(message, tone = "info") {
  if (!message) return;
  if (toastTimer) clearTimeout(toastTimer);
  toastRoot.innerHTML = `<div class="toast toast--${tone}">${escapeHTML(message)}</div>`;
  toastTimer = setTimeout(() => {
    toastRoot.innerHTML = "";
    toastTimer = null;
  }, 3400);
}

/* ------------------------------- mic gestures ------------------------------ */

function clearHoldTimers() {
  if (hold.timer) clearInterval(hold.timer);
  if (hold.limitTimer) clearTimeout(hold.limitTimer);
  hold.timer = null;
  hold.limitTimer = null;
}

function micFailureMessage(error) {
  const name = error?.name || "";
  if (name === "InsecureContextError" || !window.isSecureContext) {
    return "当前地址不是 HTTPS，iPhone 不会开放麦克风。已切换到文字回答。";
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "麦克风权限没有开启。你可以在 iPhone 的 设置 → Safari 浏览器 → 麦克风 中允许，或先用文字回答。";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "没有找到可用的麦克风，已切换到文字回答。";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "麦克风暂时被其他应用占用，已切换到文字回答。";
  }
  return "麦克风没有启动成功，已切换到文字回答。";
}

function handleMicFailure(error) {
  recorder.cancel();
  const session = state.session;
  if (!session) return;
  session.inputMode = "text";
  session.error = null;
  if (session.phase === "ready") render();
  toast(micFailureMessage(error), "warn");
}

function showRecordingUI(button) {
  button.classList.remove("is-pressed");
  button.classList.add("is-recording");
  button.innerHTML = `
    <span class="recording-dot"></span>
    <span class="recording-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <span class="recording-time" id="record-time">0:00</span>
    <span class="recording-text">松开</span>
  `;
  const hint = document.getElementById("composer-hint");
  if (hint) hint.textContent = "正在听你说… 说完松开按钮";
  hold.timer = setInterval(() => {
    const element = document.getElementById("record-time");
    if (!element) return;
    const seconds = Math.floor((performance.now() - hold.startAt) / 1000);
    element.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }, 200);
}

async function beginHold(event) {
  const session = state.session;
  if (!session || !session.live || session.phase !== "ready" || hold.active) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  const button = event.currentTarget;
  hold.active = true;
  hold.pointerId = event.pointerId;
  hold.sessionId = session.id;
  hold.started = false;
  try {
    button.setPointerCapture?.(event.pointerId);
  } catch {
    /* pointer capture is best-effort */
  }
  stopAudio();
  button.classList.add("is-pressed");
  button.innerHTML = `<span class="talk-pending"><i class="tiny-spinner"></i>开启麦克风…</span>`;
  try {
    await recorder.start();
  } catch (error) {
    if (hold.sessionId === session.id) {
      hold.active = false;
      hold.pointerId = null;
      clearHoldTimers();
      handleMicFailure(error);
    }
    return;
  }
  if (!hold.active || hold.sessionId !== state.session?.id || state.session.phase !== "ready") {
    recorder.cancel();
    return;
  }
  hold.started = true;
  hold.startAt = performance.now();
  showRecordingUI(button);
  hold.limitTimer = setTimeout(() => {
    if (hold.active) endHold();
  }, 30000);
}

async function finishHold() {
  const session = state.session;
  clearHoldTimers();
  hold.started = false;
  hold.pointerId = null;
  if (!session) {
    recorder.cancel();
    return;
  }
  let result;
  try {
    result = await recorder.stop();
  } catch (error) {
    if (state.session?.id === session.id) {
      render();
      toast(error.message || "录音没有成功，请再试一次。", "warn");
    }
    return;
  }
  if (state.session?.id !== session.id) return;
  if (!result || result.duration < 450 || result.blob.size < 800) {
    render();
    toast("说话时间有点短，再按住多说两句。", "info");
    return;
  }
  await submitAudio(result.blob, result.mime, result.duration);
}

function endHold(event) {
  if (!hold.active) return;
  if (
    event &&
    event.pointerId !== undefined &&
    hold.pointerId !== null &&
    event.pointerId !== hold.pointerId
  ) {
    return;
  }
  hold.active = false;
  if (!hold.started) {
    hold.pointerId = null;
    clearHoldTimers();
    if (state.session?.phase === "ready") {
      render();
      toast("按住按钮说话，说完再松开哦。", "info");
    }
    return;
  }
  finishHold();
}

function cancelActiveHold() {
  if (!hold.active) return;
  hold.active = false;
  hold.started = false;
  hold.pointerId = null;
  clearHoldTimers();
  recorder.cancel();
}

function bindTalkButton() {
  const button = document.getElementById("talk-btn");
  if (!button) return;
  button.addEventListener("pointerdown", beginHold);
  button.addEventListener("contextmenu", (event) => event.preventDefault());
  button.addEventListener("dragstart", (event) => event.preventDefault());
}

/* ----------------------------- session actions ---------------------------- */

function historySnapshot(messages) {
  return messages.map((message) =>
    message.role === "user"
      ? { role: "user", content: message.content }
      : { role: "coach", content: message.content_en },
  );
}

function newOpeningMessage(scenario, live) {
  const ttsLive = live && state.health?.features?.tts === "live";
  return {
    id: uid(),
    role: "coach",
    content_en: scenario.opening.reply_en,
    content_zh: scenario.opening.reply_zh,
    correction: null,
    praise: "",
    audio_url: live ? null : scenario.opening_audio_url || null,
    audio_mime: live ? null : "audio/mpeg",
    audio_loading: ttsLive,
    browserVoice: live && !ttsLive && canUseBrowserTts(),
    closing: false,
    opening: true,
  };
}

async function startSession(id) {
  if (state.sessionBusy) return;
  const scenario = scenarioById(id);
  if (!scenario) {
    toast("没有找到这个场景，请刷新页面后再试。", "warn");
    return;
  }
  state.sessionBusy = true;
  const controls = [
    ...document.querySelectorAll('[data-action="start-session"], [data-action="practice-again"]'),
  ];
  controls.forEach((button) => {
    if (button.dataset.id !== id) return;
    button.disabled = true;
    const label = button.querySelector(".button-label");
    const busyLabel =
      isLive() && state.health?.features?.asr === "live" ? "正在准备麦克风…" : "正在进入…";
    if (label) label.textContent = busyLabel;
    else {
      const span = button.querySelector("span");
      if (span) span.textContent = busyLabel;
    }
  });

  let micAllowed = false;
  let micError = null;
  const live = isLive();
  const asrLive = live && state.health?.features?.asr === "live";
  const ttsLive = live && state.health?.features?.tts === "live";
  if (asrLive) {
    try {
      await recorder.prepare();
      micAllowed = true;
    } catch (error) {
      micError = error;
    }
  }

  const opening = newOpeningMessage(scenario, live);
  const session = {
    id: uid(),
    scenario,
    live,
    mode: live ? "live" : "demo",
    messages: [opening],
    answers: 0,
    maxTurns: Math.min(4, Number(scenario.demo_steps?.length) || 4),
    currentGoal: scenario.opening.next_goal || "",
    phase: "ready",
    inputMode: live ? (asrLive && micAllowed ? "voice" : "text") : "demo",
    voiceAvailable: asrLive,
    pending: null,
    error: null,
    animateId: opening.id,
  };
  state.session = session;
  state.summaryView = null;
  state.summaryLoading = false;
  state.summaryError = null;
  state.draftText = "";
  state.sheet = null;
  state.screen = "session";
  state.sessionBusy = false;
  render();

  if (micError) toast(micFailureMessage(micError), "warn");

  if (live && ttsLive) {
    loadOpeningAudio(session);
  } else if (state.settings.autoRead && (opening.audio_url || opening.browserVoice)) {
    setTimeout(() => {
      if (
        state.session?.id === session.id &&
        session.messages.length === 1 &&
        session.answers === 0 &&
        session.phase === "ready" &&
        !hold.active
      ) {
        playMessageAudio(opening.id, { auto: true });
      }
    }, 380);
  }
}

async function loadOpeningAudio(session) {
  const opening = session.messages[0];
  try {
    const response = await api("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: opening.content_en }),
    });
    if (state.session?.id !== session.id) return;
    opening.audio_url = response.audio.src;
    opening.audio_mime = response.audio.mime;
    opening.audio_loading = false;
    if (
      state.screen === "session" &&
      session.phase === "ready" &&
      session.messages.length === 1 &&
      session.answers === 0 &&
      !hold.active
    ) {
      render();
      if (state.settings.autoRead) {
        setTimeout(() => {
          if (
            state.session?.id === session.id &&
            session.messages.length === 1 &&
            session.answers === 0 &&
            session.phase === "ready" &&
            !hold.active
          ) {
            playMessageAudio(opening.id, { auto: true });
          }
        }, 120);
      }
    }
  } catch {
    if (state.session?.id !== session.id) return;
    opening.audio_loading = false;
    opening.browserVoice = canUseBrowserTts();
    if (state.screen === "session" && session.phase === "ready" && !hold.active) render();
    toast(
      opening.browserVoice
        ? "语音合成暂时不可用，已切换为浏览器朗读。"
        : "Mia 的开场语音暂时不可用，可以先看文字回答。",
      "warn",
    );
  }
}

function leaveSession() {
  cancelActiveHold();
  stopAudio();
  state.session = null;
  state.summaryView = null;
  state.draftText = "";
  state.sheet = null;
  state.screen = "home";
  render();
}

function goTab(tab) {
  if (!["home", "review", "history", "profile"].includes(tab)) return;
  cancelActiveHold();
  stopAudio();
  state.screen = tab;
  state.session = null;
  state.review = null;
  state.onboarding = null;
  state.summaryView = null;
  state.summaryLoading = false;
  state.summaryError = null;
  state.sheet = null;
  state.draftText = "";
  render();
}

function toggleInputMode() {
  const session = state.session;
  if (!session || session.phase !== "ready") return;
  const voiceMode = session.live ? (session.voiceAvailable ? "voice" : "text") : "demo";
  session.inputMode = session.inputMode === "text" ? voiceMode : "text";
  state.draftText = "";
  render();
  scrollChatToBottom(false);
}

async function submitText(text) {
  const session = state.session;
  if (!session || session.phase !== "ready" || !text.trim()) return;
  stopAudio();
  const history = historySnapshot(session.messages);
  const userMessage = { id: uid(), role: "user", content: text.trim() };
  session.messages.push(userMessage);
  session.animateId = userMessage.id;
  session.pending = {
    kind: "reply",
    history,
    message: text.trim(),
    userMessageId: userMessage.id,
  };
  state.draftText = "";
  await processReplyPending();
}

async function processReplyPending() {
  const session = state.session;
  const pending = session?.pending;
  if (!session || pending?.kind !== "reply") return;
  session.phase = "thinking";
  session.error = null;
  render();
  scrollChatToBottom(true);
  try {
    const data = await api("/api/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenario_id: session.scenario.id,
        message: pending.message,
        history: pending.history,
      }),
    });
    if (state.session?.id !== session.id) return;
    const coachMessage = {
      id: uid(),
      role: "coach",
      content_en: data.reply_en,
      content_zh: data.reply_zh || "",
      correction: data.correction || null,
      praise: data.praise || "",
      audio_url: data.audio?.src || null,
      audio_mime: data.audio?.mime || null,
      audio_loading: false,
      browserVoice: !data.audio?.src && session.live && canUseBrowserTts(),
      closing: Boolean(data.closing),
      next_goal: data.next_goal || "",
    };
    session.messages.push(coachMessage);
    session.animateId = coachMessage.id;
    session.pending = null;
    session.answers = Math.min(session.answers + 1, session.maxTurns);
    session.phase = data.closing ? "complete" : "ready";
    session.currentGoal = data.closing ? "" : data.next_goal || session.currentGoal || "";
    state.draftText = "";
    render();
    scrollChatToBottom(true);
    if (data.notice) {
      toast(
        coachMessage.browserVoice
          ? "语音合成暂时不可用，已切换为浏览器朗读。"
          : data.notice,
        "warn",
      );
    }
    if ((data.audio?.src || coachMessage.browserVoice) && state.settings.autoRead) {
      const answersAtReply = session.answers;
      setTimeout(() => {
        if (
          state.session?.id === session.id &&
          session.answers === answersAtReply &&
          session.messages[session.messages.length - 1]?.id === coachMessage.id &&
          !hold.active
        ) {
          playMessageAudio(coachMessage.id, { auto: true });
        }
      }, 180);
    }
  } catch (error) {
    if (state.session?.id !== session.id) return;
    session.phase = "error";
    session.error = { message: error.message || "AI 这次没有回应，请再试一次。", stage: "reply" };
    render();
    scrollChatToBottom(true);
  }
}

function audioFilenameFor(mime) {
  if (mime.includes("mp4")) return "answer.m4a";
  if (mime.includes("webm")) return "answer.webm";
  if (mime.includes("ogg")) return "answer.ogg";
  return "answer.m4a";
}

async function submitAudio(blob, mime, _durationMs) {
  const session = state.session;
  if (!session || session.phase !== "ready") return;
  stopAudio();
  session.pending = {
    kind: "audio",
    blob,
    mime,
    filename: audioFilenameFor(mime),
  };
  session.error = null;
  await processAudioPending();
}

async function processAudioPending() {
  const session = state.session;
  const pending = session?.pending;
  if (!session || pending?.kind !== "audio") return;
  session.phase = "transcribing";
  session.error = null;
  render();
  scrollChatToBottom(true);
  try {
    const data = await api("/api/transcribe", {
      method: "POST",
      headers: {
        "Content-Type": pending.mime || "application/octet-stream",
        "X-Audio-Filename": pending.filename,
      },
      body: pending.blob,
      timeoutMs: 120000,
    });
    if (state.session?.id !== session.id) return;
    const transcript = String(data?.text || "").trim();
    if (!transcript) throw new Error("我没有听清这次回答，再录一次，或者改用文字。");
    const history = historySnapshot(session.messages);
    const userMessage = { id: uid(), role: "user", content: transcript };
    session.messages.push(userMessage);
    session.animateId = userMessage.id;
    session.pending = {
      kind: "reply",
      history,
      message: transcript,
      userMessageId: userMessage.id,
    };
    await processReplyPending();
  } catch (error) {
    if (state.session?.id !== session.id) return;
    session.phase = "error";
    session.error = {
      message: error.message || "没有听清这次回答，请再录一次。",
      stage: "transcribe",
    };
    render();
    scrollChatToBottom(true);
  }
}

function cancelPending() {
  const session = state.session;
  if (!session?.pending) return;
  if (session.pending.userMessageId) {
    session.messages = session.messages.filter(
      (message) => message.id !== session.pending.userMessageId,
    );
  }
  session.pending = null;
  session.error = null;
  session.phase = "ready";
  render();
  scrollChatToBottom(false);
}

function retryPending() {
  const session = state.session;
  if (!session?.pending) return;
  if (session.pending.kind === "audio") processAudioPending();
  else processReplyPending();
}

/* ------------------------------- summary flow ------------------------------ */

function snapshotScenario(scenario) {
  return {
    id: scenario.id,
    title: scenario.title,
    english_title: scenario.english_title,
    kicker: scenario.kicker,
    accent: scenario.accent,
    level: scenario.level,
  };
}

async function finishSession() {
  const session = state.session;
  if (!session) return;
  cancelActiveHold();
  stopAudio();
  session.phase = "summarizing";
  state.summaryView = null;
  state.summaryLoading = true;
  state.summaryError = null;
  state.summaryBack = "home";
  state.screen = "summary";
  render();
  await loadSummary();
}

async function loadSummary() {
  const session = state.session;
  if (!session) return;
  try {
    const data = await api("/api/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenario_id: session.scenario.id,
        history: historySnapshot(session.messages),
      }),
    });
    if (state.screen !== "summary" || !state.summaryLoading) return;
    state.summaryLoading = false;
    const createdAt = new Date().toISOString();
    const recordId = uid();
    state.summaryView = {
      summary: data,
      scenario: snapshotScenario(session.scenario),
      mode: data.mode || session.mode,
      provider: data.provider || "",
      answers: session.answers,
      createdAt,
      recordId,
    };
    const record = {
      id: recordId,
      createdAt,
      answers: session.answers,
      mode: data.mode || session.mode,
      provider: data.provider || "",
      scenario: snapshotScenario(session.scenario),
      summary: data,
    };
    state.records = [record, ...state.records.filter((item) => item.id !== recordId)].slice(
      0,
      MAX_RECORDS,
    );
    saveRecords();
    const newMistakes = recordMistakesFromSession(session);
    let completedPlanTask = null;
    const nextTask = planProgress().nextTask;
    if (
      nextTask?.type === "scenario" &&
      nextTask.scenario_id === session.scenario.id
    ) {
      completedPlanTask = completeNextPlanTask("scenario");
    }
    state.summaryView.newMistakes = newMistakes;
    state.summaryView.planTaskCompleted = completedPlanTask?.title || null;
    render();
  } catch (error) {
    if (state.screen !== "summary" || !state.summaryLoading) return;
    state.summaryLoading = false;
    state.summaryError = error.message || "复盘生成失败，请再试一次。";
    render();
  }
}

function retrySummary() {
  if (!state.session) {
    goTab("home");
    return;
  }
  state.summaryError = null;
  state.summaryLoading = true;
  render();
  loadSummary();
}

function openRecord(recordId) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return;
  stopAudio();
  state.summaryView = {
    summary: record.summary,
    scenario: record.scenario,
    mode: record.mode || "demo",
    provider: record.provider || "",
    answers: record.answers,
    createdAt: record.createdAt,
    recordId: record.id,
  };
  state.summaryLoading = false;
  state.summaryError = null;
  state.summaryBack = "history";
  state.screen = "summary";
  render();
}

function summaryBackAction() {
  cancelActiveHold();
  stopAudio();
  state.summaryLoading = false;
  state.summaryError = null;
  state.summaryView = null;
  if (state.summaryBack === "history") {
    state.screen = "history";
    state.session = null;
  } else {
    state.screen = "home";
    state.session = null;
  }
  state.draftText = "";
  state.sheet = null;
  render();
}

/* --------------------------------- actions -------------------------------- */

function useSampleAnswer() {
  const session = state.session;
  if (!session || session.live || session.phase !== "ready" || session.inputMode !== "demo") return;
  const step = session.scenario.demo_steps?.[session.answers];
  if (step?.sample_answer) submitText(step.sample_answer);
}

function submitTypedText() {
  const session = state.session;
  if (!session || session.phase !== "ready" || session.inputMode !== "text") return;
  const text = state.draftText.trim();
  if (!text) return;
  submitText(text);
}

function startPlanTask(taskId) {
  const learner = state.learner;
  const task = learner?.plan?.tasks?.find((item) => item.id === taskId);
  if (!task) {
    toast("没有找到这项学习任务。", "warn");
    return;
  }
  state.sheet = null;
  if (task.type === "review") {
    if (dueMistakes().length) startReview();
    else goTab("review");
    return;
  }
  const scenario = scenarioById(task.scenario_id);
  if (!scenario) {
    toast("这个场景暂时不可用。", "warn");
    return;
  }
  startSession(scenario.id);
}

function revealReviewAnswer() {
  const review = state.review;
  if (!review || review.revealed) return;
  review.revealed = true;
  render();
  requestAnimationFrame(() => {
    document.querySelector(".review-answer-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

function gradeReview(grade) {
  const review = state.review;
  if (!review || !review.revealed) return;
  const item = currentReviewMistake();
  if (!item) return;
  const now = new Date().toISOString();
  item.reviewCount = (Number(item.reviewCount) || 0) + 1;
  item.lastReviewedAt = now;
  if (grade === "good") {
    item.mastered = true;
    review.remembered += 1;
  } else {
    item.mastered = false;
    review.again += 1;
  }
  saveMistakes();
  review.index += 1;
  review.revealed = false;
  if (review.index >= review.queue.length && !review.planMarked) {
    const nextTask = planProgress().nextTask;
    const task = nextTask?.type === "review" ? completeNextPlanTask("review") : null;
    review.planMarked = true;
    review.completedTaskTitle = task?.title || null;
  }
  render();
  view.scrollTop = 0;
}

function reviewHub() {
  state.review = null;
  state.screen = "review";
  render();
  view.scrollTop = 0;
}

function retryAgainReview() {
  const ids =
    state.review?.queue.filter((id) => {
      const item = state.mistakes.find((entry) => entry.id === id);
      return item && !item.mastered;
    }) || [];
  startReview(ids);
}

function completeReviewQuickly() {
  const task = completeNextPlanTask("review");
  if (!task) {
    toast("当前没有待完成的复习打卡。", "info");
    return;
  }
  render();
  toast(`已打卡：${task.title}`, "info");
}

function paywallBack() {
  const target = state.paywallFrom === "profile" ? "profile" : "home";
  state.screen = target;
  render();
  view.scrollTop = 0;
}

function openProReport() {
  if (!isProActive()) {
    openPaywall("profile");
    return;
  }
  state.screen = "pro-report";
  render();
  view.scrollTop = 0;
}

async function handleAction(action, element, event) {
  switch (action) {
    case "retry-boot":
      boot();
      break;
    case "open-auth":
      openAuth(element.dataset.mode || "login");
      break;
    case "auth-back":
      state.authError = null;
      state.authBusy = false;
      state.screen = "welcome";
      render();
      view.scrollTop = 0;
      break;
    case "forgot-password":
      setSheet({ type: "forgot-password" });
      break;
    case "ask-logout":
      setSheet({ type: "confirm-logout" });
      break;
    case "confirm-logout":
      setSheet(null);
      logoutUser();
      break;
    case "go-home":
    case "go-review":
    case "go-history":
    case "go-profile":
      goTab(action.replace("go-", ""));
      break;
    case "select-scenario": {
      const scenario = scenarioById(element.dataset.id);
      if (scenario) setSheet({ type: "scenario", scenarioId: scenario.id });
      break;
    }
    case "close-sheet":
      setSheet(null);
      break;
    case "start-session":
    case "practice-again":
      startSession(element.dataset.id);
      break;
    case "open-hint":
      setSheet({ type: "hint" });
      break;
    case "open-about":
      setSheet({ type: "about" });
      break;
    case "start-onboarding":
      beginOnboarding(Boolean(state.learner));
      break;
    case "onboarding-choose":
      chooseOnboardingOption(element.dataset.field, element.dataset.value);
      break;
    case "onboarding-back":
      if (state.onboarding) {
        state.onboarding.step = Math.max(0, state.onboarding.step - 1);
        state.onboarding.error = null;
        render();
        view.scrollTop = 0;
      }
      break;
    case "skip-onboarding":
      skipOnboarding();
      break;
    case "finish-onboarding":
      finishOnboarding();
      break;
    case "onboarding-retry-plan":
      generateLearningPlan();
      break;
    case "open-plan":
      setSheet({ type: "plan" });
      break;
    case "start-plan-task":
      startPlanTask(element.dataset.taskId);
      break;
    case "start-review":
      startReview();
      break;
    case "review-reveal":
      revealReviewAnswer();
      break;
    case "review-grade":
      gradeReview(element.dataset.grade);
      break;
    case "exit-review":
    case "review-hub":
      reviewHub();
      break;
    case "review-retry-again":
      retryAgainReview();
      break;
    case "complete-review-quick":
      completeReviewQuickly();
      break;
    case "open-paywall":
      openPaywall("profile");
      break;
    case "start-pro-trial":
      startProTrial();
      break;
    case "cancel-pro-trial":
      cancelProTrial();
      break;
    case "paywall-back":
      paywallBack();
      break;
    case "open-pro-report":
      openProReport();
      break;
    case "pro-report-back":
      goTab("profile");
      break;
    case "ask-clear-records":
      if (state.records.length) setSheet({ type: "confirm-clear" });
      break;
    case "confirm-clear-records":
      state.records = [];
      saveRecords();
      setSheet(null);
      render();
      toast("练习记录已清空。", "info");
      break;
    case "toggle-input":
      toggleInputMode();
      break;
    case "use-sample":
      useSampleAnswer();
      break;
    case "send-text":
      submitTypedText();
      break;
    case "play-audio":
      event?.preventDefault();
      playMessageAudio(element.dataset.msgId);
      break;
    case "leave-session":
      leaveSession();
      break;
    case "retry-pending":
      retryPending();
      break;
    case "cancel-pending":
      cancelPending();
      break;
    case "finish-session":
      finishSession();
      break;
    case "retry-summary":
      retrySummary();
      break;
    case "summary-back":
      summaryBackAction();
      break;
    case "summary-home":
      goTab("home");
      break;
    case "open-record":
      openRecord(element.dataset.id);
      break;
    default:
      break;
  }
}

document.addEventListener("click", (event) => {
  const element = event.target.closest?.("[data-action]");
  if (!element || element.disabled) return;
  handleAction(element.dataset.action, element, event);
});

document.addEventListener("submit", (event) => {
  if (event.target instanceof HTMLFormElement && event.target.id === "auth-form") {
    event.preventDefault();
    submitAuth();
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement && target.id === "answer-input") {
    state.draftText = target.value;
    const sendButton = document.getElementById("send-answer");
    if (sendButton) sendButton.disabled = !target.value.trim();
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 132)}px`;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.sheet) {
    setSheet(null);
    return;
  }
  const target = event.target;
  if (
    target instanceof HTMLTextAreaElement &&
    target.id === "answer-input" &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();
    submitTypedText();
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const setting = target.dataset.setting;
  if (!setting) return;
  state.settings[setting] = target.checked;
  saveSettings();
  if (setting === "autoRead" && !target.checked) stopAudio();
  if (setting === "showTranslation") render();
});

window.addEventListener("pointerup", endHold);
window.addEventListener("pointercancel", endHold);
window.addEventListener("pagehide", cancelActiveHold);
window.addEventListener("offline", () => toast("网络断开了，恢复后可以继续练习。", "warn"));
window.addEventListener("online", () => {
  if (state.ready) toast("网络已恢复。", "info");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && hold.active) {
    cancelActiveHold();
    if (state.session?.phase === "ready") render();
    toast("录音已取消。", "info");
  }
});

/* ----------------------------------- boot --------------------------------- */

async function boot() {
  state.ready = false;
  state.bootError = null;
  render();
  try {
    const [health, scenarioResult] = await Promise.all([
      api("/api/health", { timeoutMs: 20000 }),
      api("/api/scenarios", { timeoutMs: 20000 }),
    ]);
    state.health = health;
    state.scenarios = Array.isArray(scenarioResult?.scenarios) ? scenarioResult.scenarios : [];
    if (!state.scenarios.length) throw new Error("暂时没有可用的练习场景。");
    if (!state.currentUser) {
      state.onboarding = null;
      state.screen = "welcome";
    } else if (!state.learner && !onboardingIsSkipped()) {
      state.onboarding = newOnboardingState();
      state.screen = "onboarding";
    } else {
      state.screen = "home";
    }
    state.ready = true;
    render();
  } catch (error) {
    state.ready = false;
    state.bootError = error.message || "连接服务失败，请稍后再试。";
    render();
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const local =
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "[::1]";
  if (location.protocol !== "https:" && !local) return;
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* PWA installability still works for the MVP even if SW registration fails. */
  });
}

registerServiceWorker();
boot();
