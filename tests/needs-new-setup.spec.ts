import { expect, test, type Page } from "@playwright/test";

const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member", email: "owner@example.test" };
const processor = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_" + "Ab12".repeat(6), payoutBankInStayblz: false };

async function openSettings(page: Page, needsNewSetup: boolean) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "live", fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } }, payoutDelayDays: 2 },
        merchant: { status: "active", charges_enabled: true },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 0,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/setup") {
      return json({
        merchant: {
          status: "active",
          charges_enabled: true,
          legal_name: "Bishop Racing LLC",
          business_type: "company",
          email: "office@bishop.test",
          phone: "",
          statement_name: "BISHOP RACING",
          payout: { bankName: "First Bank", last4: "6789" },
          invoice_prefix: "BR",
          next_number: 8,
          terms_days: 15,
          default_memo: "",
          accept_card: true,
          accept_bank: true,
          test: true,
        },
        suggested: { legalName: "Bishop Racing", statementName: "BISHOP RACING", invoicePrefix: "BR" },
        processor,
        needsNewSetup,
      });
    }
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: needsNewSetup ? "Redo payments setup" : "Payments settings" })).toBeVisible();
}

test("Settings asks the owner to redo payments setup when the backend says the old processor setup is stale", async ({ page }) => {
  await openSettings(page, true);
  await expect(page.getByText("Finish payments setup again")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and redo setup" })).toBeVisible();
});

test("Settings stays on Payments settings when the current processor setup is still valid", async ({ page }) => {
  await openSettings(page, false);
  await expect(page.getByText("Finish payments setup again")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save settings" })).toBeVisible();
});
