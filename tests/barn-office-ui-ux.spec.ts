import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };
const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };

const bankFeature = {
  featureKey: "bank_link",
  title: "Stayblz Bank & Profit Linking",
  description: "Link the barn's bank and read profit. Stayblz bills the barn each month.",
  priceSummary: "Stayblz Bank & Profit Linking — $9.00 per month per barn",
  priceCents: 900,
  billingUnit: "monthly",
  termsVersion: "2026-12-17",
  approved: false,
  acceptedAt: null,
  acceptedByUserId: null,
};

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: stable, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing LLC", business_type: "company", email: "office@supreme.test", phone: "", statement_name: "SUPREME Q", payout: { last4: "6789" }, invoice_prefix: "SQ", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 180000, overdue: 1, overdueTotal: 180000, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

async function signedIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true, sms: true, barnAssistant: true, quickbooksImport: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/pay/processor") return json({ processor: stripe });
    if (path === "/api/workspace/billing/overview") return json(overview);
    if (path === "/api/workspace/billing/setup") {
      return json({ merchant: overview.merchant, suggested: { legalName: "Supreme Q Racing", statementName: "SUPREME Q", invoicePrefix: "SQ" }, processor: stripe });
    }
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: "c1", name: "Ada Owner", email: "ada@example.test", phone: "", company: "", notes: "", archived: false }] });
    if (path === "/api/workspace/billing/horses") return json({ horses: [{ id: "h1", name: "Golden Gate", owners: [], billedBps: 0 }] });
    if (path === "/api/workspace/billing/invoices") return json({ invoices: [] });
    if (path === "/api/workspace/billing/payments") return json({ payments: [] });
    if (path === "/api/workspace/billing/charges") return json({ charges: [] });
    if (path === "/api/workspace/billing/payouts") return json({ balance: overview.balance, payouts: [] });
    if (path === "/api/workspace/billing/day-rates") {
      return json({
        explanation: "The day rate is $95.00. Laid-up days bill $40.00.",
        rates: { day_rate_cents: 9500, layup_rate_cents: 4000 },
      });
    }
    if (path === "/api/workspace/billing/late-fees") return json({ explanation: "Late fee: $25.00 after 5 grace days." });
    if (path === "/api/workspace/billing/feature-consents") return json({ hasPaymentMethod: false, features: [bankFeature] });
    if (path === "/api/workspace/billing/bank/accounts") return json({ categories: [], items: [], accounts: [], horses: [], loginRequired: false });
    if (path === "/api/workspace/billing/bank/transactions") return json({ transactions: [] });
    if (path === "/api/workspace/billing/bank/profit") return json({ incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] });
    if (path === "/api/workspace/billing/quickbooks/status") return json({ onlineConfigured: true });
    if (path === "/api/workspace/billing/assistant") {
      return json({
        name: "Anna",
        welcome: "Hi, I'm Anna.",
        suggestedPrompts: ["Who owes me money?"],
        checklist: { steps: [], done: 0, total: 0 },
        offer: { monthlyCents: 4900, yearlyCents: 49000, foundingMonthlyCents: 2900, foundingMonths: 3, plusMonthlyCents: 7900, monthlySummary: "$49.00 per month per barn", yearlySummary: "$490.00 per year per barn", foundingSummary: "$29.00 per month for 3 months", plusSummary: "$79.00 per month per barn" },
      });
    }
    if (path === "/api/billing/overview") {
      return json({ settings: { mode: "test", enforcePaywalls: false }, provider: { name: "test", live: false }, profile: null, methods: [], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    return json({});
  });
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

function boxesOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function assertPaidFeatureLayout(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" });
  const check = dialog.getByRole("checkbox", { name: /I understand this feature costs/ });
  const label = check.locator(".paidf-check-label");
  const notNow = dialog.getByRole("button", { name: "Not now" });
  const approve = dialog.getByRole("button", { name: "Approve & continue" });
  await expect(dialog).toBeVisible();
  await expect(check).toBeVisible();
  await expect(label).toBeVisible();
  await approve.scrollIntoViewIfNeeded();
  const dialogBox = await dialog.boundingBox();
  const checkBox = await check.boundingBox();
  const labelBox = await label.boundingBox();
  const notNowBox = await notNow.boundingBox();
  const approveBox = await approve.boundingBox();
  expect(dialogBox && checkBox && labelBox && notNowBox && approveBox).toBeTruthy();
  expect(checkBox!.width).toBeGreaterThan(180);
  expect(labelBox!.width).toBeGreaterThan(140);
  expect(labelBox!.height).toBeLessThan(160);
  expect(boxesOverlap(checkBox!, notNowBox!)).toBe(false);
  expect(boxesOverlap(checkBox!, approveBox!)).toBe(false);
  expect(boxesOverlap(labelBox!, notNowBox!)).toBe(false);
  expect(checkBox!.x).toBeGreaterThanOrEqual(dialogBox!.x - 1);
  expect(checkBox!.x + checkBox!.width).toBeLessThanOrEqual(dialogBox!.x + dialogBox!.width + 1);
  expect(notNowBox!.y).toBeGreaterThanOrEqual(checkBox!.y + checkBox!.height - 1);
  await expect(label).toContainText("I understand this feature costs");
  await expect(label).toContainText("This approval is saved to my account record.");
}

test("Bank and Profit Linking approval keeps the checkbox, label, and buttons apart", async ({ page }) => {
  await signedIn(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto("/workspace/billing/bank");
    await page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ }).click();
    await page.getByRole("button", { name: "Link your bank" }).click();
    await assertPaidFeatureLayout(page);
    expect(await overflow(page), `bank approval at ${width}`).toBeLessThanOrEqual(1);
    await page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" }).getByRole("button", { name: "Not now" }).click();
  }
});

test("day rates card uses billing fields and treats the barn rate as the default", async ({ page }) => {
  await signedIn(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/workspace/billing");
    await page.getByText("Setup checklist", { exact: true }).click();
    const card = page.locator(".barn-extras");
    await expect(card.getByRole("heading", { name: "Day rates, bills, and late fees" })).toBeVisible();
    await expect(page.getByLabel("Default day rate ($)")).toHaveValue("95");
    await expect(page.getByLabel("Lay-up day rate ($)")).toHaveValue("40");
    await expect(page.getByRole("heading", { name: "Other day rates" })).toBeVisible();
    await expect(page.getByText(/service, horse, or owner/i).first()).toBeVisible();
    const dayRate = page.getByLabel("Default day rate ($)");
    const bill = page.getByLabel("Vet, farrier, or shipping bill");
    const save = page.getByRole("button", { name: "Save default rates" });
    const dayBox = await dayRate.boundingBox();
    const billBox = await bill.boundingBox();
    const saveBox = await save.boundingBox();
    expect(dayBox!.height).toBeGreaterThanOrEqual(40);
    expect(billBox!.height).toBeGreaterThanOrEqual(72);
    expect(saveBox!.height).toBeGreaterThanOrEqual(40);
    expect(boxesOverlap(dayBox!, saveBox!)).toBe(false);
    expect(await overflow(page), `overview extras at ${width}`).toBeLessThanOrEqual(1);
  }
});

test("QuickBooks card keeps Connect and Upload on a spaced action row", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByText("Setup checklist", { exact: true }).click();
  const card = page.locator(".qb-import");
  await expect(card.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible();
  const connect = card.getByRole("button", { name: "Connect QuickBooks Online" });
  const upload = card.getByText("Upload file");
  await expect(connect).toBeVisible();
  await expect(upload).toBeVisible();
  const connectBox = await connect.boundingBox();
  const uploadBox = await upload.boundingBox();
  expect(connectBox!.height).toBeGreaterThanOrEqual(40);
  expect(uploadBox!.height).toBeGreaterThanOrEqual(40);
  expect(Math.abs(connectBox!.y - uploadBox!.y)).toBeLessThan(8);
});

test("Barn Office tabs, statements, and Ask Anna stay usable at 390 and 1280", async ({ page }) => {
  await signedIn(page);
  const paths = [
    "/workspace",
    "/workspace/billing",
    "/workspace/billing/clients",
    "/workspace/billing/invoices",
    "/workspace/billing/charges",
    "/workspace/billing/payouts",
    "/workspace/billing/settings",
    "/workspace/billing/bank",
    "/workspace/billing/statements",
  ];
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("h1, h2").first()).toBeVisible();
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(1);
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByText("Setup checklist", { exact: true }).click();
  await page.getByRole("link", { name: "Owner statements" }).click();
  await expect(page.getByRole("heading", { name: "Owner statements", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Golden Gate" })).toBeVisible();

  await page.goto("/workspace/billing/bank");
  await expect(page.getByRole("button", { name: "All categories" })).toBeVisible();

  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  const ask = page.getByLabel("Ask Anna");
  await expect(ask).toBeVisible();
  const askBox = await ask.boundingBox();
  expect(askBox!.height).toBeGreaterThanOrEqual(40);
});
