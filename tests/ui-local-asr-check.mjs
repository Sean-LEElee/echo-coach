// Offline browser check for the free local Whisper microphone path.
// The server uses the REAL local small.en model for ASR, but a local fake
// provider for LLM replies (no paid API call). Chromium's fake microphone plays
// a short WAV derived from static/audio/mock/cafe-1.mp3.
//
// Run:
//   ECHO_FAKE_MODE=local ECHO_FAKE_PORT=8003 python tests/fake_live_server.py
//   ECHO_BASE_URL=http://127.0.0.1:8003 node tests/ui-local-asr-check.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { registerFromWelcome } from "./ui-auth-helper.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const baseUrl = process.env.ECHO_BASE_URL || "http://127.0.0.1:8003";
const edgePath =
  process.env.ECHO_EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const screenshotDir = path.join(root, "test-results", "ui-local");
fs.mkdirSync(screenshotDir, { recursive: true });
const micWav = path.join(screenshotDir, "fake-mic-cafe.wav");
assert.ok(fs.existsSync(micWav), `missing fake microphone WAV: ${micWav}`);

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-audio-capture=${micWav}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
  permissions: ["microphone"],
});
const page = await context.newPage();
const errors = [];
const requests = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("request", (request) => requests.push(new URL(request.url()).pathname));

const health = await (await context.request.get(`${baseUrl}/api/health`)).json();
assert.equal(health.mode, "live");
assert.equal(health.features.asr, "live");
assert.equal(health.features.tts, "browser");
assert.equal(health.features.llm, "live");
assert.ok(health.notice.includes("本地 Whisper"));

await page.goto(baseUrl, { waitUntil: "networkidle" });
await registerFromWelcome(page, { name: "Mic Tester", email: "mic.tester@example.com" });
await page.locator('[data-action="skip-onboarding"]').click();
await page.waitForSelector(".home-screen");

// Avoid browser TTS autoplay competing with the fake microphone.
await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
assert.ok((await page.locator(".profile-screen").innerText()).includes("语音识别"));
await page.locator('[data-setting="autoRead"]').uncheck({ force: true });
await page.locator('.nav-item[data-action="go-home"]').click();
await page.waitForSelector(".home-screen");

await page.locator('[data-action="select-scenario"][data-id="cafe"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="start-session"]').click();
await page.waitForSelector(".session-screen");
await page.waitForSelector("#talk-btn", { timeout: 15000 });
await page.waitForTimeout(400);

const talk = page.locator("#talk-btn");
await talk.scrollIntoViewIfNeeded();
const box = await talk.boundingBox();
assert.ok(box && box.width > 100 && box.height > 40, "talk button is missing");
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down({ button: "left" });
await page.waitForSelector("#talk-btn.is-recording", { timeout: 5000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(screenshotDir, "01-local-whisper-recording.png") });
await page.waitForTimeout(3600);
await page.mouse.up({ button: "left" });

await page.waitForSelector(".message-row--user", { timeout: 45000 });
const userText = await page.locator(".message-row--user").last().innerText();
console.log("REAL_LOCAL_ASR_TRANSCRIPT:", userText);
assert.ok(
  /latte|oat|milk|iced|hot|medium/i.test(userText),
  `local Whisper output did not look like the cafe audio: ${userText}`,
);
await page.waitForFunction(
  () => document.querySelectorAll(".message-row--coach:not(.typing-row)").length >= 2,
  null,
  { timeout: 30000 },
);
assert.equal((await page.locator(".session-count").innerText()).trim(), "1/4");
assert.ok(requests.includes("/api/transcribe"), "real /api/transcribe must be used");
assert.ok(requests.includes("/api/reply"), "transcript must continue to the coach reply");
assert.equal(requests.includes("/api/speak"), false, "no paid /api/speak request in local ASR mode");
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(screenshotDir, "02-local-whisper-reply.png") });

await browser.close();
if (errors.length) {
  console.error("Browser runtime errors:", errors);
  process.exit(1);
}
console.log(`Local-Whisper UI check passed. Screenshots: ${screenshotDir}`);
