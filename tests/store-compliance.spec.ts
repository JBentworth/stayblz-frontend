import { test, expect, type Page } from "@playwright/test";

async function signedOut(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh")
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/public/racing-overview")
      return route.fulfill({
        json: {
          sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
          fetchedAt: "2026-11-10T00:00:00Z",
        },
      });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
}

test("delete-account is public and names Stayblz LLC, the request steps, and what is kept", async ({ page }) => {
  await signedOut(page);
  await page.goto("/delete-account");
  await expect(page).toHaveURL(/\/delete-account$/);
  await expect(page.getByRole("heading", { name: "Delete your Stayblz account", level: 1 })).toBeVisible();
  await expect(page.getByText("Stayblz LLC").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "jason@stayblz.com" }).first()).toHaveAttribute("href", "mailto:jason@stayblz.com");
  await expect(page.getByRole("heading", { name: "How to request deletion" })).toBeVisible();
  await expect(page.getByText("from the email address registered on that Stayblz account", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we delete" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we may keep" })).toBeVisible();
  await expect(page.getByText("within 30 days", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy Notice" }).first()).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Terms of Service" }).first()).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "Help & FAQ" }).first()).toHaveAttribute("href", "/faq");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toHaveCount(0);
});

test("/account-deletion redirects to /delete-account", async ({ page }) => {
  await signedOut(page);
  await page.goto("/account-deletion");
  await expect(page).toHaveURL(/\/delete-account$/);
  await expect(page.getByRole("heading", { name: "Delete your Stayblz account", level: 1 })).toBeVisible();
});

test("support is public and shows the Stayblz support email", async ({ page }) => {
  await signedOut(page);
  await page.goto("/support");
  await expect(page).toHaveURL(/\/support$/);
  await expect(page.getByRole("heading", { name: "Support & contact", level: 1 })).toBeVisible();
  await expect(page.getByText("Stayblz LLC").first()).toBeVisible();
  await expect(page.locator(".legal-support-email").getByRole("link", { name: "jason@stayblz.com" })).toHaveAttribute(
    "href",
    "mailto:jason@stayblz.com",
  );
  await expect(page.getByRole("link", { name: "Privacy Notice" }).first()).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Terms of Service" }).first()).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "Help & FAQ" }).first()).toHaveAttribute("href", "/faq");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toHaveCount(0);
});

test("privacy and terms show the support email without signing in", async ({ page }) => {
  await signedOut(page);
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy Notice", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "jason@stayblz.com" }).first()).toHaveAttribute("href", "mailto:jason@stayblz.com");
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
  await expect(page.getByRole("link", { name: "jason@stayblz.com" }).first()).toHaveAttribute("href", "mailto:jason@stayblz.com");
});
