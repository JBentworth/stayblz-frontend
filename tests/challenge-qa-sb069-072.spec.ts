import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page, mock?: { empty?: boolean; emptyDivision?: string }) {
  await page.addInitScript(
    ({ empty, emptyDivision }) => {
      localStorage.setItem("stayblz.theme", "light");
      if (empty) localStorage.setItem("stayblz.challenge.mockEmptySeason", "1");
      if (emptyDivision) localStorage.setItem("stayblz.challenge.mockEmptyDivision", emptyDivision);
    },
    { empty: Boolean(mock?.empty), emptyDivision: mock?.emptyDivision ?? "" },
  );
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("payouts label Challenge Connect onboarding as pending instead of Connect not configured", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("Challenge Connect onboarding pending").first()).toBeVisible();
  await expect(page.getByText("Connect not configured")).toHaveCount(0);
  await expect(page.getByText("Held · verification").first()).toBeVisible();
  await expect(page.getByText("Held · W-9 required").first()).toBeVisible();
  await expect(page.getByText(/Challenge payout onboarding stays in Stripe test mode/)).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await page.getByText("Challenge Connect onboarding pending").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_connect_copy_1280.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Challenge Connect onboarding pending").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_payouts_connect_copy_390.png`, animations: "disabled" });
});

test("verify modal horse list is alphabetical and has no Pending placeholders", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  await page.getByRole("button", { name: "Verify ownership / role" }).click();
  const drawer = page.getByRole("dialog", { name: "Verify ownership or role" });
  await expect(drawer).toBeVisible();
  const labels = await drawer.getByLabel("Horse").locator("option").allTextContents();
  const names = labels.map((label) => label.trim()).filter((label) => label && label !== "Choose a horse");
  expect(names.length).toBeGreaterThan(1);
  expect(names.some((name) => /^pending$/i.test(name))).toBeFalsy();
  const sorted = [...names].sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" }));
  expect(names).toEqual(sorted);
  const lowered = names.map((name) => name.toLowerCase());
  expect(new Set(lowered).size).toBe(lowered.length);
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_verify_horse_list_1280.png` });
});

test("empty Challenge standings show No horses on the board yet with Nominate and Enroll", async ({ page }) => {
  await signIn(page, { empty: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("No horses on the board yet")).toBeVisible();
  const empty = page.getByRole("region", { name: "Season Opening — Be First on the Board" });
  await expect(empty).toBeVisible();
  await expect(empty.getByRole("link", { name: "Nominate a Horse" })).toBeVisible();
  await expect(empty.getByRole("link", { name: "Enroll a Stallion" })).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_empty_standings_1280.png`, animations: "disabled" });
});

test("an empty division still shows the empty standings card under filters", async ({ page }) => {
  await signIn(page, { emptyDivision: "2YO_CG" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge?division=2YO_CG");
  await expect(page.getByRole("tab", { name: "2YO Colts & Geldings" })).toHaveAttribute("aria-selected", "true");
  const empty = page.getByRole("region", { name: "No horses on the board yet" });
  await expect(empty).toBeVisible();
  await expect(empty.getByRole("link", { name: "Nominate a Horse" })).toHaveAttribute("href", "/challenge/nominate?role=offspring");
  await expect(empty.getByRole("link", { name: "Enroll a Stallion" })).toHaveAttribute("href", "/challenge/nominate?role=stallion");
  await mkdir(ARTIFACTS, { recursive: true });
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_empty_division_1280.png`, animations: "disabled" });
  await page.getByRole("tab", { name: "2YO Fillies" }).click();
  await expect(page.getByRole("region", { name: "No horses on the board yet" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Moonflash Delight|Pretty Mischief/ }).first()).toBeVisible();
});

test("nominate starts without a preselected weanling fee until a horse is chosen", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate");
  await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
  const summary = page.getByLabel("Nomination summary");
  await expect(summary.getByText("Select a horse and age category to see fee breakdown")).toBeVisible();
  await expect(summary.getByText("Weanling $700")).toHaveCount(0);
  await expect(summary.getByText(/Due now \$1,200/)).toHaveCount(0);
  await mkdir(ARTIFACTS, { recursive: true });
  await summary.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_unselected_fee_1280.png`, animations: "disabled" });

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: /Moonflash Jewel/ })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByLabel("Age category")).toHaveValue("");
  await expect(summary.getByText("Select a horse and age category to see fee breakdown")).toBeVisible();
  await page.getByRole("button", { name: /Moonflash Jewel/ }).click();
  await expect(page.getByLabel("Age category")).toHaveValue("weanling");
  await expect(summary.getByText("Weanling $700")).toBeVisible();
  await expect(summary.getByText(/Due now/).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge/nominate");
  await expect(page.getByLabel("Nomination summary").getByText("Select a horse and age category to see fee breakdown")).toBeVisible();
  await expect(page.getByText("Weanling $700")).toHaveCount(0);
  await page.getByLabel("Nomination summary").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_unselected_fee_390.png`, animations: "disabled" });
});
