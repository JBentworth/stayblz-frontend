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

test("Stayblz Racing Challenge leaderboard shows the pool, divisions, podium, and horse drawer", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Bonus Pool", { exact: true })).toBeVisible();
  await expect(page.getByText("Total Industry Payouts")).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");
  await expect(page.getByRole("link", { name: "Nominate a Horse" })).toHaveAttribute("href", "/challenge/nominate?role=offspring");
  await expect(page.getByRole("link", { name: "Enroll a Stallion" })).toHaveAttribute("href", "/challenge/nominate?role=stallion");
  await expect(page.getByText("Standings update automatically from Stayblz race results throughout the year.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Full Year 2026" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Horses", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "2YO Colts & Geldings" })).toHaveAttribute("aria-selected", "true");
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

  await page.getByRole("tab", { name: "2YO Colts & Geldings" }).click();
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

test("YTD and quarter toggle switches nationwide Horses, Owners, Stallions, and Stallion Farms", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Total Industry Payouts")).toBeVisible();
  await expect(page.getByText("Active Nominated Horses")).toBeVisible();
  await expect(page.getByText("42 / 50 Founding Slots · Uncapped").first()).toBeVisible();
  await expect(page.getByText("Founding 50: 42 / 50 claimed (uncapped total)").first()).toBeVisible();
  await expect(page.getByText("80% Owner · 10% Breeder · 10% Stallion Farm")).toBeVisible();
  await expect(page.getByLabel("Prize pool support for industry participants")).toContainText("Owners");
  await expect(page.getByLabel("Prize pool support for industry participants")).toContainText("Stallion owners / farms");
  await expect(page.getByLabel("Prize pool support for industry participants")).toContainText("Breeders");

  await page.getByRole("tab", { name: "Q4 2026" }).click();
  await expect(page.getByRole("tab", { name: "Q4 2026" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();

  await page.getByRole("tab", { name: "Q1 2026" }).click();
  await expect(page.getByRole("tab", { name: "Q1 2026" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Flashin The Moon|Jess A Zoomin|Hecks Yeah/ }).first()).toBeVisible();

  await page.getByRole("tab", { name: "Full Year 2026" }).click();
  await expect(page.getByRole("tab", { name: "Full Year 2026" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Owners" }).click();
  await expect(page.getByRole("tab", { name: "Owners" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Moonflash Racing").first()).toBeVisible();
  await expect(page.getByText(/horses ·/).first()).toBeVisible();

  await page.getByRole("tab", { name: "Stallions" }).click();
  await expect(page.getByRole("tab", { name: "Stallions" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/nominated horse/).first()).toBeVisible();

  await page.getByRole("tab", { name: "Breeders" }).click();
  await expect(page.getByRole("tab", { name: "Breeders" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/horses ·/).first()).toBeVisible();

  await page.getByRole("tab", { name: "Stallion Farms" }).click();
  await expect(page.getByRole("tab", { name: "Stallion Farms" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Lazy E Ranch").first()).toBeVisible();

  await page.getByRole("tab", { name: "Horses", exact: true }).click();
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/opt/cursor/artifacts/challenge_nationwide_dashboard_1280.png", animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Full Year 2026" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Horses", exact: true })).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/opt/cursor/artifacts/challenge_nationwide_dashboard_390.png", animations: "disabled" });
  await page.getByRole("tab", { name: "Horses", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/challenge_nationwide_standings_390.png", animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("tab", { name: "Horses", exact: true })).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");
  await page.getByRole("tab", { name: "Horses", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/challenge_nationwide_standings_1280.png", animations: "disabled" });
});

test("nomination cart walks kind, details, cart, e-sign, and checkout", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge/nominate");
  await expect(page.getByText("Founding 50: 42 / 50 claimed (uncapped total)").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  const horsePicker = page.getByRole("button", { name: /Moonflash Jewel/ });
  const sirePicker = page.locator("label", { hasText: /^Sire slot/ }).locator("select");
  await expect(page.getByRole("heading", { name: "Pick from My Horses" })).toBeVisible();
  await expect(horsePicker).toBeVisible();
  await expect(sirePicker).toBeVisible();
  await horsePicker.click();
  await expect(sirePicker).toContainText("First Moonflash");
  await page.getByLabel("No papers yet — pending registration").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Weanling $700", { exact: true })).toBeVisible();
  await expect(page.getByText("Nomination cart")).toBeVisible();
  await expect(page.getByText(/Due now/).first()).toBeVisible();
  await page.getByLabel("Participant state").selectOption("OK");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await page.getByRole("button", { name: "Continue to e-sign" }).click();
  await expect(page.getByRole("heading", { name: "E-sign the nomination agreement" })).toBeVisible();
  await page.getByLabel("Signer legal name").fill("Jason Berry");
  await page.getByRole("button", { name: "Type signature" }).click();
  await page.getByLabel("Type legal name").fill("Jason Berry");
  await page.getByLabel(/ESIGN Act and UETA/).check();
  await page.getByRole("button", { name: "Sign document" }).click();
  await expect(page.getByLabel("Signed confirmation receipt")).toBeVisible();
  await page.getByRole("button", { name: "Submit nomination" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByText(/Stub checkout/)).toBeVisible();
});

test("payout ledger shows stakeholder cards and optional trainer toggle", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await expect(page.getByText("Owner", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Breeder", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Stallion Owner", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Projected").first()).toBeVisible();
  await expect(page.getByText("Disbursed").first()).toBeVisible();
  await expect(page.getByText("$85,627.50").first()).toBeVisible();
  await expect(page.getByText("Trainer", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Show Trainer" }).click();
  await expect(page.getByText("Trainer", { exact: true }).first()).toBeVisible();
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
