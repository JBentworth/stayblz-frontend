import { expect, test, type Page } from "@playwright/test";

// SB-036: after a stale hashed chunk 404, the outdated screen's Reload must do a full
// document load and leave "A newer version of Stayblz is ready", even though the automatic
// once-per-tab recovery reload has already run.

const stable = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Bishop Racing", role: "owner" };

async function signedIn(page: Page) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({
        json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [stable] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Bishop Racing",
          settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
          merchant: null,
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 0,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [] } });
    return route.fulfill({ json: {} });
  });
}

test("Reload on the chunk-mismatch screen clears /workspace/billing after a stale page file 404", async ({ page }) => {
  await signedIn(page);
  let block = true;
  await page.route("**/src/pages/StableBilling.tsx*", (route) => {
    if (block) return route.fulfill({ status: 404, body: "missing chunk" });
    return route.continue();
  });

  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "A newer version of Stayblz is ready" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();

  const before = await page.evaluate(() => performance.timeOrigin);
  block = false;
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Reload" }).click()]);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).not.toBe(before);

  await expect(page.getByRole("heading", { name: "A newer version of Stayblz is ready" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Barn office", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/workspace\/billing/);
});
