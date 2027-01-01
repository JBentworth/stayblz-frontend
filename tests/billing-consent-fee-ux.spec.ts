import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const invoiceId = "i1111111-1111-4111-8111-111111111111";
const methodId = "m1111111-1111-4111-8111-111111111111";
const DUE = 143250;
const FEE = 4489;
const TOTAL = DUE + FEE;

const CARD = { id: methodId, type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2034, bankName: "", holderName: "Racing Member", test: true };

const invoice = (over: Record<string, unknown> = {}) => ({
  id: invoiceId,
  number: "BR-0007",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: stable,
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: DUE,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: DUE,
  paid: 0,
  refunded: 0,
  due: DUE,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2099-12-15",
  issuedAt: "2026-12-10T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-10T12:00:00Z",
  payToken: "c".repeat(64),
  lines: [],
  payments: [],
  ...over,
});

async function signedIn(page: Page, handle: (path: string, route: Route) => Promise<boolean> | boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (await handle(path, route)) return;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { barnAssistant: true, annaPricing: true, bankLink: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    return route.fulfill({ json: {} });
  });
}

test("ensure() fails closed when feature consents cannot load", async ({ page }) => {
  let linkToken = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({ json: { role: "owner", stableName: "Bishop Racing", merchant: null, settings: {} } }), true;
    }
    if (path === "/api/workspace/billing/feature-consents") {
      return route.fulfill({ status: 500, json: { error: "Consents unavailable." } }), true;
    }
    if (path === "/api/workspace/billing/bank/accounts") {
      return route.fulfill({ json: { categories: [], items: [], accounts: [], horses: [], loginRequired: false } }), true;
    }
    if (path === "/api/workspace/billing/bank/transactions") return route.fulfill({ json: { transactions: [] } }), true;
    if (path === "/api/workspace/billing/bank/profit") return route.fulfill({ json: { incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] } }), true;
    if (path === "/api/workspace/billing/bank/link-token") {
      linkToken += 1;
      return route.fulfill({ json: { linkToken: "link-sandbox" } }), true;
    }
    if (path === "/api/billing/overview") {
      return route.fulfill({ json: { settings: { mode: "test", enforcePaywalls: false }, methods: [CARD], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] } }), true;
    }
    return false;
  });
  await page.goto("/workspace/billing/bank");
  await expect(page.getByText("The bank-link approval couldn't be loaded.")).toBeVisible();
  await page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ }).click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(linkToken).toBe(0);
});

test("Anna allows read-only and how-to chat before the paid consent", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Bishop Racing",
          settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
          merchant: { stable_id: stable, status: "active", legal_name: "Bishop Racing LLC", business_type: "company", email: "office@bishop.test", phone: "", statement_name: "BISHOP", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "BR", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 0,
          recentPayments: [],
        },
      }), true;
    }
    if (path === "/api/workspace/billing/feature-consents") {
      return route.fulfill({
        json: {
          hasPaymentMethod: true,
          features: [{ featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", description: "", priceSummary: "Anna — $49.00 per month per barn", priceCents: 4900, billingUnit: "monthly", termsVersion: "2026-12-17", approved: false, acceptedAt: null, acceptedByUserId: null }],
        },
      }), true;
    }
    if (path === "/api/workspace/billing/assistant") {
      return route.fulfill({ json: { name: "Anna", welcome: "Hi, I'm Anna. Ask me who owes money, or how Barn Office works.", suggestedPrompts: ["Who owes me money?"], offer: { monthlySummary: "$49.00 per month per barn", yearlySummary: "$490.00 per year per barn", foundingSummary: "$29.00 per month for 3 months", plusSummary: "$79.00 per month per barn", monthlyCents: 4900, yearlyCents: 49000, foundingMonthlyCents: 2900, foundingMonths: 3, plusMonthlyCents: 7900 } } }), true;
    }
    if (path === "/api/ai/assistant/chat/stream") {
      return route.fulfill({ status: 404, json: { error: "Not found", code: "route_not_found" } }), true;
    }
    if (path === "/api/ai/assistant/chat" || path === "/api/workspace/billing/assistant/chat") {
      return route.fulfill({ json: { threadId: "t1", reply: "Open Invoices, then choose New invoice.", pendingAction: null, suggestedPrompts: [], navigateTo: null, highlight: null, speaker: "Anna" } }), true;
    }
    if (path.startsWith("/api/workspace/billing/")) return route.fulfill({ json: { invoices: [], clients: [], horses: [], charges: [], payments: [] } }), true;
    return false;
  });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await page.getByLabel("Ask Anna").fill("How do I use this Barn Office page?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Open Invoices, then choose New invoice.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toBeVisible();
});

test("a 402 consent block opens the modal with the server price and terms", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Bishop Racing",
          settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
          merchant: null,
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 0,
          recentPayments: [],
        },
      }), true;
    }
    if (path === "/api/workspace/billing/feature-consents") {
      return route.fulfill({
        json: {
          hasPaymentMethod: true,
          features: [{ featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", description: "", priceSummary: "Anna — $49.00 per month per barn", priceCents: 4900, billingUnit: "monthly", termsVersion: "old", approved: false, acceptedAt: null, acceptedByUserId: null }],
        },
      }), true;
    }
    if (path === "/api/workspace/billing/assistant") {
      return route.fulfill({ json: { name: "Anna", welcome: "Hi, I'm Anna.", suggestedPrompts: ["Send reminders"], offer: null } }), true;
    }
    if (path === "/api/workspace/billing/assistant/chat") {
      return route.fulfill({
        status: 402,
        json: { error: "Approve Anna", code: "FEATURE_CONSENT_REQUIRED", featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", priceSummary: "Anna — $59.00 per month per barn", priceCents: 5900, termsVersion: "2026-12-24" },
      }), true;
    }
    if (path.startsWith("/api/workspace/billing/")) return route.fulfill({ json: { invoices: [], clients: [], horses: [], charges: [], payments: [] } }), true;
    return false;
  });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await page.getByRole("button", { name: "Send reminders" }).click();
  await expect(page.getByText("Anna — $59.00 per month per barn", { exact: true })).toBeVisible();
});

test("saved-card pay link quotes the surcharge and sends acceptance fields", async ({ page }) => {
  const sent = { quote: [] as unknown[], pay: [] as unknown[] };
  await signedIn(page, (path, route) => {
    const req = route.request();
    if (path === `/api/pay/${"c".repeat(64)}`) {
      return route.fulfill({
        json: {
          invoice: invoice(),
          signedIn: true,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
          cardFee: { label: "Card processing fee", percentBps: 290, fixedCents: 30, maxBps: 300, blockedStates: ["CT", "MA"], creditCardsOnly: true },
        },
      }), true;
    }
    if (path === `/api/pay/${"c".repeat(64)}/quote`) {
      sent.quote.push(req.postDataJSON());
      return route.fulfill({ json: { invoiceCents: DUE, cardFeeCents: FEE, totalCents: TOTAL, collecting: true, feeTermsVersion: "surcharge-v1" } }), true;
    }
    if (path === `/api/pay/${"c".repeat(64)}/pay`) {
      sent.pay.push(req.postDataJSON());
      return route.fulfill({ json: { payment: { id: "p1", status: "succeeded", amount: TOTAL, channel: "card", method: {}, refunded: 0, createdAt: "2026-12-10T12:00:00Z" }, invoice: invoice({ status: "paid", due: 0, paid: DUE }), paid: true } }), true;
    }
    if (path === "/api/billing/overview") {
      return route.fulfill({ json: { settings: { mode: "test", enforcePaywalls: false }, profile: { defaultMethodId: methodId }, methods: [CARD], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] } }), true;
    }
    return false;
  });
  await page.goto(`/pay/${"c".repeat(64)}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  await expect(box.getByRole("button", { name: "Pay $1,477.39" })).toBeVisible();
  await expect(box.getByText("Processing fee", { exact: true })).toBeVisible();
  expect(sent.quote[0]).toMatchObject({ methodId });
  await box.getByRole("button", { name: "Pay $1,477.39" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay[0]).toMatchObject({ methodId, acceptedTotalCents: TOTAL, acceptedSurchargeCents: FEE, feeTermsVersion: "surcharge-v1" });
});

test("signed-in PayDialog quotes a saved credit card and sends acceptance fields", async ({ page }) => {
  const sent = { quote: [] as unknown[], pay: [] as unknown[] };
  await signedIn(page, (path, route) => {
    const req = route.request();
    if (path === `/api/billing/invoices/${invoiceId}`) return route.fulfill({ json: { invoice: invoice(), canPayOnline: true } }), true;
    if (path === `/api/billing/invoices/${invoiceId}/quote`) {
      sent.quote.push(req.postDataJSON());
      return route.fulfill({ json: { invoiceCents: DUE, cardFeeCents: FEE, totalCents: TOTAL, collecting: true, feeTermsVersion: "surcharge-v1" } }), true;
    }
    if (path === `/api/billing/invoices/${invoiceId}/pay`) {
      sent.pay.push(req.postDataJSON());
      return route.fulfill({ json: { payment: { id: "p1", status: "succeeded", amount: TOTAL, channel: "card", method: {}, refunded: 0, createdAt: "2026-12-10T12:00:00Z" }, invoice: invoice({ status: "paid" }), paid: true } }), true;
    }
    if (path === "/api/billing/overview") {
      return route.fulfill({ json: { settings: { mode: "test", enforcePaywalls: false }, profile: { defaultMethodId: methodId }, methods: [CARD], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] } }), true;
    }
    return false;
  });
  await page.goto(`/billing/invoices/${invoiceId}`);
  await page.getByRole("button", { name: "Pay now" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Pay $1,477.39" })).toBeVisible();
  await expect(dialog.getByText("Processing fee", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Subtotal", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Total due", { exact: true })).toBeVisible();
  expect(sent.quote[0]).toMatchObject({ methodId });
  await dialog.getByRole("button", { name: "Pay $1,477.39" }).click();
  await expect(page.getByText("Paid $1,477.39")).toBeVisible();
  expect(sent.pay[0]).toMatchObject({ methodId, acceptedTotalCents: TOTAL, acceptedSurchargeCents: FEE, feeTermsVersion: "surcharge-v1" });
});

test("turning autopay on asks for a mandate and sends acceptedMandate", async ({ page }) => {
  const sent: unknown[] = [];
  await signedIn(page, (path, route) => {
    if (path === "/api/billing/overview") {
      return route.fulfill({
        json: {
          settings: { mode: "test", enforcePaywalls: false },
          profile: { defaultMethodId: methodId },
          methods: [CARD],
          subscriptions: [],
          features: [],
          trialUsed: [],
          bills: [],
          autopay: [],
          billers: [{ stableId: stable, stableName: "Bishop Racing" }],
          catalog: [],
          mandateVersion: "autopay-mandate-v1",
        },
      }), true;
    }
    if (path === "/api/billing/autopay") {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } }), true;
    }
    if (path === "/api/billing/consents") return route.fulfill({ status: 404, json: { code: "route_not_found" } }), true;
    return false;
  });
  await page.goto("/billing/methods");
  await page.getByRole("button", { name: "Turn on" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: "Turn on autopay for Bishop Racing?" })).toBeVisible();
  await expect(dialog.getByText(/4242/)).toBeVisible();
  await expect(dialog.getByText(/automatically on each invoice due date/)).toBeVisible();
  await expect(dialog.getByText(/up to 3%/)).toBeVisible();
  expect(sent).toEqual([]);
  await dialog.getByRole("button", { name: "Turn on autopay" }).click();
  await expect(page.getByText("Autopay is on for Bishop Racing.")).toBeVisible();
  expect(sent[0]).toMatchObject({ stableId: stable, methodId, acceptedMandate: true, mandateVersion: "autopay-mandate-v1" });
});

test("profile consent list renders saved authorizations", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/billing/overview") {
      return route.fulfill({ json: { settings: { mode: "test", enforcePaywalls: false }, methods: [], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] } }), true;
    }
    if (path === "/api/billing/consents") {
      return route.fulfill({
        json: {
          consents: [
            { id: "c1", title: "Anna, Stayblz Barn Assistant", stableName: "Bishop Racing", priceSummary: "$49.00 per month", termsVersion: "2026-12-17", acceptedAt: "2026-12-24T00:00:00Z", status: "saved" },
            { id: "c2", title: "Autopay mandate", stableName: "Bishop Racing", mandateVersion: "autopay-mandate-v1", acceptedAt: "2026-12-20T00:00:00Z", status: "revoked", revoked: true },
          ],
        },
      }), true;
    }
    return false;
  });
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "Your billing & feature authorizations" })).toBeVisible();
  await expect(page.getByText("Anna, Stayblz Barn Assistant")).toBeVisible();
  await expect(page.getByText("Bishop Racing · $49.00 per month · 2026-12-17 · Dec 23, 2026 · saved")).toBeVisible();
  await expect(page.getByText(/Autopay mandate/)).toBeVisible();
  await expect(page.getByText(/Revoked/)).toBeVisible();
});
