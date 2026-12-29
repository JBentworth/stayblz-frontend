import { expect, test, type Page } from "@playwright/test";

const admin = { id: "admin", username: "admin", displayName: "Barn Owner", role: "admin" };
const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

async function install(page: Page, role: "admin" | "member", platform: unknown) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: role === "admin" ? admin : member } });
    }
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, complimentary: true, subscribed: true, hasConsent: true } });
    }
    if (path === "/api/ai/usage") {
      return route.fulfill({
        json: {
          usage: { used: 70, included: 100, remaining: 30, overage: 0, cycle: "Dec 2026", byFeature: [{ feature: "invoice_draft", runs: 4 }] },
          outcomes: { storedNoteOrPrompt: false, features: [{ feature: "invoice_draft", followedByInvoice: 2 }] },
          ...(platform ? { platform } : {}),
        },
      });
    }
    if (path === "/api/admin/stables") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/admin/events") return route.fulfill({ json: { events: [] } });
    return route.fulfill({ json: {} });
  });
}

const platform = {
  accounts: 12,
  runs: 70,
  creditsUsed: 70,
  overageCentsAccrued: 0,
  byFeature: [
    { feature: "invoice_draft", runs: 4 },
    { feature: "race_briefing", runs: 20 },
    { feature: "sale_hip_analyze", runs: 9 },
  ],
  outcomes: {
    storedNoteOrPrompt: false,
    features: [
      { feature: "invoice_draft", runs: 4, accounts: 3, repeatAccounts: 1, followedByInvoice: 2 },
      { feature: "race_briefing", runs: 20, accounts: 8, repeatAccounts: 3, scoredBriefings: 0, topPickWinPct: 61 },
      { feature: "sale_hip_analyze", runs: 9, accounts: 4, repeatAccounts: 2 },
    ],
  },
};

test("an admin sees platform Stayblz AI usage and honest follow-on counts", async ({ page }) => {
  await install(page, "admin", platform);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/administration");
  await page.getByRole("link", { name: "Open Stayblz AI usage" }).click();
  await expect(page).toHaveURL(/\/admin\/ai-usage$/);
  await expect(page.getByRole("heading", { name: "Stayblz AI usage" })).toBeVisible();
  await expect(page.getByText("70 runs · 12 accounts")).toBeVisible();
  await expect(page.getByText("2 of 4 runs followed by an invoice within 48 hours")).toBeVisible();
  await expect(page.getByText("4 runs", { exact: true })).toBeVisible();
  await expect(page.getByText("No scored briefings")).toBeVisible();
  await expect(page.getByText("61%")).toHaveCount(0);
  await expect(page.getByText("Hip analysis")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/sb-123-admin-usage-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/sb-123-admin-usage-phone.png", fullPage: true });
});

test("a member cannot open the admin usage page or see platform outcomes", async ({ page }) => {
  await install(page, "member", null);
  await page.goto("/admin/ai-usage");
  await expect(page.getByRole("heading", { name: "Stayblz AI usage" })).toHaveCount(0);
  await expect(page.getByText("followed by an invoice within 48 hours")).toHaveCount(0);
  await page.goto("/billing");
  await expect(page.getByText("followed by an invoice within 48 hours")).toHaveCount(0);
  await expect(page.getByText("Platform usage")).toHaveCount(0);
});

test("missing platform fields stay unavailable", async ({ page }) => {
  await install(page, "admin", { runs: 3, byFeature: [{ feature: "stallion_match", runs: 3 }] });
  await page.goto("/admin/ai-usage");
  await expect(page.getByText("3 runs · Unavailable accounts")).toBeVisible();
  await expect(page.getByText("Unavailable accounts · Unavailable repeat accounts")).toBeVisible();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
});
