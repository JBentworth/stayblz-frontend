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

test("leaderboard shows the five-step wave ladder, Early Founding remainder, and live activity ticker", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByLabel("Live activity ticker")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("First Moonflash enrolled a transferable stallion program slot").first()).toBeVisible();
  await expect(page.getByText("+$2,000 Bonus Pool").first()).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toBeVisible();
  const wave = page.getByLabel("Slot Wave and Renewal-Savings");
  await expect(wave).toBeVisible();
  await expect(wave.getByText("Founding 50 Wave (42 / 50 Founding Slots Claimed)")).toBeVisible();
  await expect(wave.getByText("0 Early Founding $500 slots left")).toBeVisible();
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("Early Founding");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("$500");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("Founding Tier 2");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("$1,500");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("Founding Tier 3");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("$2,500");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("Growth Wave");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("$4,000");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("Open Wave");
  await expect(wave.getByLabel("Stallion slot wave pricing ladder")).toContainText("$5,000");
  await expect(wave.getByText("Save $2,500/yr vs Open Wave — transferable program slot")).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_wave_tracker_1440.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge");
  await expect(page.getByLabel("Live activity ticker")).toBeVisible({ timeout: 45_000 });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_wave_tracker_390.png`, animations: "disabled" });
});

test("nominate stallion calculator scales mares-bred quotes and keeps enrollment open", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByRole("heading", { name: "Stallion slot application" })).toBeVisible({ timeout: 45_000 });
  const calc = page.getByLabel("Mares-bred book-size fee calculator");
  await expect(calc).toBeVisible();
  await expect(calc.getByLabel("Stallion slot wave pricing ladder")).toContainText("Early Founding");
  await expect(calc.getByText("Live quote $2,500")).toBeVisible();
  await expect(calc.getByText(/Founding Renewal Lock/)).toBeVisible();
  await calc.getByRole("button", { name: /Small Book/ }).click();
  await expect(calc.getByText("Live quote $1,500")).toBeVisible();
  await calc.getByRole("button", { name: /Commercial Book/ }).click();
  await expect(calc.getByText("Live quote $3,500")).toBeVisible();
  await calc.getByLabel("Mares bred per year").fill("40");
  await expect(calc.getByText("Live quote $2,500")).toBeVisible();
  await expect(page.getByText("enrollment stays open after 50")).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_mares_calculator_1440.png`, animations: "disabled" });
});

test("payouts page can swap a stallion, transfer a slot, and save admin fee controls", async ({ page }) => {
  await signIn(page, jasonAdmin);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge/payouts");
  const slots = page.getByLabel("My Stallion Program Slots");
  await expect(slots).toBeVisible({ timeout: 45_000 });
  await expect(slots.getByText("Founding Slot #12")).toBeVisible();
  await expect(slots.getByText(/locked renewal \$1,500/).first()).toBeVisible();
  await expect(slots.getByText(/swaps used 0 \/ 1 this season/).first()).toBeVisible();

  await slots.getByRole("button", { name: "Swap Stallion" }).first().click();
  const swap = page.getByRole("dialog", { name: "Swap stallion" });
  await expect(swap).toBeVisible();
  await expect(swap.getByText(/Already-nominated offspring stay grandfathered for the season/)).toBeVisible();
  await swap.getByLabel("Replacement stallion name").fill("Jess A Cartel");
  await swap.getByLabel("Equibase sire id").fill("QH-SIRE-099");
  await swap.getByRole("button", { name: "Confirm stallion swap" }).click();
  await expect(slots.getByText("Jess A Cartel")).toBeVisible();
  await expect(slots.getByText(/swaps used 1 \/ 1 this season/)).toBeVisible();

  await slots.getByRole("button", { name: "Transfer Slot" }).first().click();
  const transfer = page.getByRole("dialog", { name: "Transfer slot" });
  await expect(transfer).toBeVisible();
  await expect(transfer.getByText(/locked renewal rate transfer cleanly to the recipient Stayblz account/)).toBeVisible();
  await transfer.getByLabel("Recipient Stayblz account").fill("second-barn");
  await transfer.getByRole("button", { name: "Confirm slot transfer" }).click();
  await expect(slots.getByText("Founding Slot #12")).toHaveCount(0);

  await page.goto("/challenge/admin?section=settings");
  const admin = page.getByLabel("Admin Fee and Wave Controls");
  await expect(admin).toBeVisible();
  await admin.getByLabel("Early Founding #1–10 base fee").fill("550");
  await admin.getByLabel("Open Wave #101+ base fee").fill("5200");
  await expect(admin.getByLabel("Bonus Pool %")).toHaveValue("80");
  await expect(admin.getByLabel("Admin Reserve %")).toHaveValue("20");
  await admin.getByLabel("Bonus Pool %").fill("80");
  await admin.getByLabel("Admin Reserve %").fill("20");
  await admin.getByRole("button", { name: "Save fee controls" }).click();
  await expect(admin.getByText("Fee and wave controls saved.")).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_slots_admin_1440.png`, animations: "disabled" });
});
