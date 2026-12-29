import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Barn Office invoice email: flags, confirmation, delivery, older backends, and collections confirm.
// Every API is mocked. Nothing is sent for real.

test.describe.configure({ timeout: 60_000 });

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const ARTIFACTS = "/opt/cursor/artifacts";

const mail = (over: Record<string, unknown> = {}) => ({
  sendDraft: false,
  emailInvoice: true,
  sendReminder: true,
  resendReceipt: false,
  emailOnFile: true,
  ...over,
});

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
  memo: "",
  dueOn: "2099-05-04",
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
    { id: "l1", category: "board", description: "Political Hottie", quantity: 17, unit: 2000, shareBps: null, taxable: false, amount: 34000, horseId: null, horseName: "Political Hottie", serviceOn: null, chargeId: null },
  ],
  events: [],
  test: false,
  livemode: true,
  emailActions: mail(),
  ...over,
});

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Bank", last4: "6789" }, invoice_prefix: "SQR", next_number: 6, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 68000, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

type SendCall = { path: string; body: unknown };

async function open(
  page: Page,
  {
    inv = invoice(),
    sms = false,
    clientEmail = "client-record@example.test",
    sendStatus = 200,
    sendBody = { delivered: true, deliveryNote: "Invoice emailed to the client." },
  }: {
    inv?: Record<string, unknown>;
    sms?: boolean;
    clientEmail?: string;
    sendStatus?: number;
    sendBody?: Record<string, unknown>;
  } = {},
) {
  const sends: SendCall[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { sms } });
    if (path === `/api/workspace/billing/clients/${CLIENT}/sms`) {
      return route.fulfill({ json: { phone: "801-555-0144", optedOut: false, from: "+15550100", priceCentsPerSegment: 5, month: null, messages: [] } });
    }
    if (path === `/api/workspace/billing/clients/${CLIENT}`) {
      return route.fulfill({ json: { client: { id: CLIENT, name: "Saul Mendoza", email: clientEmail, phone: "801-555-0144", company: "", notes: "", archived: false }, horses: [], invoices: [], charges: [], totals: { billed: 0, paid: 0, owed: 0, overdue: 0, lastPaidAt: null } } });
    }
    if (req.method() === "POST" && /\/invoices\/[^/]+\/(email|remind|receipt|send)$/.test(path)) {
      sends.push({ path, body: req.postDataJSON?.() ?? {} });
      if (sendStatus !== 200) return route.fulfill({ status: sendStatus, json: sendBody });
      return route.fulfill({
        json: {
          invoice: { id: ID, number: "SQR-0004", status: inv.status, payToken: "c".repeat(64) },
          delivered: true,
          emailActions: inv.emailActions,
          ...sendBody,
        },
      });
    }
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: inv } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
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
  return sends;
}

test("older backends without emailActions show no new email buttons", async ({ page }) => {
  const { emailActions: _, ...plain } = invoice();
  await open(page, { inv: plain, sms: true });
  await expect(page.getByRole("button", { name: "Email invoice" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Email reminder" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Resend receipt" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send invoice by text" })).toBeVisible();
  await expect(page.getByText("This client has no email on file")).toHaveCount(0);
});

test("Email invoice asks first, names the client and address, and sends confirm true", async ({ page }) => {
  const sends = await open(page);
  await expect(page.getByRole("button", { name: "Record check or cash" })).toBeVisible();
  await page.getByRole("button", { name: "Email invoice" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Email this invoice to Saul Mendoza?");
  await expect(ask).toContainText("saul@example.test");
  expect(sends).toEqual([]);
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(sends).toEqual([]);
  await page.getByRole("button", { name: "Email invoice" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Email invoice" }).click();
  await expect.poll(() => sends.length).toBe(1);
  expect(sends[0]).toMatchObject({ path: `/api/workspace/billing/invoices/${ID}/email`, body: { confirm: true } });
  await expect(page.locator(".bl-ok")).toContainText("Invoice emailed to the client.");
});

test("confirmation prefers recipient, then the client record email", async ({ page }) => {
  await open(page, { inv: invoice({ recipient: "books@example.test" }) });
  await page.getByRole("button", { name: "Email invoice" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("books@example.test");
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  await open(page, { inv: invoice({ billTo: { name: "Saul Mendoza", email: "", phone: "801-555-0144" }, recipient: null }), clientEmail: "from-client@example.test" });
  await page.getByRole("button", { name: "Email invoice" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("from-client@example.test");
});

test("success stays off unless delivered is true", async ({ page }) => {
  await open(page, { sendBody: { delivered: false, deliveryNote: "Nope" } });
  await page.getByRole("button", { name: "Email invoice" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Email invoice" }).click();
  await expect(page.getByRole("alert")).toContainText("The email didn't go through.");
  await expect(page.getByText("Invoice emailed")).toHaveCount(0);
});

test("already sent errors stay friendly", async ({ page }) => {
  await open(page, { sendStatus: 409, sendBody: { error: "This email was just sent.", code: "already_sent" } });
  await page.getByRole("button", { name: "Email invoice" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Email invoice" }).click();
  await expect(page.getByRole("alert")).toContainText("Wait a couple of minutes");
});

test("an overdue invoice groups email and text under Send reminder", async ({ page }) => {
  const sends = await open(page, { inv: invoice({ dueOn: "2026-05-04" }), sms: true });
  await expect(page.getByRole("button", { name: "Send reminder" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Email invoice" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send reminder by text" })).toHaveCount(0);
  await page.getByRole("button", { name: "Send reminder" }).click();
  const pick = page.getByRole("alertdialog", { name: "Send a reminder to Saul Mendoza?" });
  await expect(pick).toContainText("saul@example.test");
  await expect(pick.getByRole("button", { name: "Text 801-555-0144" })).toBeVisible();
  await pick.getByRole("button", { name: "Email saul@example.test" }).click();
  await expect.poll(() => sends.length).toBe(1);
  expect(sends[0]?.path).toBe(`/api/workspace/billing/invoices/${ID}/remind`);
  expect(sends[0]?.body).toEqual({ confirm: true });
});

test("a paid invoice can resend the receipt, and a missing email shows a quiet hint", async ({ page }) => {
  await open(page, {
    inv: invoice({
      status: "paid",
      paid: 68000,
      due: 0,
      paidAt: "2026-12-26T18:00:00Z",
      emailActions: mail({ emailInvoice: false, sendReminder: false, resendReceipt: true }),
    }),
    sendBody: { delivered: true, deliveryNote: "Receipt emailed to the client." },
  });
  await expect(page.getByRole("button", { name: "Resend receipt" })).toBeVisible();
  await page.getByRole("button", { name: "Resend receipt" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Saul Mendoza");
  await expect(page.getByRole("alertdialog")).toContainText("saul@example.test");

  await open(page, {
    inv: invoice({
      billTo: { name: "Saul Mendoza", email: "", phone: "" },
      emailActions: mail({ emailInvoice: false, sendReminder: false, emailOnFile: false }),
    }),
  });
  await expect(page.getByRole("button", { name: "Email invoice" })).toHaveCount(0);
  const hint = page.getByText("This client has no email on file.");
  await expect(hint).toBeVisible();
  await expect(page.getByRole("link", { name: "Add their email" })).toHaveAttribute("href", `/workspace/billing/clients/${CLIENT}`);
});

test("invoice email screenshots at desktop and 390px, including confirmation", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, { sms: true });
  await expect(page.getByRole("button", { name: "Send invoice" })).toBeEnabled();
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-desktop.png`, fullPage: true });
  await page.locator("summary", { hasText: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Cancel invoice" })).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-more-desktop.png` });
  await page.locator("summary", { hasText: "More" }).click();
  await page.getByRole("button", { name: "Record check or cash" }).click();
  await expect(page.getByRole("dialog", { name: "Record check or cash" })).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-payment-desktop.png` });
  await page.getByRole("dialog", { name: "Record check or cash" }).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Send invoice" }).click();
  const desktopAsk = page.getByRole("alertdialog");
  await expect(desktopAsk).toBeVisible();
  await expect(desktopAsk).toContainText("saul@example.test");
  await desktopAsk.screenshot({ path: `${ARTIFACTS}/invoice-email-confirm-desktop.png` });
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-confirm-desktop-page.png` });
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  await page.unroute("**/api/**");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { inv: invoice({ dueOn: "2026-05-04" }), sms: true });
  await expect(page.getByRole("button", { name: "Record check or cash" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send reminder" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-390.png`, fullPage: true });
  await page.getByRole("button", { name: "Send reminder" }).click();
  const phoneAsk = page.getByRole("alertdialog");
  await expect(phoneAsk).toBeVisible();
  await expect(phoneAsk).toContainText("Saul Mendoza");
  await page.screenshot({ path: `${ARTIFACTS}/invoice-email-confirm-390.png` });
});
