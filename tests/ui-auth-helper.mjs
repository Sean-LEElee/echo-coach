// Shared UI-test helper: first-open welcome → register → expected next screen.

export async function registerFromWelcome(
  page,
  { name, email, password = "Echo12345!" },
  expectedSelector = ".onboarding-screen",
) {
  await page.waitForSelector(".welcome-screen");
  await page.locator('[data-action="open-auth"][data-mode="register"]').click();
  await page.waitForSelector(".auth-screen");
  await page.locator("#auth-name").fill(name);
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(password);
  await page.locator("#auth-confirm").fill(password);
  await page.locator("#auth-agree").check();
  await page.locator("#auth-submit").click();
  await page.waitForSelector(expectedSelector, { timeout: 10000 });
}
