import { expect, test, type Page } from "@playwright/test";

// Barn Office invoice detail: get-paid actions, check/cash first, text confirmation, and phone layout.
// Every API is mocked.

test.describe.configure({ timeout: 60_000 });

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID,
  number: "SQR-0004",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: STABLE,
  stableName: "Supreme Q Racing",
  clientId: CLIENT,
  from: { name: "Supreme Q Racing", email: "jason@supremeqracing.com", phone: "" },
  billTo: { name: "Saul Mendoza", email: "saul@example.test", phone: "801-555-0144" },
  subtotal: 68000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 68000,
  paid: 0,
  refunded: 0,
  due: 68000,
  allowCard: true,
  allowBank: true,
  memo: "Imported from QuickBooks. Not sent.",
  dueOn: "2026-05-04",
  issuedAt: "2026-12-26T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-26T12:00:00Z",
  payToken: "c".repeat(64),
  payments: [],
  lines: [
    { id: "l1", category: "board", description: "Political Hottie", quantity: 17, unit: 2000, shareBps: null, taxable: false, amount: 34000, horseId: null, horseName: "", serviceOn: null, chargeId: null },
    { id: "l2", category: "board", description: "K Cross", quantity: 17, unit: 2000, shareBps: null, taxable: false, amount: 34000, horseId: null, horseName: "", serviceOn: null, chargeId: null },
  ],
  events: [],
  test: false,
  livemode: true,
  ...over,
});

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Bank", last4: "6789" }, invoice_prefix: "SQR", next_number: 6, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 68000, overdue: 1, overdueTotal: 68000, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

async function open(page: Page, { inv = invoice(), sms = true, merchant = overview.merchant, overviewHold }: { inv?: Record<string, unknown>; sms?: boolean; merchant?: typeof overview.merchant | null; overviewHold?: Promise<void> } = {}) {
  const texts: unknown[] = [];
  const payments: unknown[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { sms } });
    if (path === `/api/workspace/billing/invoices/${ID}/sms`) {
      texts.push(req.postDataJSON?.() ?? {});
      return route.fulfill({ json: { id: "s1", segments: 1, billedCents: 5, from: "+15550100" } });
    }
    if (path === `/api/workspace/billing/clients/${CLIENT}/sms`) return route.fulfill({ json: { phone: "801-555-0144", optedOut: false, from: "+15550100", priceCentsPerSegment: 5, month: null, messages: [] } });
    if (path === `/api/workspace/billing/invoices/${ID}/payments` && req.method() === "POST") {
      payments.push(req.postDataJSON?.() ?? {});
      return route.fulfill({ json: { payment: { id: "p1", amount: 68000, status: "succeeded" }, invoice: invoice({ status: "paid", paid: 68000, due: 0 }), paid: true } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: inv } });
    if (path === "/api/workspace/billing/overview") {
      if (overviewHold) await overviewHold;
      return route.fulfill({ json: { ...overview, merchant } });
    }
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/feature-consents") {
      return route.fulfill({
        json: {
          hasPaymentMethod: true,
          features: [{ featureKey: "sms", title: "Stayblz Texting", description: "", priceSummary: "$0.05 per text segment", priceCents: 5, billingUnit: "segment", termsVersion: "1", approved: true, acceptedAt: "2026-12-26T12:00:00Z", acceptedByUserId: "m" }],
        },
      });
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice")).toBeVisible({ timeout: 30_000 });
  return { texts, payments };
}

test("open invoice puts get-paid actions above the lines and keeps cancel out of that row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const invoiceBox = page.locator(".bl-invoice");
  const record = invoiceBox.getByRole("button", { name: "Record check or cash" });
  const charge = invoiceBox.getByRole("button", { name: "Charge a card" });
  const copy = invoiceBox.getByRole("button", { name: "Copy pay link" });
  await expect(record).toBeVisible();
  await expect(charge).toBeVisible();
  await expect(copy).toBeVisible();
  await expect(invoiceBox.getByRole("button", { name: "Send reminder by text" })).toBeVisible();
  const recordBox = await record.boundingBox();
  const linesBox = await invoiceBox.locator(".bl-lines").boundingBox();
  expect(recordBox && linesBox && recordBox.y < linesBox.y).toBeTruthy();
  await expect(invoiceBox.locator("summary", { hasText: "More" })).toBeVisible();
  await invoiceBox.locator("summary", { hasText: "More" }).click();
  await expect(invoiceBox.getByRole("menuitem", { name: "Cancel invoice" })).toBeVisible();
  await expect(invoiceBox.getByRole("menuitem", { name: "Replace pay link" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Refunds" })).toHaveCount(0);
  await expect(page.getByText("Cheque")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Saul Mendoza" })).toHaveAttribute("href", `/workspace/billing/clients/${CLIENT}`);
  await expect(invoiceBox.locator(".bl-lines th", { hasText: "Horse" })).toHaveCount(0);
  await expect(invoiceBox.getByText("Live", { exact: true })).toHaveCount(0);
});

test("recording a check opens on cash or check, uses US spelling, and asks before money is recorded", async ({ page }) => {
  const { payments } = await open(page);
  await page.getByRole("button", { name: "Record check or cash" }).click();
  const dialog = page.getByRole("dialog", { name: "Record check or cash" });
  await expect(dialog.getByRole("radio", { name: "Cash or check" })).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByRole("radio").first()).toHaveText("Cash or check");
  await expect(dialog.getByText("Cash or cheque")).toHaveCount(0);
  await expect(dialog.getByLabel("Received as")).toHaveValue("check");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Record $680.00 from Saul Mendoza?");
  expect(payments).toEqual([]);
  await ask.getByRole("button", { name: "Record payment" }).click();
  await expect.poll(() => payments.length).toBe(1);
  expect(payments[0]).toMatchObject({ channel: "offline", offlineKind: "check", amountCents: 68000 });
});

test("sending a text asks first and names who gets it", async ({ page }) => {
  const { texts } = await open(page);
  await page.getByRole("button", { name: "Send reminder by text" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Send a reminder to Saul Mendoza?");
  await expect(ask).toContainText("801-555-0144");
  expect(texts).toEqual([]);
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(texts).toEqual([]);
  await page.getByRole("button", { name: "Send reminder by text" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Send reminder" }).click();
  await expect.poll(() => texts.length).toBe(1);
});

test("a paid invoice lists the payment with Refund and does not show a Refunds card", async ({ page }) => {
  await open(page, {
    inv: invoice({
      status: "paid",
      paid: 1030,
      due: 0,
      total: 1000,
      paidAt: "2026-12-26T18:00:00Z",
      payments: [{ id: "p9", invoiceId: ID, channel: "card", method: { type: "card", brand: "visa", last4: "9977" }, amount: 1030, fee: 70, cardFee: 30, invoiceAmount: 1000, refunded: 0, status: "succeeded", createdAt: "2026-12-26T18:00:00Z" }],
    }),
  });
  await expect(page.getByRole("heading", { name: "Refunds" })).toHaveCount(0);
  await expect(page.locator(".bl-invoice-payments").getByRole("button", { name: "Refund" })).toBeVisible();
  await expect(page.locator(".bl-invoice-payments strong").first()).toHaveText("$10.00");
  await expect(page.getByText("Includes $0.30 card fee")).toHaveCount(0);
  await expect(page.locator(".bl-payout-break")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View payout details" })).toHaveAttribute("href", "/workspace/billing/payouts");
  await expect(page.getByText("Stayblz fee $0.70 · you get $9.60")).toHaveCount(0);
  await expect(page.getByText("Processing fee", { exact: true })).toHaveCount(0);
  await expect(page.locator(".bl-invoice-payments .bl-print-only").first()).toBeHidden();
  await page.getByRole("button", { name: "Refund" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Refund up to $10.30");
  await expect(page.getByRole("alertdialog")).toContainText("The client was charged $10.30, including a $0.30 card fee on the $10.00 invoice. The money goes back to the client's card or bank in a few days. It comes out of your balance; the processing fee isn't returned. This can't be undone.");
});

test("Charge a card keeps the cardholder total and drops the barn fee sentence", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Charge a card" }).click();
  const dialog = page.getByRole("dialog", { name: "Charge a card" });
  await expect(dialog.getByText(/The cardholder is authorizing/)).toBeVisible();
  await expect(dialog.getByText(/Stayblz fee/)).toHaveCount(0);
  await expect(dialog.getByText(/you get/)).toHaveCount(0);
});

test("Charge a card stays off until payments setup is ready, matching the pay link note", async ({ page }) => {
  await open(page, { merchant: { ...overview.merchant, status: "pending", charges_enabled: false } });
  await expect(page.getByRole("button", { name: "Charge a card" })).toHaveCount(0);
  await expect(page.getByText("Card and bank payment stay off until this barn finishes payments setup")).toBeVisible();
  await page.getByRole("button", { name: "Record check or cash" }).click();
  const dialog = page.getByRole("dialog", { name: "Record check or cash" });
  await expect(dialog.getByRole("radio", { name: "Cash or check" })).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Card by phone" })).toHaveCount(0);
});

test("a direct invoice load keeps Charge a card while overview merchant is still unknown", async ({ page }) => {
  let release = () => {};
  const overviewHold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await open(page, { overviewHold });
  await expect(page.getByRole("button", { name: "Charge a card" })).toBeVisible();
  await expect(page.getByText("Card and bank payment stay off until this barn finishes payments setup")).toHaveCount(0);
  release();
  await expect(page.getByText("Anyone with this link can see and pay this bill")).toBeVisible();
  await expect(page.getByRole("button", { name: "Charge a card" })).toBeVisible();
});

test("a carried-over invoice with a due date before the issued day shows the due date only", async ({ page }) => {
  await open(page, { inv: invoice({ issuedAt: "2026-12-26T12:00:00Z", dueOn: "2026-06-01", memo: "Imported from QuickBooks." }) });
  await expect(page.locator(".bl-invoice-dates").getByText("Due")).toBeVisible();
  await expect(page.locator(".bl-invoice-dates").getByText("Issued")).toHaveCount(0);
  await page.unroute("**/api/**");
  await open(page, { inv: invoice({ issuedAt: "2026-12-26T12:00:00Z", dueOn: "2026-06-01", memo: "Original invoice date 2026-05-15" }) });
  await expect(page.locator(".bl-invoice-dates").getByText("Issued")).toBeVisible();
  await expect(page.locator(".bl-invoice-dates").getByText("May 15, 2026")).toBeVisible();
});

test("at 390px the invoice and Record check or cash sit near the top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByText("Bill owners, get paid by card or bank")).toHaveCount(0);
  const invoiceTop = await page.locator(".bl-invoice").evaluate((el) => el.getBoundingClientRect().top);
  expect(invoiceTop).toBeLessThan(420);
  const record = page.getByRole("button", { name: "Record check or cash" });
  await expect(record).toBeVisible();
  const recordTop = await record.evaluate((el) => el.getBoundingClientRect().top);
  expect(recordTop).toBeLessThan(700);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
