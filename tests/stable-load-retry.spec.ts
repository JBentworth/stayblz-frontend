import { expect, test, type Page, type Route } from "@playwright/test";

const stable = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Bishop Racing", role: "owner" };

async function signedIn(page: Page, workspaces: (route: Route) => Promise<void> | void) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return workspaces(route);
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
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

test("a failed stable load keeps the last barn and never offers to create a duplicate", async ({ page }) => {
  let fail = false;
  await signedIn(page, (route) => {
    if (fail) return route.fulfill({ status: 503, json: { error: "Stayblz's server isn't answering right now. It may be restarting. Please try again in a minute." } });
    return route.fulfill({ json: { stables: [stable] } });
  });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn billing", level: 1 })).toBeVisible();
  await expect(page.getByText("Bishop Racing").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Barn billing" }).first()).toBeVisible();

  fail = true;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your stable could not be loaded" })).toBeVisible();
  await expect(page.getByText("No stable yet")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create or join a stable" })).toHaveCount(0);
  await expect(page.getByText("Bishop Racing").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Barn billing" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
});

test("a first stable load failure shows retry instead of Create or join a stable", async ({ page }) => {
  await signedIn(page, (route) => route.fulfill({ status: 503, json: { error: "Stayblz's server isn't answering right now. It may be restarting. Please try again in a minute." } }));
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Your stable could not be loaded" })).toBeVisible();
  await expect(page.getByText("No stable yet")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create or join a stable" })).toHaveCount(0);
  await expect(page.getByText("Could not load your stable")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
});
