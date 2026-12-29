import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };

const overview = (merchant: Record<string, unknown> | null = null) => ({
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 0,
  recentPayments: [],
});

async function signedIn(
  page: Page,
  {
    merchant = null,
    clients = [],
    horses = [],
    bankLink = false,
    setupMerchant = merchant,
  }: {
    merchant?: Record<string, unknown> | null;
    clients?: Record<string, unknown>[];
    horses?: Record<string, unknown>[];
    bankLink?: boolean;
    setupMerchant?: Record<string, unknown> | null;
  } = {},
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: { bankLink } });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview(merchant) });
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({
        json: {
          merchant: setupMerchant,
          suggested: { legalName: "Bishop Racing", statementName: "BISHOP RACING", invoicePrefix: "BR" },
          processor: stripe,
        },
      });
    }
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses } });
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    if (path === "/api/workspace/billing/charges") return route.fulfill({ json: { charges: [] } });
    if (path === "/api/workspace/billing/payouts") return route.fulfill({ json: { balance: overview().balance, payouts: [] } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test("settings: payout copy matches Set up payments, then Finish setup after the barn starts", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set up payments" })).toBeVisible();
  await expect(page.getByText("Finish setup above")).toHaveCount(0);
  await expect(page.getByText(/after you choose Set up payments/)).toBeVisible();
  await expect(page.getByText("Clients can't pay online yet")).toBeVisible();
  await expect(page.getByText(/These choices apply after payments are switched on/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up payments" })).toHaveCount(0);
});

test("settings: after setup starts, payout copy names Finish setup with Stripe", async ({ page }) => {
  await signedIn(page, {
    merchant: { stable_id: stable, status: "pending", charges_enabled: false, legal_name: "Bishop Racing LLC", business_type: "company", email: "office@bishop.test", phone: "", statement_name: "BISHOP", payout: {}, invoice_prefix: "BR", next_number: 1, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("button", { name: "Finish setup with Stripe" })).toBeVisible();
  await expect(page.getByText(/Use Finish setup with Stripe above/)).toBeVisible();
});

test("new invoice: cards and bank stay off until payments are set up, with a path to setup", async ({ page }) => {
  await signedIn(page, { clients: [{ id: "c1", name: "Eve Evans", email: "eve@example.test", phone: "", company: "", notes: "", archived: false }] });
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
  await expect(page.getByText("Clients can't pay online yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up payments" })).toHaveAttribute("href", "/workspace/billing/settings");
  await expect(page.getByLabel("Accept cards")).not.toBeChecked();
  await expect(page.getByLabel("Accept bank transfer (lowest fee)")).not.toBeChecked();
  await expect(page.getByText("No horses in this barn yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add a horse" })).toHaveAttribute("href", "/inventory?new=1");
});

test("new invoice: empty client list offers one New client control", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByText("No clients yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a client" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open Clients" })).toHaveCount(0);
  await page.getByRole("button", { name: "New client" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("clients: empty states open Add client and Inventory add-horse", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/clients");
  await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a client" })).toBeVisible();
  await page.getByRole("button", { name: "Add a client" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("link", { name: "Add a horse in Inventory" })).toHaveAttribute("href", "/inventory?new=1");
});

test("overview: bank linking off explains why, and does not offer a bank connect dead end", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn billing", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bank accounts & cash flow" })).toBeVisible();
  await expect(page.getByText(/Stayblz Bank & Profit Linking reads this barn's balances/)).toBeVisible();
  await expect(page.getByText(/this barn cannot switch it on from here/)).toBeVisible();
  await expect(page.getByText("Connect a bank")).toHaveCount(0);
  await expect(page.getByText(/connect a bank/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Set up payments" }).first()).toHaveAttribute("href", "/workspace/billing/settings");
  await expect(page.getByText("Clients can't pay online yet")).toBeVisible();
});

test("nested Barn office pages do not repeat the Barn office title under the Back chip", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signedIn(page);
  await page.goto("/workspace/billing/settings");
  await expect(page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await expect(page.locator(".gx-pagebar")).not.toContainText("Barn office");
  await expect(page.locator(".gx-pagebar")).not.toContainText("Workspace overview");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Barn billing", level: 1 })).toHaveCount(0);
  await page.goto("/workspace/billing");
  await expect(page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await page.goto("/workspace/billing/payouts");
  await expect(page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true })).toBeVisible();
});

test("payouts: Stripe setup wording replaces Add a payout bank", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("link", { name: "Set up payments" })).toHaveAttribute("href", "/workspace/billing/settings");
  await expect(page.getByText("Add a payout bank")).toHaveCount(0);

  await signedIn(page, {
    merchant: { stable_id: stable, status: "pending", charges_enabled: false, legal_name: "Bishop Racing LLC", business_type: "company", email: "office@bishop.test", phone: "", statement_name: "BISHOP", payout: {}, invoice_prefix: "BR", next_number: 1, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  });
  await page.goto("/workspace/billing/payouts");
  await expect(page.getByRole("button", { name: "Finish setup with Stripe" })).toBeVisible();
});

test("new invoice and add charge point to Clients when there is no client yet", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("button", { name: "New client" })).toBeVisible();
  await page.goto("/workspace/billing/charges");
  await page.getByRole("button", { name: "Add charge" }).click();
  await page.getByRole("radio", { name: "One client" }).click();
  await expect(page.getByRole("link", { name: "Add a client" })).toHaveAttribute("href", "/workspace/billing/clients");
});

test("settings: statement name is trimmed and Stripe setup errors stay on the form", async ({ page }) => {
  let saved: Record<string, unknown> | null = null;
  await signedIn(page);
  await page.route("**/api/workspace/billing/setup", async (route) => {
    if (route.request().method() === "PUT") {
      saved = route.request().postDataJSON();
      return route.fulfill({ status: 400, json: { error: "Stripe refused these payment settings. Check the business details and try again.", code: "stripe_setup_invalid", field: "statementName" } });
    }
    return route.fulfill({
      json: { merchant: null, suggested: { legalName: "Bishop Racing", statementName: "BISHOP RACING", invoicePrefix: "BR" }, processor: stripe },
    });
  });
  await page.goto("/workspace/billing/settings");
  await page.getByLabel("Name on card statements (up to 22 characters)").fill("  bishop  ");
  await page.getByLabel("Name on card statements (up to 22 characters)").blur();
  await expect(page.getByLabel("Name on card statements (up to 22 characters)")).toHaveValue("BISHOP");
  await page.getByLabel(/Email on invoices/).fill("office@bishop.test");
  await page.getByRole("checkbox", { name: /I'm allowed to take payments/ }).check();
  await page.getByRole("button", { name: "Set up payments" }).click();
  await expect(page.getByRole("alert")).toHaveText("Stripe refused these payment settings. Check the business details and try again.");
  await expect(page.getByLabel("Name on card statements (up to 22 characters)")).toHaveAttribute("aria-invalid", "true");
  expect(saved).toMatchObject({ statementName: "BISHOP" });
});

test("Barn office UX pages fit 390, 1280, and 1440 without sideways overflow", async ({ page }) => {
  await signedIn(page);
  for (const width of [390, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of ["/workspace/billing", "/workspace/billing/settings", "/workspace/billing/clients", "/workspace/billing/invoices/new"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
