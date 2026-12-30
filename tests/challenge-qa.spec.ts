import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("challenge pages keep the v2 80/20 split, QH and TB, and Founding 50 without a hard cap", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toBeVisible();
  await expect(page.getByText("70% Bonus Pool")).toHaveCount(0);
  await expect(page.getByText("70/30")).toHaveCount(0);
  await expect(page.getByText(/Quarter Horse and Thoroughbred programs run separately/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toBeVisible();
  await expect(page.getByText("42 / 50", { exact: true })).toBeVisible();
  await expect(page.getByText(/first 50 slots lock the renewal rate/).first()).toBeVisible();
  await expect(page.getByText(/enrollment stays open/).first()).toBeVisible();
  await expect(page.getByText("Stallion Cap")).toHaveCount(0);

  await page.goto("/challenge/nominate");
  await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toBeVisible();
  await expect(page.getByText(/program follows the stallion's breed/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toBeVisible();
  await expect(page.getByText("70% Bonus Pool")).toHaveCount(0);
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByText(/first 50 slots lock the renewal rate/)).toBeVisible();
  await expect(page.getByText("enrollment stays open after 50")).toBeVisible();

  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toBeVisible();
  await expect(page.getByText(/This ledger is for the Quarter Horse program only/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toBeVisible();
  await expect(page.getByText(/Founding 50 slots lock the renewal rate/)).toBeVisible();
  await expect(page.getByText(/stallion enrollment stays open past that wave/)).toBeVisible();
  await expect(page.getByText("70% Bonus Pool")).toHaveCount(0);
});
