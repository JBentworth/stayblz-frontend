import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page, theme: "light" | "dark" = "light", mock?: { poolFail?: boolean; poolHang?: boolean }) {
  await page.addInitScript(
    ({ nextTheme, poolFail, poolHang }) => {
      localStorage.setItem("stayblz.theme", nextTheme);
      if (poolFail) localStorage.setItem("stayblz.challenge.mockPoolFail", "1");
      if (poolHang) localStorage.setItem("stayblz.challenge.mockPoolHang", "1");
    },
    { nextTheme: theme, poolFail: Boolean(mock?.poolFail), poolHang: Boolean(mock?.poolHang) },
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

async function expectPillNav(page: Page, active: "Leaderboard" | "Nominate" | "Payout ledger") {
  const nav = page.getByRole("navigation", { name: "Challenge pages" });
  await expect(nav).toBeVisible();
  for (const name of ["Leaderboard", "Nominate", "Payout ledger"] as const) {
    const link = nav.getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const styles = await link.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        textDecoration: computed.textDecorationLine,
        paddingLeft: Number.parseFloat(computed.paddingLeft),
        paddingRight: Number.parseFloat(computed.paddingRight),
        borderRadius: computed.borderRadius,
      };
    });
    expect(styles.textDecoration).toBe("none");
    expect(styles.paddingLeft).toBeGreaterThanOrEqual(10);
    expect(styles.paddingRight).toBeGreaterThanOrEqual(10);
    expect(styles.borderRadius).not.toBe("0px");
    if (name === active) {
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(link).toHaveClass(/is-on/);
    } else {
      await expect(link).not.toHaveAttribute("aria-current", "page");
    }
  }
  const navBox = await nav.boundingBox();
  const viewport = page.viewportSize();
  expect(navBox).toBeTruthy();
  expect(viewport).toBeTruthy();
  if (navBox && viewport) {
    expect(navBox.x).toBeGreaterThanOrEqual(0);
    expect(navBox.x + navBox.width).toBeLessThanOrEqual(viewport.width + 1);
  }
}

test("Challenge sub-nav is a pill tab bar with 44px targets on phone and desktop", async ({ page }) => {
  await signIn(page, "light");
  for (const size of [
    { width: 400, height: 985 },
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/challenge");
    await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
    await expectPillNav(page, "Leaderboard");

    await page.goto("/challenge/nominate");
    await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
    await expectPillNav(page, "Nominate");

    await page.goto("/challenge/payouts");
    await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
    await expectPillNav(page, "Payout ledger");
  }
});

test("Challenge pool settles promptly and failed loads offer Retry", async ({ page }) => {
  await signIn(page, "light");
  await page.setViewportSize({ width: 400, height: 985 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000", { timeout: 4000 });
  await expect(page.getByText("Loading pool…")).toHaveCount(0);
  await expect(page.locator(".sq-clock-line")).not.toContainText("Quarter close · —");
  await expect(page.locator(".sq-clock-line")).toContainText("Quarter close ·");
});

test("Challenge pool failure leaves the loading state and Retry recovers", async ({ page }) => {
  await signIn(page, "light", { poolFail: true });
  await page.setViewportSize({ width: 400, height: 985 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Loading pool…")).toHaveCount(0, { timeout: 4000 });
  await expect(page.getByText("Pool unavailable")).toBeVisible();
  await expect(page.locator(".sq-pool-card .sq-pool-value")).toHaveText("—");
  await expect(page.locator(".sq-clock-line")).toContainText("Quarter close · unavailable");
  await page.evaluate(() => localStorage.removeItem("stayblz.challenge.mockPoolFail"));
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000", { timeout: 4000 });
  await expect(page.getByText("Pool unavailable")).toHaveCount(0);
});

test("Challenge pool hang times out and Retry recovers", async ({ page }) => {
  test.setTimeout(25_000);
  await signIn(page, "light", { poolHang: true });
  await page.setViewportSize({ width: 400, height: 985 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Loading pool…")).toBeVisible();
  await expect(page.locator(".sq-pool-card").getByText("This is taking too long to load.")).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("Loading pool…")).toHaveCount(0);
  await expect(page.locator(".sq-pool-card .sq-pool-value")).toHaveText("—");
  await page.evaluate(() => localStorage.removeItem("stayblz.challenge.mockPoolHang"));
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000", { timeout: 4000 });
});

for (const theme of ["light", "dark"] as const) {
  test(`Challenge mobile screenshots in ${theme} at 400x985`, async ({ page }) => {
    await mkdir(ARTIFACTS, { recursive: true });
    await signIn(page, theme);
    await page.setViewportSize({ width: 400, height: 985 });
    await page.goto("/challenge");
    await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
    await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");
    await expectPillNav(page, "Leaderboard");
    await page.screenshot({ path: `${ARTIFACTS}/sb-074-challenge-${theme}-400.png`, fullPage: true });

    await page.goto("/challenge/nominate");
    await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible();
    await expectPillNav(page, "Nominate");
    await page.screenshot({ path: `${ARTIFACTS}/sb-074-nominate-${theme}-400.png`, fullPage: true });

    await page.goto("/challenge/payouts");
    await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
    await expectPillNav(page, "Payout ledger");
    await page.screenshot({ path: `${ARTIFACTS}/sb-074-payouts-${theme}-400.png`, fullPage: true });
  });
}
