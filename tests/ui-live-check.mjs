// UI test for the live-mode path using tests/fake_live_server.py (port 8001)
// and Chrome/Edge's fake microphone. It checks hold-to-talk, raw audio upload,
// the provider-shaped reply path and audio playback; it makes no real API calls.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { registerFromWelcome } from "./ui-auth-helper.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const baseUrl = process.env.ECHO_BASE_URL || "http://127.0.0.1:8001";
const edgePath =
  process.env.ECHO_EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const screenshotDir = path.join(root, "test-results", "ui-live");
fs.mkdirSync(screenshotDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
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
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto(baseUrl, { waitUntil: "networkidle" });
await registerFromWelcome(page, { name: "Live Tester", email: "live.tester@example.com" });
await page.locator('[data-action="skip-onboarding"]').click();
await page.waitForSelector(".hero-card");
assert.ok((await page.locator(".mode-pill").first().innerText()).includes("AI 在线"));

await page.locator('[data-action="select-scenario"][data-id="cafe"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="start-session"]').click();
await page.waitForSelector(".session-screen");
await page.waitForSelector("#talk-btn", { timeout: 12000 });
assert.ok((await page.locator(".session-title").innerText()).includes("实时 AI 教练"));
assert.equal(await page.locator(".fullscreen").count(), 0);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(screenshotDir, "01-live-ready.png") });

// Check the hint sheet in live mode.
await page.locator('[data-action="open-hint"]').click();
await page.waitForSelector(".sheet-panel");
assert.ok((await page.locator(".sheet-panel").innerText()).includes("第一句，可以这样开头"));
await page.locator(".sheet-panel [data-action='close-sheet']").first().click();
await page.waitForSelector(".sheet-panel", { state: "detached" });

// Hold the real PointerEvent-driven button. Chromium supplies a fake mic.
const talk = page.locator("#talk-btn");
await talk.scrollIntoViewIfNeeded();
const box = await talk.boundingBox();
assert.ok(box && box.width > 100 && box.height > 40, "talk button is missing");
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForSelector("#talk-btn.is-recording", { timeout: 4000 });
assert.ok((await page.locator("#talk-btn").innerText()).includes("松开"));
await page.waitForTimeout(1100);
await page.screenshot({ path: path.join(screenshotDir, "02-live-recording.png") });
await page.mouse.up();

await page.waitForSelector(".message-row--user", { timeout: 12000 });
await page.waitForFunction(
  () => document.querySelectorAll(".message-row--coach:not(.typing-row)").length >= 2,
  null,
  { timeout: 12000 },
);
const userText = await page.locator(".message-row--user").innerText();
assert.ok(userText.includes("medium size latte"), `unexpected ASR output: ${userText}`);
assert.ok((await page.locator(".feedback-card").last().innerText()).includes("a medium latte"));
assert.equal((await page.locator(".session-count").innerText()).trim(), "1/4");
assert.ok((await page.locator(".message-row--coach").last().locator(".audio-pill").count()) === 1);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(screenshotDir, "03-live-turn-1.png") });

// Text fallback remains available in live mode too.
await page.locator('[data-action="toggle-input"]').click();
await page.waitForSelector("#answer-input");
assert.ok((await page.locator(".text-switch").innerText()).includes("换成语音"));
await page.locator("#answer-input").fill("Iced, please.");
await page.locator("#send-answer").click();
await page.waitForFunction(
  () => document.querySelectorAll(".message-row--coach:not(.typing-row)").length >= 3,
  null,
  { timeout: 12000 },
);
assert.equal(await page.locator(".message-row--user").count(), 2);
assert.equal(await page.locator(".feedback-card").count(), 1);
assert.ok((await page.locator(".praise-card").last().innerText()).includes("配置真实 AI"));

await browser.close();
if (errors.length) {
  console.error("Browser runtime errors:", errors);
  process.exit(1);
}
console.log(`Live-mode UI check passed. Screenshots: ${screenshotDir}`);
