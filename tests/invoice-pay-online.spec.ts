import { expect, test, type Page } from "@playwright/test";

// Signed-in /billing/invoices/:id uses the same canPayOnline flag as the public pay link.

const ID = "i1111111-1111-4111-8111-111111111111";
const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID,
  number: "BR-0007",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "555-0100" },
  billTo: { name: "Joe Jones", company: "", email: "joe@example.test", line1: "", city: "", region: "", postal: "" },
  subtotal: 20000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 20000,
  paid: 0,
  refunded: 0,
  due: 20000,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2099-12-15",
  issuedAt: "2026-11-30T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-11-30T12:00:00Z",
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 1, unit: 20000, shareBps: null, taxable: false, amount: 20000, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
  payments: [],
  ...over,
});

async function openInvoice(page: Page, canPayOnline: boolean) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === `/api/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: invoice(), canPayOnline } });
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto(`/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice")).toBeVisible();
}

test("signed-in invoice hides Pay now when the barn cannot take online payment", async ({ page }) => {
  await openInvoice(page, false);
  await expect(page.getByRole("button", { name: "Pay now" })).toHaveCount(0);
  await expect(page.getByText("can't take card or bank payments through Stayblz right now")).toBeVisible();
});

test("signed-in invoice still offers Pay now when online payment is available", async ({ page }) => {
  await openInvoice(page, true);
  await expect(page.getByRole("button", { name: "Pay now" })).toBeVisible();
});
