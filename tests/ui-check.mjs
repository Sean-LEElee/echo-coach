// End-to-end mobile UI check for EchoCoach v0.3's zero-key demo mode.
//
// Requirements: the app server is running and Playwright Core plus Edge exist.
//   ECHO_BASE_URL=http://127.0.0.1:8000 ECHO_EDGE_PATH="...msedge.exe" node tests/ui-check.mjs
//
// Covers: welcome → register/login/logout → onboarding → personalised path →
// workplace lesson → auto mistake book → review → Pro prototype → weekly report.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { registerFromWelcome } from "./ui-auth-helper.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const baseUrl = process.env.ECHO_BASE_URL || "http://127.0.0.1:8000";
const edgePath =
  process.env.ECHO_EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const screenshotDir = path.join(root, "test-results", "ui");
fs.mkdirSync(screenshotDir, { recursive: true });

const browser = await chromium.launch({ executablePath: edgePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
});
const page = await context.newPage();
const runtimeErrors = [];
page.on("pageerror", (error) => runtimeErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") runtimeErrors.push(message.text());
});

let step = 0;
async function shot(name) {
  step += 1;
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(screenshotDir, `${String(step).padStart(2, "0")}-${name}.png`),
  });
}

const compact = (text) => text.replace(/\s+/g, "");

async function noHorizontalOverflow() {
  const metrics = await page.evaluate(() => {
    const view = document.getElementById("view");
    return {
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
      viewClientWidth: view.clientWidth,
      viewScrollWidth: view.scrollWidth,
    };
  });
  assert.equal(metrics.bodyScrollWidth, metrics.innerWidth, "body has horizontal overflow");
  assert.equal(metrics.viewScrollWidth, metrics.viewClientWidth, "view has horizontal overflow");
}

async function waitForCoachCount(count) {
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll(".message-row--coach:not(.typing-row)").length >= expected,
    count,
    { timeout: 10000 },
  );
}

async function waitForToastToLeave() {
  await page.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: 7000 });
}

function stored(key, fallback = null) {
  return page.evaluate(
    ({ baseKey, userId, fallbackValue }) => {
      const scoped = userId ? `${baseKey}.${userId}` : baseKey;
      const raw = localStorage.getItem(scoped) ?? localStorage.getItem(baseKey);
      return raw ? JSON.parse(raw) : fallbackValue;
    },
    { baseKey: key, userId: dataScope, fallbackValue: fallback },
  );
}

let dataScope = "";

// ---------------------------------------------------------------------------
// 0. First open: welcome → register with validation → onboarding
// ---------------------------------------------------------------------------
await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.waitForSelector(".welcome-screen");
await noHorizontalOverflow();
let welcomeText = compact(await page.locator(".welcome-screen").innerText());
for (const expected of [
  "YOURVOICE,EVERYDAY",
  "把英语说成你的",
  "AI口语陪练",
  "7天学习路径",
  "错题复习",
  "登录",
  "注册新账号",
  "只保存在这台设备",
]) {
  assert.ok(welcomeText.includes(expected), `welcome is missing: ${expected}`);
}
await shot("welcome");
await page.locator('[data-action="open-auth"][data-mode="register"]').click();
await page.waitForSelector(".auth-screen");
await noHorizontalOverflow();
assert.equal(await page.locator(".auth-field").count(), 4);
await shot("register");
await page.locator("#auth-name").fill("Lin");
await page.locator("#auth-email").fill("lin@example.com");
await page.locator("#auth-password").fill("Echo12345!");
await page.locator("#auth-confirm").fill("Different1!");
await page.locator("#auth-agree").check();
await page.locator("#auth-submit").click();
await page.waitForFunction(() => document.querySelector("#auth-error")?.textContent.includes("两次"));
assert.ok(compact(await page.locator("#auth-error").innerText()).includes("两次输入的密码不一致"));
await page.locator("#auth-confirm").fill("Echo12345!");
await page.locator("#auth-submit").click();
await page.waitForSelector(".onboarding-screen");
dataScope = await page.evaluate(() => localStorage.getItem("echo.session.v1"));
assert.ok(dataScope?.startsWith("usr_"));
const usersAfterRegister = await page.evaluate(() => JSON.parse(localStorage.getItem("echo.users.v1") || "[]"));
assert.equal(usersAfterRegister.length, 1);
assert.equal(usersAfterRegister[0].email, "lin@example.com");
assert.equal(usersAfterRegister[0].passwordHash.length, 64);
assert.notEqual(usersAfterRegister[0].passwordHash, "Echo12345!");
assert.equal(usersAfterRegister[0].salt.length, 32);
await noHorizontalOverflow();

// ---------------------------------------------------------------------------
// 1. Onboarding: self-report → learning profile → 7-day path
// ---------------------------------------------------------------------------
let onboardingText = compact(await page.locator(".onboarding-screen").innerText());
for (const expected of ["STEP1/4", "面试/求职", "职场沟通", "旅行与日常", "暂时跳过"]) {
  assert.ok(onboardingText.includes(expected), `onboarding is missing: ${expected}`);
}
await shot("onboarding-goal");

for (const value of ["workplace", "steady", "accuracy", "10"]) {
  await page.locator(`.onboarding-option[data-value="${value}"]`).click();
  await page.waitForTimeout(350);
}
await page.waitForSelector(".onboarding-screen--result", { timeout: 8000 });
const resultText = compact(await page.locator(".onboarding-screen--result").innerText());
for (const expected of [
  "你的7天路径",
  "职场沟通",
  "语法准确",
  "每天10分钟",
  "破冰：用英文做一次周会汇报",
  "错题回炉：把刚卡住的表达练会",
]) {
  assert.ok(resultText.includes(expected), `learning profile is missing: ${expected}`);
}
assert.equal(await page.locator(".result-plan-row").count(), 7);
await shot("learning-profile");

await page.locator('[data-action="finish-onboarding"]').click();
await page.waitForSelector(".hero-card--plan");
await waitForToastToLeave();
const learner = await stored("echo.learner.v1");
assert.equal(learner.plan.recommended_scenario_id, "standup");
assert.equal(learner.completedTaskIds.length, 0);
let heroText = compact(await page.locator(".hero-card--plan").innerText());
for (const expected of ["今日任务·DAY1", "英文会议发言", "开始今日练习", "7天路径"]) {
  assert.ok(heroText.includes(expected), `plan hero is missing: ${expected}`);
}
assert.equal(await page.locator(".scenario-card").count(), 4);
assert.ok((await page.locator(".scenario-card").allInnerTexts()).join(" ").includes("英文会议发言"));
assert.equal(await page.locator(".nav-item").count(), 4);
assert.equal(await page.locator('.nav-item[data-action="go-review"] .nav-badge').count(), 0);
await shot("home-today-path");

// ---------------------------------------------------------------------------
// 2. PWA shell + path sheet
// ---------------------------------------------------------------------------
const shell = await page.evaluate(async () => {
  const manifest = await fetch("/manifest.webmanifest").then((response) => response.json());
  const registration = await navigator.serviceWorker.ready;
  return {
    display: manifest.display,
    startUrl: manifest.start_url,
    hasActiveWorker: Boolean(registration.active),
    hasAppleMeta: Boolean(document.querySelector('meta[name="apple-mobile-web-app-capable"]')),
  };
});
assert.equal(shell.display, "standalone");
assert.equal(shell.startUrl, "/");
assert.equal(shell.hasActiveWorker, true);
assert.equal(shell.hasAppleMeta, true);

await page.locator('[data-action="open-plan"]').first().click();
await page.waitForSelector(".sheet-panel");
const planSheetText = compact(await page.locator(".sheet-panel").innerText());
assert.ok(planSheetText.includes("YOUR7-DAYPATH"));
assert.ok(planSheetText.includes("0/7已完成"));
assert.equal(await page.locator(".sheet-plan-task").count(), 7);
assert.ok(planSheetText.includes("开始下一项·英文会议发言"));
await shot("seven-day-path-sheet");
await page.locator(".sheet-topline [data-action='close-sheet']").click();
await page.waitForSelector(".sheet-panel", { state: "detached" });

// ---------------------------------------------------------------------------
// 3. Today's task: workplace lesson, four turns, summary → mistakes + progress
// ---------------------------------------------------------------------------
await page.locator('[data-action="start-plan-task"]').click();
await page.waitForSelector(".session-screen");
await page.waitForTimeout(650);
assert.ok((await page.locator(".session-title").innerText()).includes("英文会议发言"));
assert.ok(compact(await page.locator(".message-row--coach").first().innerText()).includes("weeklysync"));
await shot("workplace-session");

for (let turn = 1; turn <= 4; turn += 1) {
  await page.locator('[data-action="use-sample"]').click();
  await waitForCoachCount(turn + 1);
  assert.equal(await page.locator(".message-row--user").count(), turn);
  if (turn === 1) await shot("workplace-correction");
}
assert.equal(await page.locator(".feedback-card").count(), 3);
assert.equal(await page.locator(".praise-card").count(), 1);
assert.ok((await page.locator(".completion-composer").innerText()).includes("4 轮对话完成"));
assert.equal((await page.locator(".session-count").innerText()).trim(), "4/4");

assert.equal((await stored("echo.mistakes.v1", [])).length, 0, "mistakes appear only after finishing the review request");
await page.locator('[data-action="finish-session"]').click();
await page.waitForSelector(".summary-head", { timeout: 10000 });
assert.ok((await page.locator(".summary-head h1").innerText()).includes("进展讲得清楚"));
assert.equal((await page.locator(".score-ring-inner strong").innerText()).trim(), "81");
assert.equal(await page.locator(".metric-row").count(), 3);
assert.equal(await page.locator(".upgrade-card").count(), 3);
const strip = compact(await page.locator(".summary-loop-strip").innerText());
assert.ok(strip.includes("已自动收进错题本3个表达"));
assert.ok(strip.includes("已完成路径打卡"));

const learnerAfterLesson = await stored("echo.learner.v1");
assert.equal(learnerAfterLesson.completedTaskIds.length, 1);
assert.equal(learnerAfterLesson.completedTaskIds[0], "v1-d1-scenario-standup");
const mistakesAfterLesson = await stored("echo.mistakes.v1", []);
assert.equal(mistakesAfterLesson.length, 3);
assert.ok(mistakesAfterLesson.every((item) => item.scenarioId === "standup" && item.mastered === false));
assert.equal(mistakesAfterLesson[0].original, "This week I am working on");
assert.equal((await stored("echo.records.v1", [])).length, 1);
await shot("summary-with-learning-loop");

await page.locator('[data-action="summary-home"]').first().click();
await page.waitForSelector(".hero-card--plan");
await page.waitForTimeout(500);
heroText = compact(await page.locator(".hero-card--plan").innerText());
assert.ok(heroText.includes("DAY2") && heroText.includes("错题回炉") && heroText.includes("开始今日复习"));
assert.equal(await page.locator('.nav-item[data-action="go-review"] .nav-badge').innerText(), "3");
await shot("home-day-2-review");

// ---------------------------------------------------------------------------
// 4. Mistake review: reveal → self-grade → "again" branch → retry → mastery
// ---------------------------------------------------------------------------
await page.locator('[data-action="start-plan-task"]').click();
await page.waitForSelector(".review-session-screen");
assert.equal((await page.locator(".review-session-topbar .session-count").innerText()).replace(/\s+/g, ""), "1/3");
assert.ok(compact(await page.locator(".review-original").innerText()).includes("ThisweekIamworkingon"));
await shot("review-question");

for (let index = 0; index < 3; index += 1) {
  await page.locator('[data-action="review-reveal"]').click();
  await page.waitForSelector(".review-answer-card");
  if (index === 0) await shot("review-answer");
  await page
    .locator(`[data-action="review-grade"][data-grade="${index === 0 ? "again" : "good"}"]`)
    .click();
  await page.waitForTimeout(250);
}
const firstReviewResult = compact(await page.locator(".review-complete-body").innerText());
const firstReviewHeader = compact(await page.locator(".review-session-title small").innerText());
assert.ok(firstReviewHeader.includes("2个记住了·1个再练练"));
assert.ok(firstReviewResult.includes("2已掌握1还不熟"));
assert.ok(compact(await page.locator(".review-plan-badge").innerText()).includes("已完成路径任务"));
await shot("review-round-complete");

await page.locator('[data-action="review-retry-again"]').click();
await page.waitForSelector(".review-card");
await page.locator('[data-action="review-reveal"]').click();
await page.waitForSelector(".review-answer-card");
await page.locator('[data-action="review-grade"][data-grade="good"]').click();
await page.waitForSelector(".review-session-screen--done");
assert.ok(compact(await page.locator(".review-session-title small").innerText()).includes("1个记住了·0个再练练"));
assert.ok(compact(await page.locator(".review-complete-body").innerText()).includes("1已掌握0还不熟"));
assert.equal(await page.locator('[data-action="review-retry-again"]').count(), 0);
await shot("review-complete-final");

await page.locator('.review-result-actions [data-action="review-hub"]').click();
await page.waitForSelector(".review-screen");
let reviewStats = await page.locator(".journey-stats .stat-cell strong").allInnerTexts();
assert.deepEqual(reviewStats, ["0", "3", "3"]);
assert.ok(compact(await page.locator(".review-done-card").innerText()).includes("今天的错题，都掌握了"));
assert.equal(await page.locator(".mistake-card").count(), 3);
assert.equal(await page.locator(".mistake-card.is-mastered").count(), 3);
const masteredAfterReview = await stored("echo.mistakes.v1", []);
assert.ok(masteredAfterReview.every((item) => item.mastered === true && item.reviewCount >= 1));
const learnerAfterReview = await stored("echo.learner.v1");
assert.deepEqual(learnerAfterReview.completedTaskIds, [
  "v1-d1-scenario-standup",
  "v1-d2-review-review",
]);
await shot("review-hub-mastered");

await page.locator('.nav-item[data-action="go-home"]').click();
await page.waitForSelector(".hero-card--plan");
heroText = compact(await page.locator(".hero-card--plan").innerText());
assert.ok(heroText.includes("DAY3") && heroText.includes("英文会议发言") && heroText.includes("I'vebeenworkingon"));
assert.equal(await page.locator('.nav-item[data-action="go-review"] .nav-badge').count(), 0);
await shot("home-day-3-next-step");

// ---------------------------------------------------------------------------
// 5. Existing scenario flow still works: preview sheet, text answer fallback
// ---------------------------------------------------------------------------
await page.locator('[data-action="select-scenario"][data-id="cafe"]').click();
await page.waitForSelector(".sheet-panel");
assert.ok((await page.locator(".sheet-panel").innerText()).includes("咖啡店点单"));
await page.locator('[data-action="start-session"]').click();
await page.waitForSelector(".session-screen");
await page.locator('[data-action="toggle-input"]').click();
await page.waitForSelector("#answer-input");
await page.locator("#answer-input").fill("Hello, I would like a latte, please.");
await page.locator("#send-answer").click();
await waitForCoachCount(2);
assert.ok((await page.locator(".message-row--user").innerText()).includes("I would like a latte"));
assert.ok((await page.locator(".praise-card").last().innerText()).includes("配置真实 AI"));
await page.locator('[data-action="leave-session"]').click();
await page.waitForSelector(".home-screen");
assert.ok(compact(await page.locator(".hero-card--plan").innerText()).includes("DAY3"));

// ---------------------------------------------------------------------------
// 6. History → saved summary, profile → paywall → local Pro trial → report
// ---------------------------------------------------------------------------
await page.locator('.nav-item[data-action="go-history"]').click();
await page.waitForSelector(".record-card");
assert.equal(await page.locator(".record-card").count(), 1);
assert.ok((await page.locator(".record-list").innerText()).includes("英文会议发言"));
await page.locator('[data-action="open-record"]').click();
await page.waitForSelector(".summary-head");
assert.ok((await page.locator(".summary-head h1").innerText()).includes("进展讲得清楚"));
await page.locator('[data-action="summary-back"]').click();
await page.waitForSelector(".history-screen");
await shot("history");

await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
let profileText = compact(await page.locator(".profile-screen").innerText());
for (const expected of ["MYLEARNINGPATH", "2/7", "下一项·DAY3", "解锁完整学习方案", "进阶学习报告", "ECHOCOACHPRO"]) {
  assert.ok(profileText.includes(expected), `profile is missing: ${expected}`);
}
await shot("profile-path-and-pro");

// Settings still work and persist.
assert.ok(await page.locator('[data-setting="autoRead"]').isChecked());
assert.ok(await page.locator('[data-setting="showTranslation"]').isChecked());
await page.locator('[data-setting="showTranslation"]').uncheck({ force: true });
assert.equal((await stored("echo.settings.v1")).showTranslation, false);
await page.locator('[data-setting="showTranslation"]').check({ force: true });

await page.locator('[data-action="open-paywall"]').click();
await page.waitForSelector(".paywall-screen");
let paywallText = compact(await page.locator(".paywall-screen").innerText());
for (const expected of ["¥39", "演示定价·不会扣款", "开启7天Pro体验（本机演示）", "不会发起支付"]) {
  assert.ok(paywallText.includes(expected), `paywall is missing: ${expected}`);
}
assert.equal(await page.locator(".summary-mode").innerText(), "方案预览");
await shot("paywall");

await page.locator('[data-action="start-pro-trial"]').click();
await page.waitForSelector(".paywall-active-card");
await waitForToastToLeave();
assert.ok(compact(await page.locator(".paywall-active-card").innerText()).includes("Pro体验已开启"));
const subscription = await stored("echo.subscription.v1");
assert.equal(subscription.tier, "pro");
assert.equal(subscription.demo, true);
assert.ok(new Date(subscription.expiresAt).getTime() - new Date(subscription.startedAt).getTime() > 6 * 24 * 3600 * 1000);
await shot("paywall-active");

await page.locator('[data-action="open-pro-report"]').click();
await page.waitForSelector(".pro-report-screen");
const kpis = await page.locator(".report-kpis strong").allInnerTexts();
assert.equal(kpis.map((item) => item.replace(/\s+/g, "")).join("|"), "1次|4轮|81|3个");
const reportText = compact(await page.locator(".pro-report-content").innerText());
assert.ok(reportText.includes("把进步") && reportText.includes("语法") && reportText.includes("建议下周先练"));
await shot("pro-weekly-report");

await page.locator('[data-action="pro-report-back"]').first().click();
await page.waitForSelector(".profile-screen");
assert.equal(await page.locator(".profile-pro-card.is-pro").count(), 1);
assert.ok(compact(await page.locator(".profile-pro-card").innerText()).includes("Pro体验进行中"));

// ---------------------------------------------------------------------------
// 7. Clear practice records: history empty state returns; other learning data stays
// ---------------------------------------------------------------------------
await page.locator('.nav-item[data-action="go-history"]').click();
await page.waitForSelector(".history-screen");
await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
await page.locator('[data-action="ask-clear-records"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="confirm-clear-records"]').click();
await page.waitForSelector(".sheet-panel", { state: "detached" });
assert.equal((await stored("echo.records.v1", [])).length, 0);
assert.equal((await stored("echo.mistakes.v1", [])).length, 3);
await page.locator('.nav-item[data-action="go-history"]').click();
await page.waitForSelector(".empty-state");
assert.ok((await page.locator(".empty-state").innerText()).includes("第一段对话"));
await shot("history-empty");

// ---------------------------------------------------------------------------
// 8. Account card → logout → wrong-password login → login restores scoped data
// ---------------------------------------------------------------------------
await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
let accountText = compact(await page.locator(".account-card").innerText());
assert.ok(accountText.includes("ACCOUNT·本机账号") && accountText.includes("Lin") && accountText.includes("lin@example.com") && accountText.includes("退出登录"));
await shot("profile-account");
await page.locator('[data-action="ask-logout"]').click();
await page.waitForSelector(".sheet-panel");
assert.ok(compact(await page.locator(".sheet-panel").innerText()).includes("退出当前账号"));
await shot("logout-confirm");
await page.locator('[data-action="confirm-logout"]').click();
await page.waitForSelector(".welcome-screen");
assert.equal(await page.evaluate(() => localStorage.getItem("echo.session.v1")), null);
assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem("echo.users.v1") || "[]"))).length, 1);
assert.equal((await stored("echo.mistakes.v1", [])).length, 3, "logout must not delete the account's learning data");
await page.locator('[data-action="open-auth"][data-mode="login"]').click();
await page.waitForSelector(".auth-screen");
assert.equal(await page.locator("#auth-name").count(), 0, "login should not ask for a nickname");
assert.equal(await page.locator("#auth-confirm").count(), 0);
await waitForToastToLeave();
await shot("login");
await page.locator("#auth-email").fill("lin@example.com");
await page.locator("#auth-password").fill("WrongPassword1");
await page.locator("#auth-submit").click();
await page.waitForFunction(() => document.querySelector("#auth-error")?.textContent.includes("邮箱或密码"));
assert.ok(compact(await page.locator("#auth-error").innerText()).includes("邮箱或密码不正确"));
await page.locator("#auth-password").fill("Echo12345!");
await page.locator("#auth-submit").click();
await page.waitForSelector(".hero-card--plan", { timeout: 10000 });
assert.ok(compact(await page.locator(".hero-card--plan").innerText()).includes("DAY3"));
assert.equal((await stored("echo.mistakes.v1", [])).length, 3);
assert.equal((await stored("echo.records.v1", [])).length, 0);
await waitForToastToLeave();
await shot("home-after-login");

// ---------------------------------------------------------------------------
// 8b. A second account on the same browser must not inherit the first's data
// ---------------------------------------------------------------------------
const linScope = dataScope;
await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
await page.locator('[data-action="ask-logout"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="confirm-logout"]').click();
await page.waitForSelector(".welcome-screen");
await registerFromWelcome(page, { name: "Second Tester", email: "second@example.com" });
dataScope = await page.evaluate(() => localStorage.getItem("echo.session.v1"));
assert.notEqual(dataScope, linScope);
assert.equal((await stored("echo.records.v1", [])).length, 0);
assert.equal((await stored("echo.mistakes.v1", [])).length, 0);
assert.equal(await stored("echo.learner.v1", null), null);
await page.locator('[data-action="skip-onboarding"]').click();
await page.waitForSelector(".home-screen");
await page.locator('.nav-item[data-action="go-profile"]').click();
await page.waitForSelector(".profile-screen");
const secondProfile = compact(await page.locator(".profile-screen").innerText());
assert.ok(secondProfile.includes("SecondTester") && secondProfile.includes("second@example.com"));
assert.ok(secondProfile.includes("先定制一条属于你的学习路径"));
assert.ok(secondProfile.includes("0次练习"));
await shot("second-account-isolated");
await page.locator('[data-action="ask-logout"]').click();
await page.waitForSelector(".sheet-panel");
await page.locator('[data-action="confirm-logout"]').click();
await page.waitForSelector(".welcome-screen");
await page.locator('[data-action="open-auth"][data-mode="login"]').click();
await page.waitForSelector(".auth-screen");
await page.locator("#auth-email").fill("lin@example.com");
await page.locator("#auth-password").fill("Echo12345!");
await page.locator("#auth-submit").click();
await page.waitForSelector(".hero-card--plan", { timeout: 10000 });
dataScope = linScope;
assert.equal((await stored("echo.mistakes.v1", [])).length, 3);
assert.equal((await stored("echo.learner.v1")).completedTaskIds.length, 2);

// ---------------------------------------------------------------------------
// 9. Small screen: welcome → register → skip path still available, no overflow
// ---------------------------------------------------------------------------
const fresh = await browser.newContext({
  viewport: { width: 375, height: 667 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
});
const smallPage = await fresh.newPage();
await smallPage.goto(baseUrl, { waitUntil: "networkidle" });
await smallPage.waitForSelector(".welcome-screen");
const smallMetrics = () => smallPage.evaluate(() => ({
  innerWidth: window.innerWidth,
  bodyScrollWidth: document.body.scrollWidth,
  viewScrollWidth: document.getElementById("view").scrollWidth,
  viewClientWidth: document.getElementById("view").clientWidth,
}));
let metrics = await smallMetrics();
assert.equal(metrics.bodyScrollWidth, metrics.innerWidth);
assert.equal(metrics.viewScrollWidth, metrics.viewClientWidth);
await smallPage.screenshot({ path: path.join(screenshotDir, "welcome-375.png") });
await registerFromWelcome(smallPage, { name: "Small Tester", email: "small@example.com" });
metrics = await smallMetrics();
assert.equal(metrics.bodyScrollWidth, metrics.innerWidth);
assert.equal(metrics.viewScrollWidth, metrics.viewClientWidth);
await smallPage.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: 7000 });
await smallPage.screenshot({ path: path.join(screenshotDir, "onboarding-375.png") });
await smallPage.locator('[data-action="skip-onboarding"]').click();
await smallPage.waitForSelector(".hero-card");
assert.equal(await smallPage.locator(".onboarding-screen").count(), 0);
assert.ok((await smallPage.locator(".plan-nudge").innerText()).includes("定制你的 7 天口语路径"));
await fresh.close();

await browser.close();

if (runtimeErrors.length) {
  console.error("Browser runtime errors:", runtimeErrors);
  process.exit(1);
}
console.log(`UI check passed: ${step} screenshots in ${screenshotDir}`);
