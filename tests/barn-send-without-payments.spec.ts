import { expect, test, type Page, type Route } from "@playwright/test";

// Barns without payment settings can still send a numbered invoice. Card and bank stay off.
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const invoiceId = "i1111111-1111-4111-8111-111111111111";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };

const overview = {
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: null,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

const draft = (over: Record<string, unknown> = {}) => ({
  id: invoiceId,
  number: null,
  issuer: "stable",
  kind: "stable",
  status: "draft",
  stableId: stable,
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing", email: "", phone: "" },
  billTo: { name: "Eve Evans", email: "eve@example.test" },
  clientId: "c1",
  subtotal: 9500,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 9500,
  paid: 0,
  refunded: 0,
  due: 9500,
  allowCard: false,
  allowBank: false,
  memo: "",
  dueOn: "2099-12-15",
  issuedAt: null,
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-31T12:00:00Z",
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 1, unit: 9500, shareBps: null, taxable: false, amount: 9500, horseId: "", horseName: "", serviceOn: null, chargeId: null }],
  payments: [],
  ...over,
});

async function signedIn(page: Page) {
  let sent = false;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const method = req.method();
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({ json: { merchant: null, suggested: { legalName: "Bishop Racing", statementName: "BISHOP RACING", invoicePrefix: "BR" }, processor: stripe } });
    }
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: "c1", name: "Eve Evans", email: "eve@example.test", phone: "", company: "", notes: "", archived: false }] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/invoices" && method === "POST") return route.fulfill({ status: 201, json: { invoice: draft() } });
    if (path === `/api/workspace/billing/invoices/${invoiceId}/send`) {
      sent = true;
      return route.fulfill({ json: { invoice: draft({ status: "open", number: "INV-0001", issuedAt: "2026-12-31T12:05:00Z", payToken: "c".repeat(64) }) } });
    }
    if (path === `/api/workspace/billing/invoices/${invoiceId}`) {
      return route.fulfill({ json: { invoice: sent ? draft({ status: "open", number: "INV-0001", issuedAt: "2026-12-31T12:05:00Z", payToken: "c".repeat(64) }) : draft() } });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
  return () => sent;
}

test("a barn without payment settings can still send an invoice", async ({ page }) => {
  const wasSent = await signedIn(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByText("Clients can't pay online yet")).toBeVisible();
  await expect(page.getByText(/You can still send this invoice and record cash or checks/)).toBeVisible();
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Eve Evans" }).click();
  await page.getByLabel("Description").fill("Day rate");
  await page.getByLabel("Price ($)").fill("95.00");
  await page.getByRole("button", { name: "Save and send" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Send $95.00 invoice to Eve Evans?");
  await expect(ask).toContainText("Clients can't pay online until payments are set up");
  await ask.getByRole("button", { name: "Send invoice" }).click();
  await expect(page).toHaveURL(new RegExp(`/workspace/billing/invoices/${invoiceId}$`));
  expect(wasSent()).toBe(true);
  await expect(page.getByText("INV-0001")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record check or cash" })).toBeVisible();
  await expect(page.getByText("Save payment settings before sending this invoice.")).toHaveCount(0);
});
