import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

async function install(page: Page, used = 12) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: member } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, barnAssistant: true } });
    if (path === "/api/workspaces") {
      return route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } });
    }
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          complimentary: true,
          subscribed: true,
          hasConsent: true,
          usage: { used, included: 100, remaining: 100 - used, overage: 0, cycle: "Dec 2026", byFeature: [] },
        },
      });
    }
    if (path === "/api/ai/usage") {
      return route.fulfill({ json: { used, included: 100, remaining: 100 - used, overage: 0, byFeature: { barn_copilot: 7, invoice_draft: 5 } } });
    }
    if (path === "/api/billing/overview") return route.fulfill({ json: { plans: [], subscriptions: [], invoices: [], methods: [], catalog: [] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: { bills: [], merchant: null } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [] } });
    }
    return route.fulfill({ json: {} });
  });
}

test("the sidebar and dashboard no longer open a Stayblz AI hub", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stayblz AI", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Stayblz AI" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /runs used this cycle/ })).toHaveCount(0);
});

test("old tool links redirect to the work, and Stallion Match stays on its deep link", async ({ page }) => {
  await install(page);
  await page.goto("/ai?tool=note-to-invoice");
  await expect(page).toHaveURL(/\/workspace\/billing\/invoices\/new/);
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toBeVisible();
  await page.goto("/ai?tool=barn-copilot");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("dialog", { name: "Stayblz AI" })).toBeVisible();
  await page.goto("/ai?tool=stallion-match");
  await expect(page.getByRole("heading", { name: "Stallion Match" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stayblz AI", level: 1 })).toHaveCount(0);
});

test("zero usage does not fetch the usage breakdown", async ({ page }) => {
  const usageCalls: string[] = [];
  await install(page, 0);
  await page.route("**/api/ai/usage", (route) => {
    usageCalls.push(route.request().url());
    return route.fulfill({ json: { used: 0, included: 100, remaining: 100, overage: 0, byFeature: [] } });
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).toBeVisible();
  expect(usageCalls).toEqual([]);
});

test("usage breakdown from a feature map is kept when the member is near the limit", async ({ page }) => {
  await install(page, 92);
  await page.goto("/billing");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /92 \/ 100 runs used this cycle/ })).toBeVisible();
  await expect(page.getByText("Barn Copilot")).toBeVisible();
  await expect(page.getByText("Note-to-Invoice")).toBeVisible();
  await expect(page.getByText("No per-feature usage has been reported.")).toHaveCount(0);
});
