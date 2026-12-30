import { expect, test, type Page } from "@playwright/test";

const TOKEN = "public-token-abcdefghijklmnopqrstuv";

const report = {
  title: "Silver Lining pregnancy report",
  reportType: "pregnancy_report",
  customNote: "Heartbeat confirmed this morning. She is eating well and staying on her usual turnout.",
  stableName: "Supreme Q Racing",
  mare: { name: "Silver Lining", breed: "Thoroughbred", color: "Bay" },
  breeding: { stallionName: "Into Mischief", breedingMethod: "cooled_ai", breedingDates: ["2026-03-12"], ovulationAt: null },
  checks: [
    {
      id: "c1",
      checkedAt: "2026-03-28T16:00:00.000Z",
      checkType: "pregnancy_check",
      leftFollicleMm: null,
      rightFollicleMm: null,
      uterineEdemaGrade: null,
      ovulationDetected: null,
      pregnancyStatus: "pregnant",
      gestationalDays: 16,
      vesicleSizeMm: 18,
      heartbeatDetected: true,
      treatmentGiven: "",
    },
  ],
  pregnancy: {
    status: "in_foal",
    stallionName: "Into Mischief",
    conceptionDate: "2026-03-13",
    expectedFoalingDate: "2027-02-16",
    foalWatchStartDate: "2027-01-27",
  },
  foaling: null,
  media: [],
  expiresAt: null,
};

async function mockShare(page: Page, signedIn = false, body: Record<string, unknown> = report) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return signedIn
        ? route.fulfill({ json: { user: { id: "u1", displayName: "Pat Owner" } } })
        : route.fulfill({ status: 401, json: { error: "signed out" } });
    }
    if (path === `/api/reproduction/share/${TOKEN}`) return route.fulfill({ json: { report: body } });
    return route.fulfill({ json: {} });
  });
}

test("a signed-out reproduction share shows the barn, labeled fields, and a join card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockShare(page);
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Silver Lining pregnancy report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".rs-barn")).toHaveText("Supreme Q Racing");
  await expect(page.locator(".rs-kind")).toHaveCount(0);
  await expect(page.getByText("Mare", { exact: true })).toHaveCount(0);
  await expect(page.locator(".rs-mare-line")).toHaveText("Thoroughbred · Bay");
  await expect(page.getByText("Heartbeat confirmed this morning. She is eating well and staying on her usual turnout.")).toBeVisible();
  await expect(page.getByText("Stallion")).toBeVisible();
  await expect(page.getByText("Into Mischief").first()).toBeVisible();
  await expect(page.getByText("Expected foaling")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Keep your horses in one place" })).toBeVisible();
  await expect(page.getByText("Supreme Q Racing uses Stayblz. Join free to follow your horses and get race alerts.")).toBeVisible();
  await expect(page.getByText("Follow Silver Lining")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Join free" })).toHaveAttribute(
    "href",
    "/join?utm_source=repro_share&utm_medium=share&utm_campaign=repro_update",
  );
  await expect(page.getByRole("link", { name: "Delete account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Status & speed" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page).toHaveTitle(/Pregnancy report from Supreme Q Racing/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const join = page.getByRole("link", { name: "Join free" });
  const box = await join.evaluate((el) => el.getBoundingClientRect().height);
  expect(box).toBeGreaterThanOrEqual(44);
});

test("optional sent date, barn logo, and mare photo appear only when the report returns them", async ({ page }) => {
  await mockShare(page, false, {
    ...report,
    sentAt: "2026-12-28T18:00:00.000Z",
    stableLogoUrl: "/icons/apple-touch-icon.png",
    mare: { ...report.mare, photoUrl: "/icons/apple-touch-icon.png" },
  });
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Silver Lining pregnancy report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Sent /)).toBeVisible();
  await expect(page.locator(".rs-logo")).toHaveAttribute("src", "/icons/apple-touch-icon.png");
  await expect(page.locator(".rs-mare-photo")).toHaveAttribute("alt", "Silver Lining");
});

test("a signed-in visitor sees the report and no join invitation", async ({ page }) => {
  await mockShare(page, true);
  await page.goto(`/repro/share/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Silver Lining pregnancy report" })).toBeVisible({ timeout: 20_000 });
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

test("Join free keeps repro share attribution through signup", async ({ page }) => {
  const signupBodies: Record<string, unknown>[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return route.fulfill({ status: 401, json: { error: "signed out" } });
    }
    if (path === `/api/reproduction/share/${TOKEN}`) return route.fulfill({ json: { report } });
    if (path === "/api/auth/signup") {
      signupBodies.push(req.postDataJSON() as Record<string, unknown>);
      return route.fulfill({
        json: {
          requiresVerification: false,
          user: {
            id: "u2",
            username: "mia",
            displayName: "Mia Archer",
            role: "member",
            email: "mia@example.test",
            emailVerified: true,
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`/repro/share/${TOKEN}`);
  await page.getByRole("link", { name: "Join free" }).click();
  await expect(page).toHaveURL(/\/join\?utm_source=repro_share&utm_medium=share&utm_campaign=repro_update/);
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("mia@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect.poll(() => signupBodies.length).toBe(1);
  expect(signupBodies[0]).toMatchObject({
    utm_source: "repro_share",
    utm_medium: "share",
    utm_campaign: "repro_update",
  });
  expect(JSON.stringify(signupBodies[0])).not.toMatch(TOKEN);
});
