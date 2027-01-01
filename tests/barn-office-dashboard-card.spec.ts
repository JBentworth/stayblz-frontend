import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };

const emptyOverview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  clients: 0,
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  recentPayments: [],
  settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
  merchant: null,
};

const activeOverview = {
  ...emptyOverview,
  clients: 3,
  invoices: { drafts: 2, open: 2, openTotal: 45000, overdue: 1, overdueTotal: 25000, paid30: 120000 },
  merchant: { status: "active", payouts_enabled: true },
};

const setupChecklist = {
  steps: [
    { id: "stripe", label: "Finish Stripe setup", done: false, path: "/workspace/billing/settings" },
    { id: "horses", label: "Add horses", done: false, path: "/inventory" },
    { id: "clients", label: "Add clients", done: false, path: "/workspace/billing/clients" },
    { id: "rates", label: "Set day rates", done: false, path: "/workspace/billing" },
    { id: "invoice", label: "Send first invoice", done: false, path: "/workspace/billing/invoices/new" },
    { id: "payouts", label: "Finish payouts", done: false, path: "/workspace/billing/payouts" },
  ],
  done: 0,
  total: 6,
};

const doneChecklist = {
  ...setupChecklist,
  steps: setupChecklist.steps.map((step) => ({ ...step, done: true })),
  done: 6,
};

type MockOpts = {
  features?: Record<string, unknown>;
  overview?: typeof emptyOverview;
  checklist?: typeof setupChecklist;
  overviewStatus?: number;
  role?: string;
};

async function mockBarn(page: Page, opts: MockOpts = {}) {
  const features = opts.features ?? { barnAssistant: true, quickbooksImport: true };
  const overview = opts.overview ?? emptyOverview;
  const checklist = opts.checklist ?? setupChecklist;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(features);
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: opts.role ?? "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/ai/status") return json({ available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true });
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return json({ reminders: [], items: [] });
    if (path === "/api/workspace/billing/overview") {
      if (opts.overviewStatus) return json({ error: "Forbidden" }, opts.overviewStatus);
      return json(overview);
    }
    if (path === "/api/workspace/billing/assistant") {
      return json({
        name: "Anna",
        welcome: "Hi, I'm Anna.",
        suggestedPrompts: ["Who owes me money?"],
        checklist,
      });
    }
    if (path === "/api/workspace/billing/feature-consents") {
      return json({
        hasPaymentMethod: true,
        features: [{ featureKey: "barn_assistant", title: "Anna", description: "", priceSummary: "", priceCents: 0, billingUnit: "monthly", termsVersion: "2026-12-17", approved: true }],
      });
    }
    if (path === "/api/workspace/billing/setup") {
      return json({ merchant: overview.merchant, suggested: { legalName: "Supreme Q Racing", statementName: "SUPREME Q", invoicePrefix: "SQ" } });
    }
    if (path === "/api/workspace/billing/invoices") return json({ invoices: [] });
    if (path === "/api/workspace/billing/day-rates") return json({ explanation: "", rates: null });
    if (path === "/api/workspace/billing/late-fees") return json({ explanation: "" });
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    if (path === "/api/billing/overview") return json({ methods: [], settings: { mode: "test", enforcePaywalls: false } });
    return json({});
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(ART, { recursive: true });
  await page.locator(".bo-card").screenshot({ path: `${ART}/${name}` });
  await page.screenshot({ path: `${ART}/dashboard-${name}`, fullPage: true });
}

test("pre-setup Barn Office card shows progress, tiles, and Ask Anna", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  const card = page.locator(".bo-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading", { name: "Barn Office" })).toBeVisible();
  await expect(card.getByText("Setup 0/6")).toBeVisible();
  await expect(card.getByText("0 of 6 ready")).toBeVisible();
  await expect(card.getByRole("progressbar", { name: "0 of 6 ready" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Finish Stripe setup" })).toHaveAttribute("href", "/workspace/billing/settings");
  await expect(card.getByRole("link", { name: /Anna AI/ })).toHaveAttribute("href", "/workspace/billing?anna=1");
  await expect(card.getByRole("link", { name: /QuickBooks/ })).toBeVisible();
  await expect(card.getByRole("link", { name: /Auto Billing/ })).toBeVisible();
  await expect(card.getByRole("link", { name: /Owner Statements/ })).toHaveAttribute("href", "/workspace/billing/statements");
  await expect(card.getByRole("link", { name: "Ask Anna" })).toHaveAttribute("href", "/workspace/billing?anna=1");
  await expect(card.getByRole("link", { name: "Open Office" })).toHaveAttribute("href", "/workspace/billing");
  await expect(card.getByText("Net to barn (Month)")).toHaveCount(0);
  await shot(page, "barn-office-card-setup-1280.png");

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, "barn-office-card-setup-390.png");

  await page.setViewportSize({ width: 1280, height: 800 });
  await card.getByRole("link", { name: "Ask Anna" }).click();
  await expect(page).toHaveURL(/\/workspace\/billing/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Anna · Barn Office" })).toBeVisible();
});

test("active barn switches the card to live KPI tiles", async ({ page }) => {
  await mockBarn(page, { overview: activeOverview, checklist: doneChecklist });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  const card = page.locator(".bo-card");
  await expect(card).toBeVisible();
  await expect(card.getByText("Live")).toBeVisible();
  await expect(card.getByText("Net to barn (Month)")).toBeVisible();
  await expect(card.getByText("$1,200.00")).toBeVisible();
  await expect(card.getByText("Open / Overdue")).toBeVisible();
  await expect(card.getByText("2 / 1")).toBeVisible();
  await expect(card.getByText("Drafts to send")).toBeVisible();
  await expect(card.getByText("Pending Approvals")).toHaveCount(0);
  await expect(card.getByText("2", { exact: true })).toBeVisible();
  await expect(card.getByText("QuickBooks")).toBeVisible();
  await expect(card.getByRole("link", { name: /Anna AI/ })).toHaveCount(0);
  await expect(card.getByRole("progressbar")).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Ask Anna" })).toBeVisible();
  await shot(page, "barn-office-card-active-1280.png");

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, "barn-office-card-active-390.png");
});

test("Barn Office card stays hidden when barnAssistant is off", async ({ page }) => {
  await mockBarn(page, { features: { barnAssistant: false, quickbooksImport: true } });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.locator(".bo-card")).toHaveCount(0);
});

test("Barn Office card hides when billing returns 403", async ({ page }) => {
  await mockBarn(page, { overviewStatus: 403 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.locator(".bo-card")).toHaveCount(0);
});
