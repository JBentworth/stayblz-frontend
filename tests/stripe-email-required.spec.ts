import { expect, test, type Page } from "@playwright/test";

const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member", email: "owner@example.test" };

async function openSettings(page: Page, payoutBankInStayblz: boolean) {
  const processor = payoutBankInStayblz
    ? { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true }
    : { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_" + "Ab12".repeat(6), payoutBankInStayblz: false };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: payoutBankInStayblz ? "test" : "live", fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } }, payoutDelayDays: 2 },
        merchant: null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 0,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/setup") {
      return json({
        merchant: null,
        suggested: { legalName: "Bishop Racing", statementName: "BISHOP RACING", invoicePrefix: "BR" },
        processor,
      });
    }
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: "Set up payments" })).toBeVisible();
}

test("Stripe setup requires an email and does not label it optional", async ({ page }) => {
  await openSettings(page, false);
  const email = page.getByLabel("Email on invoices");
  await expect(email).toHaveAttribute("aria-required", "true");
  await expect(page.locator(".bl-field").filter({ has: email }).locator("em")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /I'm allowed to take payments/ }).check();
  await page.getByRole("button", { name: "Set up payments" }).click();
  await expect(page.getByRole("alert")).toContainText("Stripe needs it");
});

test("the test processor still labels invoice email optional", async ({ page }) => {
  await openSettings(page, true);
  const email = page.getByLabel(/Email on invoices/);
  await expect(email).not.toHaveAttribute("aria-required", "true");
  await expect(page.locator(".bl-field").filter({ has: email }).getByText("Optional")).toBeVisible();
});
