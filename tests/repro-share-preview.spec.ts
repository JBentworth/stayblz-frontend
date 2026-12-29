import { expect, test, type Page } from "@playwright/test";

const TOKEN = "public-token-abcdefghijklmnopqrstuv";

const report = {
  title: "Silver Mare pregnancy report",
  reportType: "pregnancy_report",
  customNote: "Heartbeat confirmed this morning.",
  stableName: "Test stable",
  mare: { name: "Silver Mare", breed: "Quarter Horse", color: "Bay" },
  breeding: { stallionName: "Dash stallion", breedingMethod: "cooled_ai", breedingDates: ["2026-03-01"], ovulationAt: null },
  checks: [],
  pregnancy: {
    status: "in_foal",
    stallionName: "Dash stallion",
    conceptionDate: "2026-03-02",
    expectedFoalingDate: "2027-02-05",
    foalWatchStartDate: "2027-01-16",
  },
  foaling: null,
  media: [],
  expiresAt: null,
};

async function mockShare(page: Page, signedIn = false) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return signedIn
        ? route.fulfill({ json: { user: { id: "u1", displayName: "Pat Owner" } } })
        : route.fulfill({ status: 401, json: { error: "signed out" } });
    }
    if (path === `/api/reproduction/share/${TOKEN}`) return route.fulfill({ json: { report } });
    return route.fulfill({ json: {} });
  });
}

test("a signed-out reproduction share shows the barn, the report, and a quiet join link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockShare(page);
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Silver Mare pregnancy report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Test stable")).toBeVisible();
  await expect(page.getByText("Heartbeat confirmed this morning.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Join free" })).toHaveAttribute(
    "href",
    "/join?utm_source=repro_share&utm_medium=share&utm_campaign=repro_update",
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page).toHaveTitle(/Pregnancy report from Test stable/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const join = page.getByRole("link", { name: "Join free" });
  const box = await join.evaluate((el) => el.getBoundingClientRect().height);
  expect(box).toBeGreaterThanOrEqual(44);
});

test("a signed-in visitor sees the report and no join invitation", async ({ page }) => {
  await mockShare(page, true);
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Silver Mare pregnancy report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Join free" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
});

test("a missing report offers Try again without hiding the Stayblz frame", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
    if (path === `/api/reproduction/share/${TOKEN}`) return route.fulfill({ status: 500, json: { error: "This report couldn't be loaded." } });
    return route.fulfill({ json: {} });
  });
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join free" })).toBeVisible();
});
