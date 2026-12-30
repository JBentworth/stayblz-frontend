import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const jasonAdmin = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "jason",
  displayName: "Jason Berry",
  role: "admin",
};

test.describe.configure({ timeout: 90_000 });

async function signIn(page: Page, user: typeof member | typeof jasonAdmin = member) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

async function openPayouts(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible({ timeout: 45_000 });
}

test("payout ledger shows ownership pills that stay fully visible", async ({ page }) => {
  await signIn(page);
  await openPayouts(page, 1280, 900);
  await expect(page.getByText("Verified").first()).toBeVisible();
  await expect(page.getByText("Held · verification").first()).toBeVisible();
  await expect(page.getByText("Rejected").first()).toBeVisible();
  await expect(page.getByText(/W-9/).first()).toBeVisible();
  await expect(page.getByText(/Connect/).first()).toBeVisible();

  const pills = page.locator(".sq-pill");
  const count = await pills.count();
  expect(count).toBeGreaterThan(3);
  for (let index = 0; index < count; index += 1) {
    const pill = pills.nth(index);
    const box = await pill.boundingBox();
    const overflow = await pill.evaluate((node) => {
      const style = getComputedStyle(node);
      return { scroll: node.scrollWidth, client: node.clientWidth, whiteSpace: style.whiteSpace, overflow: style.overflow };
    });
    expect(box && box.width > 24).toBeTruthy();
    expect(overflow.whiteSpace).toBe("nowrap");
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
  }
});

test("related parties can submit an ownership verification packet", async ({ page }) => {
  await signIn(page);
  await openPayouts(page, 1280, 900);
  await page.getByRole("button", { name: "Verify ownership / role" }).click();
  const drawer = page.getByRole("dialog", { name: "Verify ownership or role" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Verify ownership / role" })).toBeVisible();
  await drawer.getByLabel("Role").selectOption("owner");
  await drawer.getByLabel("Legal entity name").fill("Moonflash Racing LLC");
  await drawer.getByLabel("Proof document").selectOption("aqha_registration");
  await drawer.getByLabel("Document link or reference").fill("Q-VERIFY-1001");
  await drawer.getByRole("button", { name: "Submit verification" }).click();
  await expect(drawer.getByText(/Verification submitted/)).toBeVisible();
  await expect(drawer.getByLabel("Your verification submissions")).toContainText("Q-VERIFY-1001");
  await expect(drawer.getByLabel("Your verification submissions")).toContainText("Held · verification");
});

test("mock admin review can approve and reject pending verifications", async ({ page }) => {
  await signIn(page, jasonAdmin);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/admin?section=verification");
  const queue = page.getByRole("region", { name: "Admin verification review" });
  await expect(queue).toBeVisible({ timeout: 20_000 });
  await expect(queue.getByText("Pat Trainer")).toBeVisible();
  const trainer = queue.locator(".sq-verify-card", { hasText: "Pat Trainer" });
  await trainer.getByLabel("Audit notes").fill("Trainer license matches the Oklahoma record.");
  await trainer.getByRole("button", { name: "Approve" }).click();
  await expect(queue.getByText("Pat Trainer")).toHaveCount(0);

  await expect(queue.getByText("Riley Jockey")).toBeVisible();
  const jockey = queue.locator(".sq-verify-card", { hasText: "Riley Jockey" });
  await jockey.getByLabel("Audit notes").fill("License image is unreadable.");
  await jockey.getByRole("button", { name: "Reject" }).click();
  await expect(queue.getByText("Riley Jockey")).toHaveCount(0);

  await queue.getByRole("button", { name: "Verified" }).click();
  await expect(queue.getByText("Pat Trainer")).toBeVisible();
  await queue.getByRole("button", { name: "Rejected" }).click();
  await expect(queue.getByText("Riley Jockey")).toBeVisible();
});

test("nomination requires a participant state and official rules before checkout", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Moonflash Jewel/ }).click();
  await page.getByLabel("No papers yet — pending registration").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Participant state")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to e-sign" })).toBeDisabled();
  await page.getByLabel("Participant state").selectOption("WA");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await expect(page.getByText(/not available for participants in Washington/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to e-sign" })).toBeDisabled();
  await page.getByLabel("Participant state").selectOption("OK");
  await expect(page.getByRole("button", { name: "Continue to e-sign" })).toBeEnabled();
  await page.getByRole("button", { name: "Continue to e-sign" }).click();
  await expect(page.getByRole("heading", { name: "E-sign the nomination agreement" })).toBeVisible();
});

test("light-mode payout and nominate screenshots at 1280 and 390", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await signIn(page);
  await openPayouts(page, 1280, 900);
  await page.getByRole("button", { name: "Show Trainer" }).click();
  await page.getByRole("button", { name: "Show Jockey" }).click();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_ownership_1280.png`, animations: "disabled", fullPage: true });

  await page.getByRole("button", { name: "Verify ownership / role" }).click();
  const verify1280 = page.getByRole("dialog", { name: "Verify ownership or role" });
  await expect(verify1280).toBeVisible();
  await expect(verify1280.getByRole("heading", { name: "Verify ownership / role" })).toBeVisible();
  await verify1280.evaluate(async (node) => {
    await Promise.all(node.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)));
  });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_verify_panel_1280.png` });
  await page.getByRole("button", { name: "Close verification" }).click();

  await expect(page.getByRole("button", { name: "Show admin review" })).toHaveCount(0);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_admin_review_1280.png` });

  await openPayouts(page, 390, 844);
  await page.getByRole("button", { name: "Show Trainer" }).click();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_ownership_390.png`, animations: "disabled", fullPage: true });
  await page.getByRole("button", { name: "Verify ownership / role" }).click();
  const verify390 = page.getByRole("dialog", { name: "Verify ownership or role" });
  await expect(verify390).toBeVisible();
  await expect(verify390.getByLabel("Document link or reference")).toBeVisible();
  await verify390.evaluate(async (node) => {
    await Promise.all(node.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)));
  });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_verify_panel_390.png` });
  await page.getByRole("button", { name: "Close verification" }).click();
  await expect(page.getByRole("button", { name: "Show admin review" })).toHaveCount(0);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_admin_review_390.png` });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Moonflash Jewel/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Participant state").selectOption("OK");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await page.getByLabel("Participant state").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_compliance_1280.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Participant state").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_compliance_390.png`, animations: "disabled" });
});
