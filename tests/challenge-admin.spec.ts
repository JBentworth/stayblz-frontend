import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const JASON_ID = "fee2bc5f-3d44-4e28-a92f-635c3e97876a";

const jasonAdmin = {
  id: JASON_ID,
  username: "jason",
  displayName: "Jason Berry",
  role: "admin",
};

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const otherAdmin = {
  id: "other-admin",
  username: "other",
  displayName: "Other Admin",
  role: "admin",
};

test.describe.configure({ timeout: 90_000 });

async function signIn(page: Page, user: typeof jasonAdmin) {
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

test("allowlisted admin can open the challenge console and switch programs", async ({ page }) => {
  await signIn(page, jasonAdmin);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/admin");
  await expect(page.getByRole("heading", { name: /Challenge admin/ })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("Private")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Slots filled / cap")).toBeVisible();
  await page.getByRole("tab", { name: "Thoroughbreds" }).click();
  await expect(page).toHaveURL(/breed=TB/);
  await page.getByRole("button", { name: "Slots & waitlist" }).click();
  await expect(page.getByRole("heading", { name: "Slots & waitlist" })).toBeVisible();
  await expect(page.getByText("Into Mischief")).toBeVisible();
  await page.getByRole("button", { name: "Nominations & payments" }).click();
  await expect(page.getByRole("heading", { name: "Nominations & payments" })).toBeVisible();
  await page.getByRole("button", { name: "Payouts" }).click();
  await expect(page.getByRole("heading", { name: "Preview standings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lock and disburse" })).toBeDisabled();
});

test("members and other admins get 404 on the challenge console", async ({ page }) => {
  await signIn(page, member);
  await page.goto("/challenge/admin");
  await expect(page.getByRole("heading", { name: "Challenge admin" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 45_000 });

  await signIn(page, otherAdmin);
  await page.goto("/challenge/admin");
  await expect(page.getByRole("heading", { name: "Challenge admin" })).toHaveCount(0);
});

test("admin console screenshots at 1280 and 390", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await signIn(page, jasonAdmin);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/admin?breed=QH");
  await expect(page.getByRole("heading", { name: /Challenge admin/ })).toBeVisible({ timeout: 45_000 });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_admin_overview_1280.png`, animations: "disabled", fullPage: true });

  await page.getByRole("button", { name: "Program settings" }).click();
  await expect(page.getByLabel("Admin Fee and Wave Controls")).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_admin_settings_1280.png`, animations: "disabled", fullPage: true });

  await page.getByRole("button", { name: "Payouts" }).click();
  await expect(page.getByLabel("Lock and disburse")).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_admin_payouts_1280.png`, animations: "disabled", fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge/admin?breed=QH&section=overview");
  await expect(page.getByRole("heading", { name: /Challenge admin/ })).toBeVisible({ timeout: 45_000 });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_admin_overview_390.png`, animations: "disabled", fullPage: true });
});
