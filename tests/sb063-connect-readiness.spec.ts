import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const supreme = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const lg = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };
const artifacts = "/opt/cursor/artifacts";

const fees = { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } };

function merchant(stable: string, over: Record<string, unknown> = {}) {
  return {
    stable_id: stable,
    status: "active",
    charges_enabled: true,
    payouts_enabled: true,
    legal_name: "Supreme Q Racing LLC",
    business_type: "company",
    email: "office@supreme.test",
    phone: "",
    statement_name: "SUPREME Q",
    payout: { bankName: "Barn Bank", last4: "6789" },
    invoice_prefix: "SQ",
    next_number: 8,
    terms_days: 15,
    default_memo: "",
    accept_card: true,
    accept_bank: true,
    test: false,
    ...over,
  };
}

function overview(stableName: string, merchantRow: Record<string, unknown> | null) {
  return {
    role: "owner",
    stableName,
    settings: { mode: "live", payoutDelayDays: 2, fees },
    merchant: merchantRow,
    balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
    invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
    charges: { unbilled: 0, unbilledTotal: 0 },
    clients: 1,
    recentPayments: [],
  };
}

async function signedIn(
  page: Page,
  {
    stableId = supreme,
    stableName = "Supreme Q Racing",
    merchant: merchantRow = merchant(supreme),
    setupStatus = 200,
    stables = [{ id: supreme, name: "Supreme Q Racing", role: "owner" }],
    onInvoicePost,
  }: {
    stableId?: string;
    stableName?: string;
    merchant?: Record<string, unknown> | null;
    setupStatus?: number;
    stables?: { id: string; name: string; role: string }[];
    onInvoicePost?: (route: Route) => Promise<void> | void;
  } = {},
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const headerStable = req.headers()["x-stayblz-stable"] ?? "";
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") {
      if (headerStable === lg) {
        return route.fulfill({
          json: overview("LG Racing", merchant(lg, { legal_name: "LG Racing LLC", statement_name: "LG RACING", status: "pending", charges_enabled: false, payouts_enabled: false, payout: {} })),
        });
      }
      return route.fulfill({ json: overview(stableName, merchantRow) });
    }
    if (path === "/api/workspace/billing/setup") {
      if (setupStatus !== 200) return route.fulfill({ status: setupStatus, json: { error: "Setup status is unavailable." } });
      const row = headerStable === lg ? merchant(lg, { legal_name: "LG Racing LLC", statement_name: "LG RACING", status: "pending", charges_enabled: false, payouts_enabled: false, payout: {} }) : merchantRow;
      return route.fulfill({
        json: {
          merchant: row,
          suggested: { legalName: stableName, statementName: "SUPREME Q", invoicePrefix: "SQ" },
          processor: stripe,
        },
      });
    }
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: "c1", name: "Eve Evans", email: "eve@example.test", phone: "", company: "", notes: "", archived: false }] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/invoices" && req.method() === "POST") {
      if (onInvoicePost) return onInvoicePost(route);
      return route.fulfill({ status: 201, json: { invoice: { id: "i1", status: "draft" } } });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path.startsWith("/api/workspace/billing/invoices/")) {
      return route.fulfill({ json: { invoice: { id: "i1111111-1111-4111-8111-111111111111", status: "draft", number: null, billTo: { name: "Eve Evans" }, total: 1000, due: 1000, paid: 0, lines: [], payments: [], allowCard: false, allowBank: false, memo: "", taxRateBps: 0 } } });
    }
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    if (path === "/api/workspace/billing/charges") return route.fulfill({ json: { charges: [] } });
    if (path === "/api/workspace/billing/payouts") return route.fulfill({ json: { balance: overview(stableName, merchantRow).balance, payouts: [] } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(artifacts, { recursive: true });
  await page.screenshot({ path: `${artifacts}/${name}.png`, fullPage: true });
}

async function openSetupChecklist(page: Page) {
  const details = page.locator("details").filter({ hasText: "Setup checklist" });
  await details.waitFor();
  if (!(await details.evaluate((node) => (node as HTMLDetailsElement).open))) {
    await details.locator("summary").click();
  }
  await expect(details).toHaveJSProperty("open", true);
}

test("overview and payouts show Connected and payouts enabled", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  await expect(page.getByRole("heading", { name: "Payments and payouts" })).toBeVisible();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible();
  await expect(page.getByText("Payouts go to Barn Bank •••• 6789")).toBeVisible();
  await shot(page, "sb063-overview-connected-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "sb063-overview-connected-390");
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("heading", { name: "Payments and payouts" })).toBeVisible();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible();
  await shot(page, "sb063-payouts-connected-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "sb063-payouts-connected-1280");
});

test("overview and payouts show pending verification with Finish onboarding", async ({ page }) => {
  await signedIn(page, { merchant: merchant(supreme, { status: "pending", charges_enabled: false, payouts_enabled: false, payout: {}, requirements: ["Add a bank account"] }) });
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  await expect(page.getByText("Setup incomplete or pending verification")).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish onboarding" })).toBeVisible();
  await expect(page.getByText("Add a bank account")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "sb063-overview-pending-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "sb063-overview-pending-390");
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("heading", { name: "Payments and payouts" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Setup incomplete or pending verification")).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish onboarding" })).toBeVisible();
  await shot(page, "sb063-payouts-pending-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "sb063-payouts-pending-1280");
});

test("overview and payouts show Not connected with Connect Stripe", async ({ page }) => {
  await signedIn(page, { merchant: null });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  await expect(page.getByText("Not connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect Stripe" })).toHaveAttribute("href", "/workspace/billing/settings");
  await shot(page, "sb063-overview-disconnected-1280");
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("heading", { name: "Payments and payouts" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Not connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect Stripe" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "sb063-payouts-disconnected-390");
});

test("a failed setup status read falls back or stays honest", async ({ page }) => {
  await signedIn(page, { setupStatus: 503, merchant: merchant(supreme) });
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible();
  await expect(page.getByText(/billing overview for this barn/)).toBeVisible();

  await signedIn(page, { setupStatus: 503, merchant: null });
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ status: 503, json: { error: "Books unavailable." } }));
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  const card = page.locator(".bl-connect");
  await expect(card.getByText("Status unavailable")).toBeVisible();
  await expect(card.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Connected & payouts enabled")).toHaveCount(0);
});

test("switching barns does not reuse the other barn's Connect status", async ({ page }) => {
  await signedIn(page, {
    stables: [
      { id: supreme, name: "Supreme Q Racing", role: "owner" },
      { id: lg, name: "LG Racing", role: "owner" },
    ],
  });
  await page.goto("/workspace/billing");
  await openSetupChecklist(page);
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible();
  await page.getByRole("button", { name: "Current context, Supreme Q Racing" }).click();
  await page.getByRole("option", { name: "LG Racing" }).click();
  await openSetupChecklist(page);
  await expect(page.getByText("Setup incomplete or pending verification")).toBeVisible();
  await expect(page.getByText("Connected & payouts enabled")).toHaveCount(0);
});

test("Save draft stays disabled while the invoice create request is in flight", async ({ page }) => {
  let posts = 0;
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, {
    onInvoicePost: async (route) => {
      posts += 1;
      await held;
      await route.fulfill({ status: 201, json: { invoice: { id: "i1111111-1111-4111-8111-111111111111", status: "draft", number: null, billTo: { name: "Eve Evans" }, total: 1000, due: 1000, paid: 0, lines: [], payments: [] } } });
    },
  });
  await page.goto("/workspace/billing/invoices/new");
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Eve Evans" }).click();
  await page.getByLabel("Description").fill("Day rate");
  await page.getByLabel("Price ($)").fill("10.00");
  const save = page.getByRole("button", { name: "Save draft" });
  await save.click();
  await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await page.getByRole("button", { name: "Saving…" }).click({ force: true });
  expect(posts).toBe(1);
  release();
  await expect(page).toHaveURL(/\/workspace\/billing\/invoices\/i1111111-1111-4111-8111-111111111111$/);
});
