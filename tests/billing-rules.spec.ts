import { test, expect, type Page, type Route } from "@playwright/test";

// The payment rules of 2026-12-19 on the pages: pausing payments, holding a stable, disputes and buying again, bank
// accounts that bounced, payout days, refunds within the balance, and what only superadmins change. Every API is mocked;
// stayblz-backend/tests/billing_rules.test.cjs proves the rules themselves.
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TEST = { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true };
const TV = { id: "tv_monthly", kind: "plan", family: "tv", name: "STAYBLZ TV Pass", description: "Watch live race telecasts.", amount: 1200, currency: "usd", interval: "month", trialDays: 0, features: ["tv.watch"], effect: null, effectDays: null };
const CARD = { id: "m1111111-1111-4111-8111-111111111111", type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2034, bankName: "", holderName: "Racing Member", test: true, blocked: false };
const BANK = { id: "m2222222-2222-4222-8222-222222222222", type: "bank", brand: "", last4: "2227", expMonth: null, expYear: null, bankName: "Stayblz Test Bank", holderName: "Racing Member", test: true, blocked: true };
type Over = Record<string, unknown>;

const overview = (extra: Over = {}) => ({
  settings: { mode: "test", enforcePaywalls: false },
  provider: { name: "test", live: false },
  processor: TEST,
  profile: null,
  methods: [],
  subscriptions: [],
  features: [],
  trialUsed: [],
  bills: [],
  autopay: [],
  billers: [],
  catalog: [TV],
  buyingBlocked: false,
  paymentsPaused: false,
  ...extra,
});
const invoice = (over: Over = {}) => ({
  id: "i1111111-1111-4111-8111-111111111111",
  number: "BR-0007",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: stable,
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: 143250,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 143250,
  paid: 0,
  refunded: 0,
  due: 143250,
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
  lines: [{ id: "l1", category: "training", description: "Day rate, December", quantity: 30, unit: 4775, shareBps: 10000, taxable: false, amount: 143250, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
  payments: [],
  ...over,
});
const plan = (over: Over = {}) => ({
  id: "s1",
  planId: "tv_monthly",
  family: "tv",
  status: "active",
  plan: { name: "STAYBLZ TV Pass", features: ["tv.watch"], interval: "month" },
  amount: 1200,
  interval: "month",
  currentPeriodStart: "2026-12-01T12:00:00Z",
  currentPeriodEnd: "2026-12-31T12:00:00Z",
  trialEnd: null,
  cancelAtPeriodEnd: false,
  canceledAt: null,
  endedAt: null,
  cancelReason: null,
  pendingPlanId: null,
  pendingPlan: null,
  methodId: CARD.id,
  couponCode: null,
  discountLeft: 0,
  openInvoice: null,
  ...over,
});

type Handle = (path: string, route: Route, method: string) => unknown;
/** Signed in as \`role\`; \`handle\` answers with an object (200), { status, json }, or nothing (403). */
async function signedIn(page: Page, role: string, handle: Handle, theme = "light") {
  await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
  const calls: { method: string; path: string; body: unknown }[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    calls.push({ method: req.method(), path: url.pathname + url.search, body: req.postDataJSON?.() ?? null });
    const answer = (await handle(url.pathname, route, req.method())) as { status?: number; json?: object } | undefined;
    if (answer) return route.fulfill("json" in answer ? answer : { json: answer });
    if (url.pathname === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role, email: "m@example.test" } } });
    if (url.pathname === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
  return calls;
}
/** What the page asked billing to do (other parts of the site send their own requests). */
const billingPosts = (calls: { method: string; path: string; body: unknown }[]) => calls.filter((c) => c.method === "POST" && c.path.includes("/billing"));
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/* ------------------------------------------------------------------ paying */

test("a paused pay link says payments are paused, not that the bill or the stable is wrong", async ({ page }) => {
  const token = "a".repeat(64);
  let paused = false;
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/pay/${token}`) return route.fulfill({ json: { invoice: invoice(), signedIn: false, canPayOnline: !paused, paymentsPaused: paused, processor: TEST } });
    if (path === `/api/pay/${token}/pay`) {
      paused = true;
      return route.fulfill({ status: 409, json: { code: "billing_paused", error: "Card and bank payments on Stayblz are paused for a short time. Nothing was charged. Please try again later." } });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${token}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  // Paused after the page was opened: the refusal shows the same thing as opening it later.
  await box.getByRole("button", { name: "Fill in a test card" }).click();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Card and bank payments are paused right now.")).toBeVisible();
  await expect(box.getByText("Nothing is wrong with this bill.")).toBeVisible();
  await expect(box.getByLabel("Card number")).toHaveCount(0);
  await expect(page.getByText("Day rate, December")).toBeVisible();
});

test("a disputed payment: the plan stays until its end date, says why, and buying is closed with what to do", async ({ page }) => {
  const calls = await signedIn(page, "member", (p) =>
    p === "/api/billing/overview" ? overview({ methods: [CARD], subscriptions: [plan({ cancelAtPeriodEnd: true, cancelReason: "disputed" })], features: ["tv.watch"], buyingBlocked: true }) : undefined,
  );
  await page.goto("/billing");
  await expect(page.getByText("You can't buy from Stayblz right now")).toBeVisible();
  await expect(page.getByText("You can still pay your stable's bills.")).toBeVisible();
  await expect(page.getByText("Ends Dec 31, 2026, because its payment was disputed. You won't be charged again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep my plan" })).toHaveCount(0);
  // The checkout says the same instead of taking a card it would refuse.
  await signedIn(page, "member", (p) => (p === "/api/billing/overview" ? overview({ methods: [CARD], buyingBlocked: true }) : undefined));
  await page.goto("/billing/plans");
  await page.getByRole("button", { name: "Subscribe" }).click();
  const dialog = page.getByRole("dialog", { name: "Subscribe to STAYBLZ TV Pass" });
  await expect(dialog.getByText("You can't buy from Stayblz right now")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Pay/ })).toHaveCount(0);
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await dialog.locator("form").getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  expect(billingPosts(calls)).toEqual([]);
});

test("payments paused: Billing says so, checkout and the pay window wait, and plans are said to keep working", async ({ page }) => {
  await signedIn(page, "member", (p) => (p === "/api/billing/overview" ? overview({ methods: [CARD], bills: [invoice()], billers: [{ stableId: stable, stableName: "Bishop Racing" }], paymentsPaused: true }) : undefined));
  await page.goto("/billing");
  await expect(page.getByText("Nothing is charged in the meantime, and the plans you have keep working.")).toBeVisible();
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Pay BR-0007" });
  await expect(dialog.getByText("Card and bank payments are paused for a short time")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Pay $1,432.50" })).toBeDisabled();
});

test("a bank account that bounced: shown as not usable everywhere, never picked, never made the default", async ({ page }) => {
  const calls = await signedIn(page, "member", (p) =>
    p === "/api/billing/overview"
      ? overview({
          methods: [BANK, CARD],
          profile: { name: "", email: "", line1: "", line2: "", city: "", region: "", postal: "", country: "US", defaultMethodId: BANK.id },
          subscriptions: [plan({ methodId: BANK.id })],
          bills: [invoice()],
          billers: [{ stableId: stable, stableName: "Bishop Racing" }],
          autopay: [{ stableId: stable, stableName: "Bishop Racing", methodId: BANK.id }],
        })
      : p === "/api/billing/autopay"
        ? { ok: true }
        : undefined,
  );
  await page.goto("/billing/methods");
  const row = page.getByRole("listitem").filter({ hasText: "Stayblz Test Bank •••• 2227" }).first();
  await expect(row.getByText("Can't be used")).toBeVisible();
  await expect(row.getByText("Remove it, then add a working bank account or a card.")).toBeVisible();
  await expect(row.getByRole("button", { name: "Make default" })).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Remove" })).toBeVisible();
  // Autopay says it can't pay with it, and offers only what works.
  await expect(page.getByText("On, but Stayblz Test Bank •••• 2227 can't be used. Choose another one.")).toBeVisible();
  const pick = page.getByLabel("Pay Bishop Racing with");
  await expect(pick.getByRole("option")).toHaveText(["Visa •••• 4242"]);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await expect(page.getByText("Autopay is on for Bishop Racing.")).toBeVisible();
  expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ stableId: stable, methodId: CARD.id });

  await page.goto("/billing");
  await expect(page.getByText(/which can't be used any more/)).toBeVisible();
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Pay BR-0007" });
  await expect(dialog.getByRole("radio", { name: /Stayblz Test Bank/ })).toBeDisabled();
  await expect(dialog.getByText("Can't be used: the last payment from it didn't go through")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /Visa/ })).toBeChecked();
});

test("a bank account refused while paying: the list refreshes and no other saved card is picked by itself", async ({ page }) => {
  let blocked = false;
  const pays: unknown[] = [];
  await signedIn(page, "member", (p, route) => {
    if (p === "/api/billing/overview") return overview({ methods: [{ ...BANK, blocked }, CARD], profile: { defaultMethodId: BANK.id }, bills: [invoice()] });
    if (p === `/api/billing/invoices/${invoice().id}/pay`) {
      pays.push(route.request().postDataJSON());
      blocked = true;
      return { status: 402, json: { code: "account_closed", error: "This bank account is closed. Nothing was charged. Use another bank account or a card." } };
    }
  });
  await page.goto("/billing");
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Pay BR-0007" });
  await expect(dialog.getByRole("radio", { name: /Stayblz Test Bank/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(dialog.getByRole("alert")).toContainText("This bank account is closed.");
  await expect(dialog.getByRole("radio", { name: /Stayblz Test Bank/ })).toBeDisabled();
  await expect(dialog.getByRole("radio", { name: /Visa/ })).not.toBeChecked();
  await expect(dialog.getByRole("radio", { name: /Use a new card or bank account/ })).toBeChecked();
  expect(pays).toHaveLength(1);
});

test("your bill from a stable that can't take payments: says so and has no Pay button", async ({ page }) => {
  let online: Over = { canPayOnline: false, paymentsPaused: true };
  await signedIn(page, "member", (p) => (p.startsWith("/api/billing/invoices/") ? { invoice: invoice(), ...online } : undefined));
  await page.goto(`/billing/invoices/${invoice().id}`);
  await expect(page.getByText("Card and bank payments are paused right now")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay now" })).toHaveCount(0);
  online = { canPayOnline: false, paymentsPaused: false };
  await page.reload();
  await expect(page.getByText("Bishop Racing can't take card or bank payments through Stayblz right now")).toBeVisible();
  online = { canPayOnline: true, paymentsPaused: false };
  await page.reload();
  await expect(page.getByRole("button", { name: "Pay now" })).toBeVisible();
});

/* ------------------------------------------------------------------ the stable */

const merchant = (over: Over = {}) => ({ stable_id: stable, status: "active", charges_enabled: true, legal_name: "Bishop Racing LLC", business_type: "company", email: "", phone: "", statement_name: "BISHOP", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "BR", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true, payments_paused: false, payouts_held: false, hold_note: "", hold_at: null, ...over });
const rate = (bps: number) => ({ bps, fixed: 30, cap: 0 });
const barn = (over: Over = {}) => ({
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "test", payoutDelayDays: 2, fees: { card: rate(350), bank: rate(100), keyed: rate(400), reader: rate(290) } },
  merchant: merchant(over),
  balance: { available: 110543, pending: 45000, gross: 160000, fees: 4457, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
});
const balance = { available: 110543, pending: 45000, upcoming: [{ on: "2026-12-23", amount: 30000 }, { on: "2026-12-24", amount: 10000 }], noDayYet: 5000, gross: 160000, fees: 4457, refunds: 0, paidOut: 0 };

test("payouts: which money is ready on which day; on hold says why and takes the button away", async ({ page }) => {
  let held = false;
  await signedIn(page, "member", (p) => {
    if (p === "/api/workspace/billing/overview") return barn(held ? { payouts_held: true, hold_note: "We're checking some bank details" } : {});
    if (p === "/api/workspace/billing/payouts") return { balance, payouts: [], held, holdNote: held ? "We're checking some bank details" : "" };
  });
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("heading", { name: "Ready to pay out soon" })).toBeVisible();
  await expect(page.getByText("Dec 23: $300.00")).toBeVisible();
  await expect(page.getByText("Dec 24: $100.00")).toBeVisible();
  await expect(page.getByText("Day to be confirmed: $50.00")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay out $1,105.43" })).toBeEnabled();
  held = true;
  await page.reload();
  await expect(page.getByText("Stayblz is holding your payouts for now")).toBeVisible();
  await expect(page.getByText("Reason: We're checking some bank details. The money stays on your balance.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay out/ })).toHaveCount(0);
  // The whole Barn office says it too.
  await expect(page.getByText("Stayblz has put your payouts on hold")).toBeVisible();
});

test("Barn office: paused payments are said on every page, with the reason and what still works", async ({ page }) => {
  await signedIn(page, "member", (p) => (p === "/api/workspace/billing/overview" ? barn({ payments_paused: true, payouts_held: true, hold_note: "Contact us about your last payout." }) : undefined));
  await page.goto("/workspace/billing");
  await expect(page.getByText("Stayblz has paused card and bank payments to your stable and put your payouts on hold")).toBeVisible();
  await expect(page.getByText("Reason: Contact us about your last payout. You can still send invoices and record cash and cheques.")).toBeVisible();
});

test("a refund bigger than the balance: the most that can be refunded now, and one tap to use it", async ({ page }) => {
  const payment = { id: "p1", invoiceId: invoice().id, channel: "card", method: { type: "card", brand: "visa", last4: "4242" }, amount: 143250, fee: 5044, refunded: 0, status: "succeeded", createdAt: "2026-12-11T12:00:00Z", availableFrom: "2099-12-23T00:00:00+00:00", availablePending: false };
  const tries: { amountCents: number; key: string }[] = [];
  await signedIn(page, "member", (p, route) => {
    if (p === "/api/workspace/billing/overview") return barn();
    if (p === `/api/workspace/billing/invoices/${invoice().id}`) return { invoice: invoice({ status: "paid", paid: 143250, due: 0, paidAt: "2026-12-11T12:00:00Z", payments: [payment] }) };
    if (p === "/api/workspace/billing/payments/p1/refund") {
      tries.push(route.request().postDataJSON());
      if (tries.length === 1) return { status: 409, json: { code: "refund_over_balance", error: "The refund is more than this stable's balance, so it can't be sent now. The most you can refund now is $1,000.00.", maxRefundCents: 100000 } };
      return { refund: { status: "succeeded", amount_cents: 100000 } };
    }
  });
  await page.goto(`/workspace/billing/invoices/${invoice().id}`);
  await expect(page.getByText("Stayblz fee $50.44 · you get $1,382.06 · ready to pay out Dec 23")).toBeVisible();
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Refund" });
  await dialog.getByRole("button", { name: "Refund", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("The most you can refund now is $1,000.00.");
  await dialog.getByRole("button", { name: "Change the amount to $1,000.00" }).click();
  await expect(dialog.getByLabel("Amount ($)")).toHaveValue("1000.00");
  expect(tries).toHaveLength(1);
  await dialog.getByRole("button", { name: "Refund", exact: true }).click();
  await expect(page.getByText(/\$1,000\.00 refunded to the client/)).toBeVisible();
  expect(tries.map((t) => t.amountCents)).toEqual([143250, 100000]);
  expect(tries[0].key).not.toBe(tries[1].key);
});

/* ------------------------------------------------------------------ Billing admin */

const summary = (settings: Over = {}) => ({
  summary: { sales: 0, feeIncome: 0, refunds: 0, estimatedCost: 0, stableVolume: 0, offlineVolume: 0, mrr: 0, subscriptions: [], payments: { succeeded: 0, failed: 0, processing: 0 }, stables: 0, months: [] },
  settings: { mode: "test", enforcePaywalls: false, payoutDelayDays: 2, bankSettleMinutes: 3, updatedAt: "x", fees: { card: rate(350), bank: rate(100), keyed: rate(400), reader: rate(290) }, costs: { card: rate(290), bank: rate(80), keyed: rate(340), reader: rate(270) }, paused: false, pausedAt: null, pauseNote: "", ...settings },
  provider: { name: "test", live: false, liveAvailable: false },
});
const ann = { accountId: "a1111111-1111-4111-8111-111111111111", email: "ann@example.test", name: "Ann Archer", since: "2026-12-18T12:00:00Z", disputes: [{ invoiceNumber: "SB-0001", for: "STAYBLZ TV Pass", amount: 1200, status: "lost", at: "2026-12-18T12:00:00Z" }] };

test("any admin lets someone buy again with one button, right on the Billing overview", async ({ page }) => {
  let people = [ann];
  const calls = await signedIn(page, "admin", (p) => {
    if (p === "/api/admin/billing/summary") return summary();
    if (p === "/api/admin/billing/blocked-buyers") return { people };
    if (p === `/api/admin/billing/blocked-buyers/${ann.accountId}/allow`) return (people = []), { ok: true, cleared: 1 };
  });
  await page.goto("/admin/billing");
  const card = page.getByRole("region", { name: "Blocked from buying" });
  await expect(card.getByText("$12.00 for STAYBLZ TV Pass · dispute lost · Dec 18, 2026")).toBeVisible();
  await card.getByRole("button", { name: "Allow Ann Archer to buy again" }).click();
  await expect(card.getByText("Ann Archer can buy from Stayblz again. They've been told.")).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  expect(billingPosts(calls).map((c) => c.path)).toEqual([`/api/admin/billing/blocked-buyers/${ann.accountId}/allow`]);
  // Nobody blocked: no empty card on the page.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Last 12 months" })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("pausing all payments: a superadmin's switch with what it does; every admin page then says it's on", async ({ page }) => {
  let paused = false;
  const posts: unknown[] = [];
  const answer: Handle = (p, route) => {
    if (p === "/api/admin/billing/summary") return summary(paused ? { paused: true, pausedAt: "2026-12-19T12:00:00Z", pauseNote: "Checking something with Stripe", updatedAt: "y" } : {});
    if (p === "/api/admin/billing/blocked-buyers") return { people: [] };
    if (p === "/api/admin/billing/pause") {
      const body = route.request().postDataJSON() as { paused: boolean };
      posts.push(body);
      paused = body.paused;
      return { paused, changed: true };
    }
  };
  await signedIn(page, "superadmin", answer);
  await page.goto("/admin/billing/settings");
  await page.getByRole("button", { name: "Pause payments" }).click();
  const dialog = page.getByRole("dialog", { name: "Pause all payments" });
  await expect(dialog.getByText("Nobody loses a plan: renewals and autopay wait.")).toBeVisible();
  expect(posts).toEqual([]);
  await dialog.getByLabel(/Note for other admins/).fill("Checking something with Stripe");
  await dialog.getByRole("button", { name: "Pause payments" }).click();
  await expect(page.getByText("All card and bank payments are paused since Dec 19, 2026")).toBeVisible();
  await page.goto("/admin/billing");
  await expect(page.getByText("Checking something with Stripe. Plans keep working")).toBeVisible();
  await page.getByRole("link", { name: "Open Fees & settings" }).click();
  await page.getByRole("button", { name: "Turn payments on" }).click();
  await page.getByRole("alertdialog", { name: "Turn payments back on?" }).getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("button", { name: "Pause payments" })).toBeVisible();
  expect(posts).toEqual([{ paused: true, note: "Checking something with Stripe" }, { paused: false, note: "" }]);
  // Other admins see it, without the switch.
  await signedIn(page, "admin", answer);
  await page.reload();
  await expect(page.getByText("Taking payments: On")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause payments" })).toHaveCount(0);
});

test("holding one stable: search, choose what to stop, a reason is needed; other admins only look", async ({ page }) => {
  let state = { id: stable, name: "Bishop Racing", status: "active", canTakePayments: true, payoutsOn: true, paymentsPaused: false, payoutsHeld: false, note: "", since: null as string | null, available: 110543, pending: 2000 };
  const answer: Handle = (p, route) => {
    if (p === "/api/admin/billing/summary") return summary();
    if (p === "/api/admin/billing/stables") return { stables: new URL(route.request().url()).searchParams.get("q") === "nobody" ? [] : [state] };
    if (p === `/api/admin/billing/stables/${stable}/hold`) {
      const b = route.request().postDataJSON() as { payments: boolean; payouts: boolean; note: string };
      state = { ...state, paymentsPaused: b.payments, payoutsHeld: b.payouts, note: b.note, since: "2026-12-19T12:00:00Z" };
      return { hold: {} };
    }
  };
  const calls = await signedIn(page, "superadmin", answer);
  await page.goto("/admin/billing/stables");
  await expect(page.getByText("$1,105.43 ready to pay out · $20.00 on its way")).toBeVisible();
  const search = page.getByRole("region", { name: "Stables" }).getByRole("button", { name: "Search" });
  await page.getByLabel("Find a stable").fill("nobody");
  await search.click();
  await expect(page.getByText("No stable with that name has set up payments.")).toBeVisible();
  await page.getByLabel("Find a stable").fill("bish");
  await search.click();
  await page.getByRole("button", { name: "Pause or hold Bishop Racing" }).click();
  const dialog = page.getByRole("dialog", { name: "Pause or hold Bishop Racing" });
  await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
  await dialog.getByLabel(/Hold payouts/).check();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Write a short reason.");
  await dialog.getByLabel(/^Reason/).fill("Checking bank details");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Bishop Racing: payouts are held.")).toBeVisible();
  await expect(page.getByText("Payouts held", { exact: true })).toBeVisible();
  await expect(page.getByText("Reason: Checking bank details (since Dec 19, 2026)")).toBeVisible();
  expect(billingPosts(calls).map((c) => c.body)).toEqual([{ payments: false, payouts: true, note: "Checking bank details" }]);
  await signedIn(page, "admin", answer);
  await page.reload();
  await expect(page.getByText("Payouts held", { exact: true })).toBeVisible();
  await expect(page.getByText("Only a superadmin can change these.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pause or hold/ })).toHaveCount(0);
});

test("plan prices, promo codes and free access: every admin can look, only a superadmin can change", async ({ page }) => {
  const answer: Handle = (p) => {
    if (p === "/api/admin/billing/summary") return summary();
    if (p === "/api/admin/billing/catalog") return { catalog: [{ ...TV, status: "active", sort: 1 }] };
    if (p === "/api/admin/billing/coupons") return { coupons: [{ code: "DERBYDAY", percentOff: 25, amountOff: null, duration: "once", durationMonths: null, appliesTo: [], maxRedemptions: null, redeemed: 3, expiresAt: null, active: true, note: "" }] };
    if (p === "/api/admin/billing/grants") return { grants: [{ id: "g1", account: { id: "x", email: "press@example.test", name: "Press" }, feature: "tv.watch", reason: "Press pass", endsAt: null, revokedAt: null, createdAt: "2026-12-01T12:00:00Z" }] };
  };
  const pages = [
    { path: "plans", shows: "STAYBLZ TV Pass", words: "Only a superadmin can change plans and prices.", buttons: ["New plan", "Edit"] },
    { path: "codes", shows: "DERBYDAY", words: "Only a superadmin can make codes or switch them on and off.", buttons: ["Create code", "Switch off"] },
    { path: "access", shows: "Press pass", words: "Only a superadmin can give or end free access.", buttons: ["Give access", "End"] },
  ];
  for (const role of ["admin", "superadmin"]) {
    await signedIn(page, role, answer);
    for (const { path, shows, words, buttons } of pages) {
      await page.goto(`/admin/billing/${path}`);
      await expect(page.getByText(shows).first()).toBeVisible();
      await expect(page.getByText(words)).toHaveCount(role === "admin" ? 1 : 0);
      for (const name of buttons) await expect(page.getByRole("button", { name, exact: true })).toHaveCount(role === "admin" ? 0 : 1);
    }
  }
});

test("phone 320px, light and dark: the new screens and dialogs fit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const theme of ["light", "dark"]) {
    await signedIn(
      page,
      "superadmin",
      (p) => {
        if (p === "/api/admin/billing/summary") return summary({ paused: true, pausedAt: "2026-12-19T12:00:00Z", pauseNote: "Checking something with Stripe" });
        if (p === "/api/admin/billing/blocked-buyers") return { people: [{ ...ann, name: "Annabelle Featherstonehaugh-Archer", email: "annabelle.featherstonehaugh@example.test" }] };
        if (p === "/api/admin/billing/stables") return { stables: [{ id: stable, name: "The Very Long Named Bishop Racing Stables of Lexington", status: "active", canTakePayments: true, payoutsOn: true, paymentsPaused: true, payoutsHeld: true, note: "We're checking some bank details with the owner", since: "2026-12-19T12:00:00Z", available: 110543, pending: 2000 }] };
        if (p === "/api/workspace/billing/overview") return barn({ payments_paused: true, payouts_held: true, hold_note: "Checking" });
        if (p === "/api/workspace/billing/payouts") return { balance, payouts: [], held: true, holdNote: "Checking" };
        if (p === "/api/billing/overview") return overview({ methods: [BANK, CARD], subscriptions: [plan({ cancelAtPeriodEnd: true, cancelReason: "disputed" })], buyingBlocked: true, paymentsPaused: true, bills: [invoice()] });
      },
      theme,
    );
    for (const path of ["/admin/billing", "/admin/billing/stables", "/admin/billing/settings", "/workspace/billing/payouts", "/billing", "/billing/methods"]) {
      await page.goto(path);
      await expect(page.locator(".bl-card-note, .bl-pill.is-danger").first()).toBeVisible();
      expect(await fits(page), `${theme} ${path}`).toBeLessThanOrEqual(0);
    }
    await page.goto("/admin/billing/stables");
    await page.getByRole("button", { name: /Pause or hold The Very Long/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await fits(page), `${theme} hold dialog`).toBeLessThanOrEqual(0);
    const save = await page.getByRole("dialog").getByRole("button", { name: "Save" }).boundingBox();
    expect(save && save.x >= 0 && save.x + save.width <= 320).toBe(true);
  }
});
