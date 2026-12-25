import { TERMS_VERSION } from "../src/content/legal";
import { mockWorkspace } from "./workspace-fixture";
import { test, expect, type Page } from "@playwright/test";

const fresh = {
  id: "member-new",
  username: "member@example.test",
  displayName: "Mia Archer",
  role: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Mia", lastName: "Archer", country: "", racingRole: "" },
};

const ready = {
  ...fresh,
  profile: { ...fresh.profile, country: "US", racingRole: "fan" },
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/public/racing-overview")
      return route.fulfill({
        json: {
          sections: {
            racecards: [],
            results: [],
            workouts: [],
            horses: [],
            jockeys: [],
            trainers: [],
            stakes: [],
            notes: [],
          },
          fetchedAt: "2026-11-01T00:00:00Z",
        },
      });
    if (path.startsWith("/api/racing/published/"))
      return route.fulfill({ json: { records: [], nextOffset: null } });
    if (path === "/api/auth/session") return route.fulfill({ json: { user: null } });
    return route.fulfill({ status: 401, json: { error: "Not signed in." } });
  });
  await mockWorkspace(page);
});

async function fillSignup(page: Page) {
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("immediate signup signs the new account in and opens Finish your profile", async ({ page }) => {
  let saved: unknown;
  await page.route("**/api/auth/signup", async (route) => {
    saved = route.request().postDataJSON();
    await route.fulfill({ json: { requiresVerification: false, user: fresh } });
  });
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Finish your profile, Mia" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
  await expect(page.getByText("Registration could not be confirmed")).toHaveCount(0);
  expect(saved).toMatchObject({
    firstName: "Mia",
    lastName: "Archer",
    email: "member@example.test",
    acceptTerms: true,
    ageConfirmed: true,
    termsVersion: TERMS_VERSION,
  });
  expect(await page.evaluate(() => localStorage.getItem("stayblz.draft.guest.signup"))).toBe(null);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow(page);
  }
});

test("immediate signup honours a saved destination", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ json: { requiresVerification: false, user: fresh } }),
  );
  await page.goto("/signup?returnTo=/account");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
});

test("immediate signup with a complete profile opens the dashboard", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ json: { requiresVerification: false, user: ready } }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
});

test("legacy requiresVerification true still shows Check your inbox", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ status: 202, json: { requiresVerification: true, message: "We sent a verification link." } }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toBeVisible();
  await expect(page.locator(".au-inbox")).toContainText("member@example.test");
  await expect(page).toHaveURL(/\/signup$/);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow(page);
  }
});

test("requiresVerification false without a user stays on the form with an error", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ json: { requiresVerification: false } }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Registration could not be confirmed. Please try again.");
  await expect(page.getByRole("heading", { name: "Create your account", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
});

test("signup page has no horizontal overflow at phone, tablet, and desktop widths", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("heading", { name: "Create your account", exact: true })).toBeVisible();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow(page);
    const submit = page.getByRole("button", { name: "Create account", exact: true });
    const box = await submit.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});
