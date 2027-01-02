import { expect, test, type Page } from "@playwright/test";

const email = (process.env.STAYBLZ_LIVE_EMAIL || "").trim();
const password = process.env.STAYBLZ_LIVE_PASSWORD || "";

test.describe("live Add Horse AI Fill", () => {
  test.skip(!email || !password, "Set STAYBLZ_LIVE_EMAIL and STAYBLZ_LIVE_PASSWORD to run the live AI Fill check.");

  test("Bundle Doe / Hennesey fills Hennessy and 4847210, then Discard stays clickable", async ({ page }) => {
    await signIn(page);
    const dialog = await openAddHorse(page);
    await expect(dialog.locator("#horse-field-name")).toBeVisible({ timeout: 45_000 });

    const header = dialog.getByRole("button", { name: /^AI Fill/ });
    await expect(header).toBeVisible();
    await dialog.getByLabel("Registered name").fill("Bundle Doe");
    await dialog.locator("#horse-field-sire").fill("Hennesey");
    await header.click();

    const consent = page.getByRole("button", { name: "Approve & continue" });
    if (await consent.isVisible().catch(() => false)) {
      const agree = page.getByRole("checkbox", { name: /I understand this feature costs/ });
      if (await agree.isVisible().catch(() => false)) await agree.click();
      await consent.click();
    }

    await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennessy", { timeout: 90_000 });
    await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
    await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
    await expect(page.getByText(/could not finish/i)).toHaveCount(0);

    const uncovered = await page.evaluate(() => {
      const ids = ["horse-field-name", "horse-field-registrationNumber", "horse-field-breed", "horse-field-foaledYear"];
      return ids.every((id) => {
        const node = document.getElementById(id);
        if (!(node instanceof HTMLElement)) return false;
        node.scrollIntoView({ block: "center", inline: "nearest" });
        const box = node.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, 18));
        return Boolean(hit && (hit === node || node.contains(hit)));
      });
    });
    expect(uncovered, "AI Fill panel does not cover identity fields").toBe(true);

    await dialog.getByRole("button", { name: "Close" }).click();
    const discard = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
    await expect(discard).toBeVisible();
    const discardBtn = discard.getByRole("button", { name: "Discard" });
    const onTop = await discardBtn.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(hit && (hit === node || node.contains(hit)));
    });
    expect(onTop, "Discard is topmost and clickable").toBe(true);
    await discardBtn.click();
    await expect(page.getByRole("dialog", { name: "Add a horse" })).toHaveCount(0);
  });
});

async function signIn(page: Page) {
  await page.goto("/login?returnTo=/account/horses");
  const emailField = page.getByLabel("Email", { exact: true });
  await expect(emailField).toBeVisible({ timeout: 45_000 });
  await emailField.fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);

  const loginResponse = page.waitForResponse(
    (response) => response.url().includes("/api/auth/login") && response.request().method() === "POST",
    { timeout: 45_000 },
  );
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const response = await loginResponse;
  expect(response.ok(), `Live login failed with HTTP ${response.status()}`).toBeTruthy();

  await dismissPasskeySetup(page);
  // `/login?returnTo=/account/horses` already matches /account/horses, so wait until login is gone.
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 45_000 });
  await expect
    .poll(async () => (await page.request.get("/api/auth/me")).status(), { timeout: 45_000 })
    .toBe(200);
  await expect(page.getByRole("heading", { name: "My horses" })).toBeVisible({ timeout: 45_000 });
  await dismissPrompts(page);
}

async function openAddHorse(page: Page) {
  await page.goto("/account/horses?edit=new");
  await expect(page.getByRole("heading", { name: "My horses" })).toBeVisible({ timeout: 45_000 });
  await dismissPrompts(page);

  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  try {
    await expect(dialog).toBeVisible({ timeout: 20_000 });
  } catch {
    const add = page.getByRole("button", { name: "Add a horse" }).first();
    await expect(add).toBeVisible({ timeout: 45_000 });
    await add.click();
    await expect(dialog).toBeVisible({ timeout: 45_000 });
  }
  return dialog;
}

async function dismissPasskeySetup(page: Page) {
  const notNow = page.getByRole("button", { name: "Not now" });
  try {
    await notNow.waitFor({ state: "visible", timeout: 3_000 });
    await notNow.click();
  } catch {
    /* Headless Chromium usually skips Face ID setup. */
  }
}

async function dismissPrompts(page: Page) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const dismiss = page.getByRole("button", { name: "Dismiss" });
    const hideUpdates = page.getByRole("button", { name: "Don't show these" });
    let clicked = false;
    if (await dismiss.first().isVisible().catch(() => false)) {
      await dismiss.first().click();
      clicked = true;
    } else if (await hideUpdates.isVisible().catch(() => false)) {
      await hideUpdates.click();
      clicked = true;
    }
    if (!clicked) break;
  }
}
