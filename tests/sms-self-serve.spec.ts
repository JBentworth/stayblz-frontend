import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Barn texting switch, settings, and invoice send. Every API is mocked.

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const ARTIFACTS = "/opt/cursor/artifacts";
const COPY = "Turn on texting, $5/month plus per-text charges. Texts go out from Stayblz numbers with your barn's name, and replies come to your inbox.";

const invoice = {
  id: ID,
  number: "SQR-0006",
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
  lines: [{ id: "l1", category: "board", description: "Board", quantity: 1, unit: 68000, shareBps: null, taxable: false, amount: 68000, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
  events: [],
  test: false,
  livemode: true,
};

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Bank", last4: "6789" }, invoice_prefix: "SQR", next_number: 7, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 68000, overdue: 1, overdueTotal: 68000, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

type Status = {
  smsSelfServeNumbers: boolean;
  mode: string;
  hasNumber: boolean;
  from: string | null;
  status: string;
  monthlyFeeCents: number;
  priceCentsPerSegment: number;
  hasPaymentMethod: boolean;
  hasConsent: boolean;
  missing: string[];
  canProvision: boolean;
  canRelease: boolean;
  enforcePaywalls: boolean;
  termsVersion: string;
  priceSummary: string | null;
  billingMethodsPath: string;
};

const statusOf = (over: Partial<Status> = {}): Status => ({
  smsSelfServeNumbers: true,
  mode: "pool",
  hasNumber: false,
  from: null,
  status: "none",
  monthlyFeeCents: 500,
  priceCentsPerSegment: 5,
  hasPaymentMethod: true,
  hasConsent: false,
  missing: ["consent"],
  canProvision: true,
  canRelease: false,
  enforcePaywalls: false,
  termsVersion: "2026-12-17",
  priceSummary: "Stayblz Texting — $0.05 per text segment",
  billingMethodsPath: "/billing/methods",
  ...over,
});

const onStatus = () => statusOf({ hasNumber: true, from: null, status: "active", hasConsent: true, missing: [], canProvision: false, canRelease: true });

async function mockBarn(page: Page, { role = "owner", status, sendError, dueOn }: { role?: string; status: Status; sendError?: { status: number; code: string; error: string }; dueOn?: string }) {
  const state = { status: { ...status }, posts: [] as unknown[] };
  await page.unroute("**/api/**");
  await page.evaluate(() => {
    for (const store of [sessionStorage, localStorage]) {
      for (const key of Object.keys(store)) {
        if (key.startsWith("stayblz.shell.") || key.startsWith("stayblz.stables.")) store.removeItem(key);
      }
    }
  }).catch(() => undefined);
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { sms: true, smsSelfServeNumbers: true } });
    if (path === "/api/workspace/billing/sms/number/status" && req.method() === "GET") return route.fulfill({ json: state.status });
    if (path === "/api/workspace/billing/sms/number" && req.method() === "POST") {
      state.posts.push(req.postDataJSON?.() ?? {});
      state.status = onStatus();
      return route.fulfill({ status: 201, json: { mode: "pool", from: null, alreadyAssigned: false, monthlyFeeCents: 500, status: "active" } });
    }
    if (path === "/api/workspace/billing/sms/number" && req.method() === "DELETE") {
      state.status = statusOf();
      return route.fulfill({ json: { released: true, from: null, status: "none", mode: "pool" } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}/sms` && req.method() === "POST") {
      if (sendError) return route.fulfill({ status: sendError.status, json: { error: sendError.error, code: sendError.code } });
      return route.fulfill({ json: { sent: true } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: dueOn ? { ...invoice, dueOn } : invoice } });
    if (path === `/api/workspace/billing/clients/${CLIENT}/sms`) return route.fulfill({ json: { phone: "801-555-0144", optedOut: false, from: null, priceCentsPerSegment: 5, month: null, messages: [] } });
    if (path === "/api/workspace/billing/sms/usage") return route.fulfill({ json: { sms: true, from: null, priceCentsPerSegment: 5, month: { messages: 0, segments: 0, billedCents: 0 } } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: { ...overview, role } });
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({
        json: {
          merchant: overview.merchant,
          suggested: { legalName: "Supreme Q Racing", statementName: "SUPREME", invoicePrefix: "SQR" },
        },
      });
    }
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Supreme Q Racing", role }] } });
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
  return state;
}

async function shot(page: Page, name: string) {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true, animations: "disabled" });
}

const none: Status = statusOf();

test("owner sees the texting switch instead of the bare missing-number error", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockBarn(page, { status: none });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.getByRole("heading", { name: "Turn on texting" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(COPY)).toBeVisible();
  await expect(page.getByRole("switch", { name: "Turn on texting" })).toBeVisible();
  await expect(page.getByLabel("Area code (optional)")).toHaveCount(0);
  await expect(page.getByText("No dedicated texting number is assigned to this barn yet.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send invoice by text" })).toHaveCount(0);
});

test("manager sees that the owner needs to turn texting on", async ({ page }) => {
  await mockBarn(page, { role: "manager", status: none });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.getByText("The owner needs to turn on texting.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("switch", { name: "Turn on texting" })).toHaveCount(0);
});

test("a missing card sends the owner to add one and come back", async ({ page }) => {
  await mockBarn(page, { status: statusOf({ hasPaymentMethod: false, missing: ["payment_method", "consent"] }) });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  const add = page.getByRole("link", { name: "Add a card" });
  await expect(add).toBeVisible({ timeout: 30_000 });
  await expect(add).toHaveAttribute("href", /\/billing\/methods\?/);
  await expect(add).toHaveAttribute("href", /returnTo=/);
});

test("turning texting on hides the invoice card and enables Send invoice by text", async ({ page }) => {
  const state = await mockBarn(page, { status: none });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.getByRole("switch", { name: "Turn on texting" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("switch", { name: "Turn on texting" }).click();
  await expect(page.getByRole("heading", { name: "Turn on texting" })).toHaveCount(0);
  await expect(page.getByText("Texting is on.")).toBeVisible();
  await expect(page.getByText("(801) 555-0199")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send reminder by text" })).toBeVisible();
  expect(state.posts[0]).toMatchObject({ accepted: true, termsVersion: "2026-12-17" });
  expect(state.posts[0]).not.toHaveProperty("areaCode");
});

test("a pool exhaustion error shows friendly text", async ({ page }) => {
  await mockBarn(page, { status: none });
  await page.route("**/api/workspace/billing/sms/number", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    return route.fulfill({ status: 409, json: { error: "SMS_POOL_EXHAUSTED", code: "SMS_POOL_EXHAUSTED" } });
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("switch", { name: "Turn on texting" }).click();
  await expect(page.getByRole("alert")).toContainText("Stayblz has no free texting number for this client right now. Try again later.");
  await expect(page.getByText("SMS_POOL_EXHAUSTED")).toHaveCount(0);
});

test("a pool exhaustion send error shows friendly text, not the raw code", async ({ page }) => {
  await mockBarn(page, {
    status: onStatus(),
    sendError: { status: 409, code: "SMS_POOL_EXHAUSTED", error: "SMS_POOL_EXHAUSTED" },
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Send reminder by text" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Send reminder" }).click();
  await expect(page.getByRole("alert")).toContainText("Stayblz has no free texting number for this client right now. Try again later.");
  await expect(page.getByText("SMS_POOL_EXHAUSTED")).toHaveCount(0);
});

test("at 390 the invoice text button stays on one line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarn(page, { status: onStatus(), dueOn: "2099-12-15" });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  const button = page.getByRole("button", { name: "Send invoice by text" });
  await expect(button).toBeVisible({ timeout: 30_000 });
  const label = button.locator(".bl-text-send-narrow");
  await expect(label).toBeVisible();
  await expect(label).toHaveText("Text invoice");
  const lines = await label.evaluate((el) => {
    const style = getComputedStyle(el);
    const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
    return el.getBoundingClientRect().height / line;
  });
  expect(lines).toBeLessThan(1.6);
  await shot(page, "invoice-text-button-390-light");
});

test("a missing payment method on send still shows the add-payment link", async ({ page }) => {
  await mockBarn(page, {
    status: onStatus(),
    sendError: { status: 402, code: "PAYMENT_METHOD_REQUIRED", error: "Add a card or bank account on file before sending a text." },
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Send reminder by text" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Send reminder" }).click();
  await expect(page.getByRole("link", { name: "Add a payment method" })).toBeVisible({ timeout: 30_000 });
});

test("settings shows the switch, and no barn number", async ({ page }) => {
  await mockBarn(page, { status: onStatus() });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: "Texting" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("switch", { name: "Turn on texting" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(COPY)).toBeVisible();
  await expect(page.getByText("(801) 555-0199")).toHaveCount(0);
  await page.getByRole("switch", { name: "Turn on texting" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Turn off texting?");
  await page.getByRole("alertdialog").getByRole("button", { name: "Turn off texting" }).click();
  await expect(page.getByRole("heading", { name: "Turn on texting" })).toBeVisible();
});

test("invoice success and error banners share the same banner style", async ({ page }) => {
  await mockBarn(page, { status: onStatus() });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Copy pay link" }).click();
  const banner = page.locator(".bl-invoice-banner.is-ok");
  await expect(banner).toBeVisible({ timeout: 30_000 });
  const look = await banner.evaluate((el) => {
    const style = getComputedStyle(el);
    return { radius: style.borderRadius, pad: style.paddingTop };
  });
  expect(look.radius).not.toBe("0px");
  expect(Number.parseFloat(look.pad)).toBeGreaterThan(8);
});

test("screenshots of the texting switch and invoice send", async ({ page }) => {
  test.setTimeout(300_000);
  const widths = [390, 768, 1280, 1440] as const;
  const themes = ["light", "dark"] as const;
  for (const theme of themes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);

      await mockBarn(page, { status: none });
      await page.goto(`/workspace/billing/invoices/${ID}`);
      await expect(page.getByRole("switch", { name: "Turn on texting" })).toBeVisible({ timeout: 30_000 });
      await shot(page, `texting-switch-off-${width}-${theme}`);

      await mockBarn(page, { role: "manager", status: none });
      await page.goto(`/workspace/billing/invoices/${ID}`);
      await expect(page.getByText("The owner needs to turn on texting.")).toBeVisible({ timeout: 30_000 });
      await shot(page, `texting-switch-manager-${width}-${theme}`);

      await mockBarn(page, { status: onStatus() });
      await page.goto("/workspace/billing/settings");
      await expect(page.getByRole("switch", { name: "Turn on texting" })).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
      await shot(page, `texting-switch-on-${width}-${theme}`);

      await mockBarn(page, { status: onStatus() });
      await page.goto(`/workspace/billing/invoices/${ID}`);
      await expect(page.getByRole("button", { name: "Send reminder by text" })).toBeVisible({ timeout: 30_000 });
      await shot(page, `invoice-send-${width}-${theme}`);
    }
  }
});
