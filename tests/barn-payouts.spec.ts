import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };
const artifacts = "/opt/cursor/artifacts";

const merchant = {
  stable_id: stable,
  status: "active",
  charges_enabled: true,
  payouts_enabled: true,
  legal_name: "Supreme Q Racing LLC",
  business_type: "company",
  email: "office@supreme.test",
  phone: "",
  statement_name: "SUPREME Q",
  payout: { bankName: "JPMORGAN CHASE BANK, NA", last4: "0202" },
  invoice_prefix: "SQR",
  next_number: 8,
  terms_days: 15,
  default_memo: "",
  accept_card: true,
  accept_bank: true,
  test: false,
};

const split = {
  invoiceAmount: 100000,
  cardFeePaid: 3000,
  processingFee: 3017,
  stayblzFee: 1000,
  combinedFee: null,
  barnKeeps: 98983,
  refunded: 0,
  disputed: 0,
  remaining: 98983,
  splitKnown: true,
};

const payment = {
  id: "11111111-1111-4111-8111-111111111111",
  invoiceId: "22222222-2222-4222-8222-222222222222",
  invoiceNumber: "SQR-0005",
  client: "Ann Client",
  amount: 103000,
  fee: 4017,
  net: 98983,
  feeCents: 4017,
  netCents: 98983,
  cardFee: 3000,
  platformFee: 1000,
  invoiceAmount: 100000,
  refunded: 0,
  status: "succeeded",
  channel: "card",
  method: { type: "card", brand: "visa", last4: "4242" },
  createdAt: "2026-12-26T18:00:00Z",
  payoutStatus: "pending",
  availableOn: "2027-01-02",
  breakdown: split,
};

const offline = {
  ...payment,
  id: "44444444-4444-4444-8444-444444444444",
  channel: "offline",
  payoutStatus: "offline",
  invoiceNumber: "SQR-0004",
  amount: 2500,
};

function overview() {
  return {
    role: "owner",
    stableName: "Supreme Q Racing",
    settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
    merchant,
    balance: { available: 0, pending: 98983, gross: 103000, fees: 4017, refunds: 0, paidOut: 0 },
    invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 103000 },
    charges: { unbilled: 0, unbilledTotal: 0 },
    clients: 1,
    recentPayments: [],
  };
}

async function signedIn(
  page: Page,
  payouts: Record<string, unknown>,
  extra?: { payments?: unknown[]; invoice?: Record<string, unknown>; payoutPost?: { status: number; json: Record<string, unknown> } },
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview() });
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({ json: { merchant, suggested: { legalName: "Supreme Q Racing", statementName: "SUPREME Q", invoicePrefix: "SQR" }, processor: stripe } });
    }
    if (path === "/api/workspace/billing/payouts" && req.method() === "POST") {
      if (extra?.payoutPost) return route.fulfill({ status: extra.payoutPost.status, json: extra.payoutPost.json });
      return route.fulfill({ json: { payout: { status: "paid", amount_cents: 98983, arrives_on: "2027-01-04" } } });
    }
    if (path === "/api/workspace/billing/payouts") return route.fulfill({ json: payouts });
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: extra?.payments ?? [] } });
    if (path.startsWith("/api/workspace/billing/invoices/")) {
      return route.fulfill({
        json: {
          invoice: extra?.invoice ?? {
            id: payment.invoiceId,
            number: "SQR-0005",
            issuer: "stable",
            kind: "stable",
            status: "paid",
            stableId: stable,
            stableName: "Supreme Q Racing",
            from: { name: "Supreme Q Racing", email: "", phone: "" },
            billTo: { name: "Ann Client" },
            total: 100000,
            paid: 100000,
            due: 0,
            refunded: 0,
            payments: [{ ...payment, payoutStatus: "pending", availableOn: "2027-01-02", breakdown: split }],
            lines: [],
            test: false,
            livemode: true,
          },
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path.startsWith("/api/pay/")) {
      return route.fulfill({
        json: {
          invoice: extra?.invoice ?? {
            id: payment.invoiceId,
            number: "SQR-0005",
            issuer: "stable",
            kind: "stable",
            status: "paid",
            stableName: "Supreme Q Racing",
            from: { name: "Supreme Q Racing", email: "", phone: "" },
            billTo: { name: "Ann Client" },
            total: 100000,
            paid: 100000,
            due: 0,
            refunded: 0,
            payments: [{ ...payment, breakdown: split, payoutStatus: "pending" }],
            lines: [],
            test: false,
            livemode: true,
          },
          canPayOnline: true,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(artifacts, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${artifacts}/${name}.png`, fullPage: true });
}

const waitingPage = {
  balance: {
    available: 0,
    pending: 98983,
    gross: 103000,
    fees: 4017,
    refunds: 0,
    disputes: 0,
    paidOut: 0,
    test: false,
    availableOn: "2027-01-02",
    firstPayoutWaiting: true,
    processorBalanceKnown: true,
    breakdown: split,
  },
  payments: [payment, offline],
  payouts: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      amount: 98983,
      status: "failed",
      destination: { bankName: "JPMORGAN CHASE BANK, NA", last4: "0202" },
      arrivesOn: null,
      failureMessage: "There isn't enough available in the stable's Stripe balance yet.",
      createdAt: "2026-12-29T22:25:00.000Z",
      test: false,
      coveredKnown: false,
      payments: [],
      breakdown: null,
      netDeposit: 98983,
    },
  ],
};

test("first payout waiting shows the expected date, fee split, and hides offline payments", async ({ page }) => {
  await signedIn(page, waitingPage);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("heading", { name: "Payments and payouts" })).toBeVisible();
  await expect(page.getByText("Payouts go to Chase •••• 0202")).toBeVisible();
  await expect(page.locator(".bl-stat").filter({ hasText: "Available" }).getByText("$0.00")).toBeVisible();
  await expect(page.locator(".bl-stat").filter({ hasText: "On its way" }).getByText("$989.83")).toBeVisible();
  await expect(page.getByText("Expected Jan 2, 2027", { exact: true })).toBeVisible();
  await expect(page.getByText(/first payout usually takes about 7 days/i)).toBeVisible();
  await expect(page.getByText(/This wait happens once/i)).toBeVisible();
  await expect(page.getByText("$1,000.00").first()).toBeVisible();
  await expect(page.locator(".bl-payout-break")).toBeHidden();
  await expect(page.getByText("SQR-0005")).toBeVisible();
  await expect(page.getByText("SQR-0004")).toHaveCount(0);
  await expect(page.getByText("The bank refused the payout")).toHaveCount(0);
  await expect(page.getByText(/Stripe balance/)).toHaveCount(0);
  await expect(page.locator(".bl-ok")).toHaveCount(0);
  await expect(page.locator(".bl-payout-fail")).toContainText("This money isn't available to pay out yet");
  await expect(page.getByRole("button", { name: "Nothing to pay out" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pay out/ })).toHaveCount(0);
  await expect(page.locator("summary", { hasText: "All-time totals" })).toBeVisible();
  await expect(page.locator(".bl-payout-alltime .bl-payout-chevron")).toBeVisible();
  await expect(page.locator(".bl-payout-alltime")).not.toHaveAttribute("open", "");
  await shot(page, "barn-payouts-collapsed-1280");
  await shot(page, "barn-payouts-first-wait-1280");
  await page.getByRole("button", { name: /SQR-0005/ }).click();
  await expect(page.locator(".bl-payout-row .bl-payout-break")).toContainText("You get");
  await expect(page.locator(".bl-payout-row .bl-payout-break")).toContainText("$989.83");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bl-payout-row .bl-payout-break").evaluate((el) => el.scrollIntoView({ block: "center" }));
  mkdirSync(artifacts, { recursive: true });
  await page.screenshot({ path: `${artifacts}/barn-payouts-expanded-payment-390.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: /SQR-0005/ }).click();
  await page.locator("summary", { hasText: "All-time totals" }).click();
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("Invoice payments");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("+$30.00");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("Processing fee");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("-$40.17");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).not.toContainText("Stayblz fee");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("You get");
  await expect(page.getByText("$10.30 received")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "barn-payouts-first-wait-390");
  await page.getByText(/first payout usually takes about 7 days/i).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${artifacts}/barn-payouts-first-wait-390-timing.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test("a covered payout opens to the payments and net that reach the bank", async ({ page }) => {
  await signedIn(page, {
    ...waitingPage,
    balance: { ...waitingPage.balance, available: 0, pending: 0, paidOut: 98983, firstPayoutWaiting: false, availableOn: null },
    payments: [{ ...payment, payoutStatus: "paid_out", availableOn: null }],
    payouts: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        amount: 98983,
        status: "paid",
        destination: { bankName: "JPMORGAN CHASE BANK, NA", last4: "0202" },
        arrivesOn: "2027-01-04",
        failureMessage: null,
        createdAt: "2027-01-02T22:25:00.000Z",
        test: false,
        coveredKnown: true,
        netDeposit: 98983,
        breakdown: split,
        payments: [{ paymentId: payment.id, invoiceNumber: "SQR-0005", amount: 98983, breakdown: split }],
      },
    ],
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByText(/Card payments usually take about 2 business days/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Chase •••• 0202/ })).toBeVisible();
  await expect(page.getByText("JPMORGAN CHASE BANK")).toHaveCount(0);
  await page.getByRole("button", { name: /Chase •••• 0202/ }).click();
  await expect(page.getByRole("heading", { name: "Payments in this deposit" })).toBeVisible();
  await expect(page.locator(".bl-payout-covered")).toContainText("Ann Client");
  await expect(page.locator(".bl-payout-covered")).toContainText("$1,000.00");
  await expect(page.locator(".bl-payout-covered .bl-payout-break")).toBeVisible();
  await expect(page.locator(".bl-payout-covered")).toContainText("Card fee paid by client");
  await expect(page.locator(".bl-payout-covered")).toContainText("Processing fee");
  await expect(page.locator(".bl-payout-covered")).toContainText("Deposit");
  await expect(page.locator(".bl-payout-covered")).toContainText("$989.83");
  await expect(page.locator(".bl-payout-covered")).not.toContainText("Invoice payments");
  await expect(page.locator(".bl-payout-covered")).not.toContainText("Stayblz fee");
  await expect(page.locator(".bl-payout-covered")).not.toContainText("You get");
  await expect(page.getByText("Fee details")).toHaveCount(0);
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toBeHidden();
  await expect(page.getByText("SQR-0005").first()).toBeVisible();
  await shot(page, "barn-payouts-expanded-payout-1280");
  await shot(page, "barn-payouts-expanded-deposit-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "barn-payouts-expanded-deposit-390");
  await page.getByRole("heading", { name: "Payments in this deposit" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${artifacts}/barn-payouts-expanded-deposit-390-open.png` });
});

test("an older payouts payload still loads, and a missing date is not invented", async ({ page }) => {
  await signedIn(
    page,
    {
      balance: { available: 98983, pending: 0, gross: 103000, fees: 4017, refunds: 0, paidOut: 0 },
      payouts: [],
    },
    {
      payments: [
        { ...payment, breakdown: undefined, payoutStatus: undefined, availableOn: undefined, platformFee: undefined },
        offline,
      ],
    },
  );
  await page.goto("/workspace/billing/payouts");
  await expect(page.locator(".bl-stat").filter({ hasText: "Available" }).locator("strong")).toHaveText("$989.83");
  await expect(page.getByText("Expected")).toHaveCount(0);
  await expect(page.getByText(/Card payments usually take about 2 business days/)).toBeVisible();
  await page.locator("summary", { hasText: "All-time totals" }).click();
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).toContainText("Processing fee");
  await expect(page.locator(".bl-payout-alltime .bl-payout-break")).not.toContainText("Stayblz fee");
  await expect(page.getByText("SQR-0005")).toBeVisible();
  await expect(page.getByText("SQR-0004")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pay out $989.83" })).toBeEnabled();
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "barn-payouts-pay-out-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bl-payout-available").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${artifacts}/barn-payouts-pay-out-390.png` });
});

test("when Stripe cannot be read, Available is not shown as $0 and retry is offered", async ({ page }) => {
  await signedIn(page, {
    balance: { available: 0, pending: 98983, gross: 103000, fees: 4017, refunds: 0, paidOut: 0, processorBalanceKnown: false, availableOn: null, firstPayoutWaiting: null },
    payments: [{ ...payment, availableOn: null }],
    payouts: [],
  });
  await page.goto("/workspace/billing/payouts");
  await expect(page.locator(".bl-stat").filter({ hasText: "Available" }).getByText("Couldn't check right now")).toBeVisible();
  await expect(page.locator(".bl-stat").filter({ hasText: "Available" }).getByText("$0.00")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay out/ })).toHaveCount(0);
});

test("a ledger fallback still shows Available and Pay out when Stripe was not read", async ({ page }) => {
  await signedIn(page, {
    balance: {
      available: 98983,
      pending: 0,
      gross: 103000,
      fees: 4017,
      refunds: 0,
      paidOut: 0,
      processorBalanceKnown: false,
      processorBalanceFallback: true,
      availableOn: null,
      firstPayoutWaiting: null,
    },
    payments: [{ ...payment, payoutStatus: "available", availableOn: null }],
    payouts: [],
  });
  await page.goto("/workspace/billing/payouts");
  await expect(page.locator(".bl-stat").filter({ hasText: "Available" }).locator("strong")).toHaveText("$989.83");
  await expect(page.getByText("Couldn't check right now")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pay out $989.83" })).toBeEnabled();
  await expect(page.getByText("Dec 26, 2026")).toBeVisible();
});

test("payout_balance_unavailable stays a plain retry, and a failed payout is not success green", async ({ page }) => {
  await signedIn(
    page,
    {
      ...waitingPage,
      balance: { ...waitingPage.balance, available: 98983, pending: 0, firstPayoutWaiting: false, availableOn: null },
      payouts: [],
    },
    { payoutPost: { status: 503, json: { code: "payout_balance_unavailable", error: "We couldn't check the barn's Stripe balance. Try again in a minute. Nothing was paid out." } } },
  );
  await page.goto("/workspace/billing/payouts");
  await page.getByRole("button", { name: "Pay out $989.83" }).click();
  await page.getByRole("button", { name: "Pay out", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("couldn't check");
  await expect(page.locator(".bl-ok")).toHaveCount(0);
});

test("a paid invoice shows payout status and a payouts link, and the pay page does not", async ({ page }) => {
  await signedIn(page, waitingPage);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/workspace/billing/invoices/${payment.invoiceId}`);
  await expect(page.locator(".bl-invoice")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".bl-invoice")).toContainText("$1,000.00");
  await expect(page.locator(".bl-invoice-payments strong").first()).toHaveText("$1,000.00");
  await expect(page.getByText("Includes $30.00 card fee")).toHaveCount(0);
  await expect(page.locator(".bl-invoice-payments strong").first()).toBeVisible();
  await expect(page.locator(".bl-invoice-payments .bl-print-only").first()).toBeHidden();
  await expect(page.locator(".bl-invoice .bl-payout-break")).toHaveCount(0);
  await expect(page.getByText("Processing fee", { exact: true })).toHaveCount(0);
  await expect(page.getByText("On its way, expected Jan 2")).toBeVisible();
  await expect(page.getByRole("link", { name: "View payout details" })).toHaveAttribute("href", "/workspace/billing/payouts");
  await page.getByRole("button", { name: "Refund" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Refund up to $1,030.00");
  await expect(page.getByRole("alertdialog")).toContainText("The client was charged $1,030.00, including a $30.00 card fee on the $1,000.00 invoice. The money goes back to the client's card or bank in a few days. It comes out of your balance; the processing fee isn't returned. This can't be undone.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  mkdirSync(artifacts, { recursive: true });
  await page.locator(".bl-invoice-payments").screenshot({ path: `${artifacts}/barn-invoice-payout-line.png` });
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("link", { name: "View payout details" })).toBeHidden();
  await expect(page.locator(".bl-invoice-payments")).toContainText("$1,030.00");
  await expect(page.getByText("Card processing fee $30.00")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await page.route("**/api/pay/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/preview")) return route.fulfill({ json: { stableName: "Supreme Q Racing" } });
    return route.fulfill({
      json: {
        invoice: {
          id: payment.invoiceId,
          number: "SQR-0005",
          issuer: "stable",
          kind: "stable",
          status: "paid",
          stableName: "Supreme Q Racing",
          from: { name: "Supreme Q Racing", email: "", phone: "" },
          billTo: { name: "Ann Client" },
          total: 100000,
          paid: 100000,
          due: 0,
          refunded: 0,
          payments: [{ ...payment, breakdown: split, payoutStatus: "pending" }],
          lines: [],
          test: false,
        },
        canPayOnline: true,
      },
    });
  });
  await page.goto(`/pay/${"a".repeat(64)}`);
  await expect(page.locator(".bl-invoice")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Paid. Thank you.")).toBeVisible();
  await expect(page.locator(".bl-invoice-payments")).toContainText("$1,030.00");
  await expect(page.getByText("Card processing fee $30.00")).toBeVisible();
  await expect(page.locator(".bl-payout-break")).toHaveCount(0);
  await expect(page.getByText("You get")).toHaveCount(0);
  await expect(page.getByText("The barn gets")).toHaveCount(0);
  await expect(page.getByText("Stayblz fee")).toHaveCount(0);
  await expect(page.getByText("On its way")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View payout details" })).toHaveCount(0);
});

test("settings tells a barn when payouts usually arrive", async ({ page }) => {
  await signedIn(page, waitingPage);
  await page.goto("/workspace/billing/settings");
  await expect(page.getByText(/first payout usually takes about 7 days/i)).toBeVisible();
  await expect(page.getByText(/about 2 business days/i)).toBeVisible();
});
