import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("Supreme Q leaderboard shows the pool, divisions, podium, and horse drawer", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Nationwide Quarter Horse leaderboard" })).toBeVisible();
  await expect(page.getByText("70% Quarterly Bonus Pool")).toBeVisible();
  await expect(page.getByText("$978,600")).toBeVisible();
  await expect(page.getByRole("tab", { name: "2YO C&G" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /My Barn Foose Cartel/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /My Barn Foose Cartel/ })).toContainText("pts to Top 10");
  await expect(page.getByRole("link", { name: "Nominate" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Payout ledger" })).toBeVisible();

  await page.getByRole("tab", { name: "2YO Fillies" }).click();
  await expect(page.getByRole("tab", { name: "2YO Fillies" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Moonflash Delight/ })).toBeVisible();

  await page.getByRole("tab", { name: "3YO Open" }).click();
  await expect(page.getByRole("button", { name: /Apollitical Moon/ })).toBeVisible();

  await page.getByRole("tab", { name: "Older 3+" }).click();
  await expect(page.getByRole("button", { name: /Corona Cartel King/ })).toBeVisible();

  await page.getByRole("tab", { name: "2YO C&G" }).click();
  await page.getByRole("button", { name: /Flashin The Moon/ }).click();
  const drawer = page.getByRole("dialog", { name: /Flashin The Moon challenge profile/ });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Eligible")).toBeVisible();
  await expect(drawer.getByText(/pts base ×/).first()).toBeVisible();
  await expect(drawer.getByText("10 pts base × 1.25x Allowance + 3.5 field bonus = 16.0 pts")).toBeVisible();
  await drawer.getByRole("button", { name: "Chart PDF" }).first().click();
  await expect(drawer.getByRole("region", { name: "Chart PDF viewer" })).toBeVisible();
  await drawer.getByRole("button", { name: "Replay" }).first().click();
  await expect(drawer.getByRole("region", { name: "Race replay" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close horse profile" }).click();
  await expect(drawer).toHaveCount(0);
});

test("nomination cart walks kind, details, cart, e-sign, and checkout", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge/nominate");
  await expect(page.getByText("42 / 60 Slots Filled")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  const horsePicker = page.locator("label", { hasText: /^Horse/ }).locator("select");
  const sirePicker = page.locator("label", { hasText: /^Sire slot/ }).locator("select");
  await expect(horsePicker).toBeVisible();
  await expect(sirePicker).toBeVisible();
  await expect(horsePicker).toContainText("Moonflash Jewel");
  await expect(sirePicker).toContainText("First Moonflash");
  await page.getByLabel("No papers yet — pending registration").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Weanling $700")).toBeVisible();
  await expect(page.getByText("Nomination cart")).toBeVisible();
  await expect(page.getByText(/Due now/)).toBeVisible();
  await page.getByRole("button", { name: "Submit nomination" }).click();
  await expect(page.getByRole("heading", { name: "E-sign the nomination agreement" })).toBeVisible();
  await page.getByLabel("I signed the Supreme Q nomination agreement").check();
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByText(/Stub checkout/)).toBeVisible();
});

test("payout ledger shows stakeholder cards and optional trainer toggle", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("Owner", { exact: true })).toBeVisible();
  await expect(page.getByText("Breeder", { exact: true })).toBeVisible();
  await expect(page.getByText("Stallion Owner", { exact: true })).toBeVisible();
  await expect(page.getByText("Projected").first()).toBeVisible();
  await expect(page.getByText("Disbursed").first()).toBeVisible();
  await expect(page.getByText("$85,627.50").first()).toBeVisible();
  await expect(page.getByText("Trainer", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Show Trainer" }).click();
  await expect(page.getByText("Trainer", { exact: true })).toBeVisible();
  await expect(page.getByText(/W-9/).first()).toBeVisible();
  await expect(page.getByText(/Connect/).first()).toBeVisible();
});

test("pending sustaining fee horses show the fee pill on the profile", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge?division=2YO_CG");
  await page.getByRole("button", { name: /Tres A Corona/ }).click();
  const drawer = page.getByRole("dialog", { name: /Tres A Corona challenge profile/ });
  await expect(drawer.getByText("Pending Sustaining Fee")).toBeVisible();
  await expect(drawer.getByText(/0 pts counted/).first()).toBeVisible();
});
