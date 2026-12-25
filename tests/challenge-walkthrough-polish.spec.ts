import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page, mock?: { quarter?: string; empty?: boolean }) {
  await page.addInitScript(
    ({ quarter, empty }) => {
      localStorage.setItem("stayblz.theme", "light");
      if (quarter) localStorage.setItem("stayblz.challenge.mockActiveQuarter", quarter);
      if (empty) localStorage.setItem("stayblz.challenge.mockEmptySeason", "1");
    },
    { quarter: mock?.quarter ?? "", empty: Boolean(mock?.empty) },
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

test("Horses tab shows a nominate empty-state card when the season has no horses", async ({ page }) => {
  await signIn(page, { empty: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Horses", exact: true })).toHaveAttribute("aria-selected", "true");
  const empty = page.getByRole("region", { name: "No horses on the board" });
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("No horses are on the board for this filter yet");
  await expect(empty.getByRole("link", { name: "Nominate a Horse" })).toHaveAttribute("href", "/challenge/nominate");
  await expect(empty.getByRole("link", { name: "Enroll a Stallion" })).toHaveAttribute("href", "/challenge/nominate?role=stallion");
  await mkdir(ARTIFACTS, { recursive: true });
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_horses_empty_1280.png`, animations: "disabled" });
  await page.getByRole("tab", { name: "Owners" }).click();
  await expect(page.getByRole("region", { name: "No horses on the board" })).toBeVisible();
  await page.getByRole("tab", { name: "Horses", exact: true }).click();
  await empty.getByRole("link", { name: "Nominate a Horse" }).click();
  await expect(page).toHaveURL(/\/challenge\/nominate/);
  await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
  await expect(page.getByText("Stayblz Racing Challenge").first()).toBeVisible();
});

test("quarter tabs and payout ledger follow a 2027 active season", async ({ page }) => {
  await signIn(page, { quarter: "2027-Q1" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("tab", { name: "Full Year 2027" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Q1 2027" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Q2 2027" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Q3 2027" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Q4 2027" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Q1 2026" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Q4 2026" })).toHaveCount(0);
  await mkdir(ARTIFACTS, { recursive: true });
  await page.getByRole("tab", { name: "Full Year 2027" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_2027_quarters_1280.png`, animations: "disabled" });
  await page.getByRole("tab", { name: "Q1 2027" }).click();
  await expect(page.getByRole("tab", { name: "Q1 2027" })).toHaveAttribute("aria-selected", "true");

  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("Stayblz Racing Challenge")).toBeVisible();
  await expect(page.getByText("2027-Q1")).toBeVisible();
});

test("sidebar, nominate, and payouts use Stayblz Racing Challenge naming", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("link", { name: "Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Stayblz Racing Challenge").first()).toBeVisible();
  await expect(page.getByText("Supreme Q")).toHaveCount(0);

  await page.goto("/challenge/nominate");
  await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
  await expect(page.getByText("Stayblz Racing Challenge")).toBeVisible();
  await expect(page.getByText("Supreme Q")).toHaveCount(0);

  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("Stayblz Racing Challenge")).toBeVisible();
  await expect(page.getByText("Supreme Q")).toHaveCount(0);
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_naming_payouts_1280.png`, animations: "disabled" });
});
