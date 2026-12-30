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

test("challenge program toggle persists across leaderboard, nominate, and payouts", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Thoroughbreds" }).click();
  await expect(page).toHaveURL(/breed=TB/);
  await expect(page.getByText("8 / 50", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Flightline Kid/ })).toBeVisible();

  await page.getByRole("navigation", { name: "Challenge pages" }).getByRole("link", { name: "Nominate" }).click();
  await expect(page).toHaveURL(/\/challenge\/nominate\?breed=TB/);
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("link", { name: "Payout ledger" }).click();
  await expect(page).toHaveURL(/\/challenge\/payouts\?breed=TB/);
  await expect(page.getByText("Flightline Kid")).toBeVisible();
  await expect(page.getByText("Flashin The Moon")).toHaveCount(0);
  await expect(page.getByText(/This ledger is for the Thoroughbred program only/)).toBeVisible();
});

test("nominate locks the program to the selected stallion breed", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByRole("heading", { name: "Stallion slot application" })).toBeVisible();
  await page.getByRole("tab", { name: "Thoroughbreds" }).click();
  await page.getByLabel("Stallion name").fill("Into Mischief");
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toBeDisabled();
  await expect(page.getByLabel("Nomination summary")).toContainText("Program Thoroughbred (TB)");
});
