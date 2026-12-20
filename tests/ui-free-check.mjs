// Verify the "free GLM LLM only" frontend path:
// welcome → register → skip onboarding → real-mode text answer → browser TTS.
//
// Run the fake provider server in free mode first (no real API call):
//   ECHO_FAKE_MODE=free ECHO_FAKE_PORT=8002 python tests/fake_live_server.py
//   ECHO_BASE_URL=http://127.0.0.1:8002 node tests/ui-free-check.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const baseUrl = process.env.ECHO_BASE_URL || "http://127.0.0.1:8002";
const edgePath =
  process.env.ECHO_EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const screenshotDir = path.join(root, "test-results", "ui-free");
fs.mkdirSync(screenshotDir, { recursive: true });

const browser = await chromium.launch({ executablePath: edgePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
});
await context.addInitScript(() => {
  window.__spoken = [];
  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.lang = "";
      this.rate = 1;
      this.pitch = 1;
      this.voice = null;
    }
  }
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    configurable: true,
    value: FakeUtterance,
  });
  const synth = {
    speaking: false,
    getVoices() {
      return [{ name: "Test English", lang: "en-US" }];
    },
    cancel() {
      this.speaking = false;
    },
    speak(utterance) {
      this.speaking = true;
      window.__spoken.push({
        text: utterance.text,
        lang: utterance.lang,
        voice: utterance.voice?.name || null,
      });
      setTimeout(() => {
        this.speaking = false;
        utterance.onend?.();
      }, 40);
    },
  };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: synth });
});

const page = await context.newPage();
const errors = [];
const requests = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("request", (request) => requests.push(new URL(request.url()).pathname));

const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(screenshotDir, `${name}.png`) });
};

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.waitForSelector(".welcome-screen");
await page.locator('[data-action="open-auth"][data-mode="register"]').click();
await page.locator("#auth-name").fill("Free Tester");
await page.locator("#auth-email").fill("free.tester@example.com");
await page.locator("#auth-password").fill("Echo12345!");
await page.locator("#auth-confirm").fill("Echo12345!");
await page.locator("#auth-agree").check();
await page.locator("#auth-submit").click();
await page.waitForSelector(".onboarding-screen", { timeout: 8000 });
await page.locator('[data-action="skip-onboarding"]').click();
await page.waitForSelector(".home-screen");
await page.waitForSelector(".mode-pill--live");
assert.ok((await page.locator(".mode-pill--live").innerText()).includes("AI 在线"));

await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
const profile = (await page.locator(".profile-screen").innerText()).replace(/\s+/g, "");
for (const expected of [
  "实时AI已连接",
  "ZhipuGLM",
  "真实对话·文字回答·浏览器朗读",
  "GLM-4.7-Flash",
]) {
  assert.ok(profile.includes(expected), `profile missing: ${expected}`);
}
await shot("01-profile-free-model-status");

await page.locator('.nav-item[data-action="go-home"]').click();
await page.waitForSelector(".home-screen");
await page.locator('[data-action="select-scenario"][data-id="cafe"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="start-session"]').click();
await page.waitForSelector(".session-screen");
await page.waitForTimeout(950);
assert.equal(await page.locator("#talk-btn").count(), 0, "free text-only mode must not show push-to-talk");
assert.equal(await page.locator(".voice-composer").count(), 0);
assert.equal(await page.locator(".text-mode-tag").count(), 1);
assert.ok((await page.locator(".text-composer").innerText()).includes("免费模型 · 文字模式"));
assert.ok((await page.locator(".text-composer").innerText()).includes("真实免费模型"));
assert.equal(await page.locator(".audio-pill").count(), 1, "opening should offer browser TTS");
const openingText = (await page.locator(".coach-en").first().innerText()).trim();
const firstSpoken = await page.evaluate(() => window.__spoken);
assert.ok(firstSpoken.length >= 1, "autoRead should have invoked browser speech synthesis");
assert.equal(firstSpoken[0].text, openingText);
assert.equal(firstSpoken[0].lang, "en-US");
assert.equal(firstSpoken[0].voice, "Test English", "preferred English voice should be used");
await shot("02-free-mode-session");

await page.locator("#answer-input").fill("Hello, I would like a latte, please.");
await page.locator("#send-answer").click();
await page.waitForFunction(
  () => document.querySelectorAll(".message-row--coach:not(.typing-row)").length >= 2,
  null,
  { timeout: 10000 },
);
await page.waitForTimeout(700);
assert.equal(await page.locator(".audio-pill").count(), 2, "live reply should have browser TTS button");
const lastCoach = (await page.locator(".coach-en").last().innerText()).trim();
const spoken = await page.evaluate(() => window.__spoken);
assert.ok(spoken.length >= 2, "reply should auto-read via browser speech synthesis");
assert.equal(spoken[spoken.length - 1].text, lastCoach);
assert.ok((await page.locator(".message-row--coach").last().innerText()).includes("I"));
await shot("03-free-mode-reply-browser-tts");

assert.equal(requests.some((item) => item.includes("/api/transcribe")), false, "must not call ASR without a speech provider");
assert.equal(requests.some((item) => item.includes("/api/speak")), false, "browser TTS must not call backend /api/speak");
assert.ok(requests.includes("/api/reply"), "LLM reply endpoint must be used");
await browser.close();
if (errors.length) {
  console.error(errors);
  process.exit(1);
}
console.log(`Free-model UI check passed. Screenshots: ${screenshotDir}`);
