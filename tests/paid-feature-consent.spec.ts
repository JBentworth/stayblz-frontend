import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD = { id: "m1", type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Ada", test: true };

const bank = {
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

const sms = {
  ...bank,
  featureKey: "sms",
  title: "Stayblz Texting",
  description: "Text from the barn. Stayblz bills each text segment.",
  priceSummary: "Stayblz Texting — $0.05 per text segment",
  priceCents: 5,
  billingUnit: "segment",
};

function install(page: Page, startWithMethod: boolean) {
  const state = { hasPaymentMethod: startWithMethod };
  return page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true, sms: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Supreme Q Racing",
        merchant: { stable_id: stable, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "SQ", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/clients") {
      return json({ clients: [{ id: "c1", name: "Eve Evans", email: "eve@example.test", phone: "8015550100", company: "", notes: "", archived: false }] });
    }
    if (path === "/api/workspace/billing/horses") return json({ horses: [{ id: "h1", name: "Golden Gate", owners: [], billedBps: 0 }] });
    if (path === "/api/workspace/billing/sms/usage") return json({ from: "+18015550199", priceCentsPerSegment: 5, month: { messages: 0, billedCents: 0 } });
    if (path === "/api/workspace/billing/feature-consents" && req.method() === "GET") {
      return json({ hasPaymentMethod: state.hasPaymentMethod, features: [bank, sms] });
    }
    if (path === "/api/workspace/billing/feature-consents" && req.method() === "POST") {
      const body = req.postDataJSON();
      expect(body.accepted).toBe(true);
      return json({ id: "consent-1", ...body, priceSummary: body.featureKey === "sms" ? sms.priceSummary : bank.priceSummary }, 201);
    }
    if (path === "/api/workspace/billing/bank/accounts") {
      return json({ categories: [], items: [], accounts: [], horses: [], loginRequired: false });
    }
    if (path === "/api/workspace/billing/bank/transactions") return json({ transactions: [] });
    if (path === "/api/workspace/billing/bank/profit") return json({ incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] });
    if (path === "/api/pay/processor") return json({ processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } });
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "test", live: false },
        profile: null,
        methods: state.hasPaymentMethod ? [CARD] : [],
        subscriptions: [],
        features: [],
        trialUsed: [],
        bills: [],
        autopay: [],
        billers: [],
        catalog: [],
      });
    }
    if (path === "/api/billing/methods" && req.method() === "POST") {
      state.hasPaymentMethod = true;
      return json({ method: CARD }, 201);
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

function methodsUrl(page: Page) {
  return new URL(page.url());
}

async function expectCleanMethodsUrl(page: Page, origin: string, feature: string) {
  await expect(page).toHaveURL(/\/billing\/methods\?/);
  const url = methodsUrl(page);
  expect(url.pathname).toBe("/billing/methods");
  expect(url.searchParams.get("returnTo")).toBe(origin);
  expect(url.searchParams.get("feature")).toBe(feature);
  expect(url.searchParams.get("returnTo") ?? "").not.toContain("/billing/methods");
  expect(decodeURIComponent(page.url())).not.toMatch(/returnTo=\/billing\/methods/);
}

async function openBankConsent(page: Page) {
  await page.goto("/workspace/billing");
  await page.getByRole("link", { name: "Bank & profitability" }).click();
  await expect(page.getByRole("heading", { name: "Bank & profitability" })).toBeVisible();
  await page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ }).click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" })).toBeVisible();
}

async function saveTestCard(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Add a payment method" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Card number").fill("4242424242424242");
  await dialog.getByLabel("Expiry").fill("1230");
  await dialog.getByLabel("Security code").fill("123");
  await dialog.getByLabel("Name on the card").fill("Ada Owner");
  await dialog.getByRole("button", { name: "Save card" }).click();
  await expect(dialog).toHaveCount(0);
}

test("the price approval names the Stayblz cost and stays on the screen at every width", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await install(page, true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openBankConsent(page);
  await expect(page.getByText("Stayblz Bank & Profit Linking — $9.00 per month per barn").first()).toBeVisible();
  const approveBox = page.getByRole("checkbox", { name: /I understand this feature costs/ });
  const approve = page.getByRole("button", { name: "Approve & continue" });
  await expect(approve).toBeDisabled();
  await approveBox.click();
  await expect(approve).toBeEnabled();
  for (const width of [1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await noOverflow(page);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/paid-feature-approval-1280.png", fullPage: true });
});

test("without a card, the approval sends the person to add one and back", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await install(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await openBankConsent(page);
  const add = page.getByRole("button", { name: "Add card or bank account" });
  await expect(add).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve & continue" })).toBeDisabled();
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/paid-feature-card-390.png", fullPage: true });
  await add.click();
  await expect(page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" })).toHaveCount(0);
  await expectCleanMethodsUrl(page, "/workspace/billing/bank", "bank_link");
  await expect(page.getByRole("dialog", { name: "Add a payment method" })).toBeVisible();
  await page.getByRole("dialog", { name: "Add a payment method" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/return to Stayblz Bank & Profit Linking/i)).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Barn Office" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/billing/methods?returnTo=%2Fworkspace%2Fbilling%2Fbank&feature=bank_link");
  await install(page, true);
  await page.reload();
  await expect(page.getByRole("link", { name: "Return to Stayblz Bank & Profit Linking" })).toBeVisible();
  await noOverflow(page);
});

test("no payment method: Add card or bank account never nests returnTo and opens the add form", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await install(page, false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openBankConsent(page);
  await page.getByRole("button", { name: "Add card or bank account" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" })).toHaveCount(0);
  await expectCleanMethodsUrl(page, "/workspace/billing/bank", "bank_link");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
  const addDialog = page.getByRole("dialog", { name: "Add a payment method" });
  await expect(addDialog).toBeVisible();
  await expect(addDialog.getByRole("heading", { name: /Add a card or bank account/ })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/paid-feature-add-method.png", fullPage: true });

  await addDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(addDialog).toHaveCount(0);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Add a payment method" })).toBeVisible();
  await saveTestCard(page);
  await expect(page.getByRole("link", { name: "Return to Stayblz Bank & Profit Linking" })).toBeVisible();
  await page.getByRole("link", { name: "Return to Stayblz Bank & Profit Linking" }).click();
  await expect(page).toHaveURL(/\/workspace\/billing\/bank/);
  await page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ }).click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  await expect(page.getByText("A card or bank account is already on file.")).toBeVisible();
  await page.getByRole("checkbox", { name: /I understand this feature costs/ }).click();
  await expect(page.getByRole("button", { name: "Approve & continue" })).toBeEnabled();
});

test("Stayblz Texting from a new invoice uses the same add-card flow without a returnTo loop", async ({ page }) => {
  await install(page, false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing/invoices/new");
  await page.getByLabel("Bill to").selectOption("c1");
  await page.getByRole("button", { name: "Send invoice by text" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Send invoice by text" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz Texting" })).toBeVisible();
  await expect(page.getByText("Stayblz Texting — $0.05 per text segment").first()).toBeVisible();
  await page.getByRole("button", { name: "Add card or bank account" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz Texting" })).toHaveCount(0);
  await expectCleanMethodsUrl(page, "/workspace/billing/invoices/new", "sms");
  await expect(page.getByRole("dialog", { name: "Add a payment method" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Barn Office" })).toBeVisible();
});

test("a nested billing methods returnTo is unwrapped and the add form stays reachable", async ({ page }) => {
  await install(page, false);
  const nested = `/billing/methods?returnTo=${encodeURIComponent(`/billing/methods?returnTo=${encodeURIComponent("/workspace/billing/bank")}&feature=bank_link`)}&feature=bank_link`;
  await page.goto(nested);
  await expect(page).toHaveURL(/returnTo=%2Fworkspace%2Fbilling%2Fbank/);
  await expectCleanMethodsUrl(page, "/workspace/billing/bank", "bank_link");
  await expect(page.getByRole("heading", { name: "Cards and bank accounts" })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Add a payment method" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Stayblz Bank & Profit Linking" })).toHaveCount(0);
});
