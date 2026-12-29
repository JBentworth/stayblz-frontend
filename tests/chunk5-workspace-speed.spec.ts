import { expect, test, type Page, type Route } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  email: "owner@example.test",
};

const fees = {
  card: { bps: 299, fixed: 0, cap: 0 },
  bank: { bps: 100, fixed: 0, cap: 0 },
  keyed: { bps: 350, fixed: 0, cap: 0 },
  reader: { bps: 250, fixed: 0, cap: 0 },
};

const merchant = {
  stable_id: STABLE,
  status: "active",
  charges_enabled: true,
  payouts_enabled: true,
  legal_name: "North Barn LLC",
  business_type: "company",
  email: "office@north.test",
  phone: "",
  statement_name: "NORTH BARN",
  payout: { bankName: "Barn Bank", last4: "6789" },
  invoice_prefix: "NB",
  next_number: 8,
  terms_days: 15,
  default_memo: "",
  accept_card: true,
  accept_bank: true,
  test: false,
};

const overview = {
  role: "owner",
  stableName: "North Barn",
  settings: { mode: "live", payoutDelayDays: 2, fees },
  merchant,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 45000, overdue: 0, overdueTotal: 0, paid30: 120000 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 3,
  recentPayments: [],
};

const horse = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  horseName: "Fast Colt",
  breed: "Quarter Horse",
  sex: "Colt",
  age: 3,
  status: "Active",
  stable: "North Barn",
  ownership: "stable",
  valueUsd: 0,
  acquiredAt: "2026-03-01",
  saddlecloth: 1,
  silksColor: "#365b43",
  coatColor: "#704a32",
  maneColor: "#2f261e",
  blaze: false,
};

async function pause(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

type DelayOpts = {
  setupDelayMs?: number;
  overviewDelayMs?: number;
  inventoryDelayMs?: number;
  virtualDelayMs?: number;
  teamDelayMs?: number;
  featuresDelayMs?: number;
  secondaryDelayMs?: number;
};

async function signedIn(page: Page, opts: DelayOpts = {}) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/features") {
      if (opts.featuresDelayMs) await pause(opts.featuresDelayMs);
      return json({ nominationsCalendar: true });
    }
    if (path === "/api/workspace/billing/overview") {
      if (opts.overviewDelayMs) await pause(opts.overviewDelayMs);
      return json(overview);
    }
    if (path === "/api/workspace/billing/setup") {
      if (opts.setupDelayMs) await pause(opts.setupDelayMs);
      return json({ merchant, suggested: { legalName: "North Barn", statementName: "NORTH BARN", invoicePrefix: "NB" }, processor: { provider: "stripe", live: true, label: "Stripe" } });
    }
    if (path === "/api/workspace/billing/invoices") {
      if (opts.secondaryDelayMs) await pause(opts.secondaryDelayMs);
      return json({ invoices: [] });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/billing/overview") {
      if (opts.secondaryDelayMs) await pause(opts.secondaryDelayMs);
      return json({ methods: [] });
    }
    if (path === "/api/inventory") {
      if (opts.inventoryDelayMs) await pause(opts.inventoryDelayMs);
      return json({ items: [horse] });
    }
    if (path === "/api/workspace/virtual") {
      if (opts.virtualDelayMs) await pause(opts.virtualDelayMs);
      return json({ horses: [{ id: "vh1", name: "Tracked Mare", source: "manual", breed: "QH", sex: "mare", counts: { workouts: 0, races: 0, sales: 0, notes: 0 }, lastEntry: null, live: null, canRemove: true }] });
    }
    if (path === "/api/team-messages") {
      if (opts.teamDelayMs) await pause(opts.teamDelayMs);
      return json({
        conversations: [
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            kind: "group",
            title: "Barn crew",
            participants: ["Owner User"],
            lastMessage: "Hay arrived",
            lastMessageAt: "2026-12-25T12:00:00Z",
            unread: false,
          },
        ],
      });
    }
    if (path === "/api/feed") {
      if (opts.secondaryDelayMs) await pause(opts.secondaryDelayMs);
      return json({ posts: [] });
    }
    if (path === "/api/horses") {
      if (opts.secondaryDelayMs) await pause(opts.secondaryDelayMs);
      return json({ horses: [] });
    }
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [], folders: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    return json({});
  });
}

test("Barn Office shows books and Connect status without waiting on a slow setup check", async ({ page }) => {
  await signedIn(page, { setupDelayMs: 12_000 });
  await page.setViewportSize({ width: 1280, height: 900 });
  const started = Date.now();
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Collected" })).toBeVisible({ timeout: 4_000 });
  await page.getByText("Setup checklist").click();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible({ timeout: 4_000 });
  expect(Date.now() - started).toBeLessThan(6_000);
  await expect(page.locator(".bl-connect").getByText("Checking…")).toHaveCount(0);
});

test("a hung Connect check leaves Checking and can fall back", async ({ page }) => {
  await signedIn(page, { setupDelayMs: 12_000, overviewDelayMs: 8_000 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Still due" })).toBeVisible({ timeout: 10_000 });
  await page.getByText("Setup checklist").click();
  await expect(page.getByRole("heading", { name: "Stripe Connect & Payout Readiness" })).toBeVisible();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible({ timeout: 12_000 });
});

test("returning to Barn Office paints the last Connect status immediately", async ({ page }) => {
  const delays: DelayOpts = {};
  await signedIn(page, delays);
  await page.goto("/workspace/billing");
  await page.getByText("Setup checklist").click();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible();
  await page.getByRole("link", { name: "Barn home" }).click();
  await page.waitForTimeout(5_500);
  delays.setupDelayMs = 8_000;
  delays.overviewDelayMs = 8_000;
  const started = Date.now();
  await page.locator('a.gx-nav-item[href="/workspace/billing"]').first().click();
  await page.getByText("Setup checklist").click();
  await expect(page.getByText("Connected & payouts enabled")).toBeVisible({ timeout: 2_000 });
  await expect(page.getByRole("heading", { name: "Collected" })).toBeVisible({ timeout: 2_000 });
  expect(Date.now() - started).toBeLessThan(3_000);
});

test("workspace paints barn counts while secondary widgets are still loading", async ({ page }) => {
  await signedIn(page, { secondaryDelayMs: 4_000, inventoryDelayMs: 200 });
  const started = Date.now();
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "North Barn" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horses in barn/ })).toContainText("1", { timeout: 3_000 });
  await expect(page.getByRole("link", { name: /Collected, last 30 days/ })).toContainText("$1,200", { timeout: 3_000 });
  expect(Date.now() - started).toBeLessThan(4_000);
  await expect(page.locator("#stable-activity")).toBeVisible({ timeout: 6_000 });
});

test("inventory shows a skeleton, then last-good horses on a repeat visit", async ({ page }) => {
  const delays: DelayOpts = { inventoryDelayMs: 2_500, featuresDelayMs: 800 };
  await signedIn(page, delays);
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Inventory" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading inventory" })).toBeVisible({ timeout: 2_000 });
  await expect(page.getByText("Fast Colt")).toBeVisible({ timeout: 6_000 });
  await page.getByRole("link", { name: "Barn home" }).click();
  await page.waitForTimeout(5_500);
  delays.inventoryDelayMs = 4_000;
  const started = Date.now();
  await page.locator('a.gx-nav-item[href="/inventory"]').click();
  await expect(page.getByText("Fast Colt")).toBeVisible({ timeout: 2_000 });
  expect(Date.now() - started).toBeLessThan(3_000);
});

test("virtual stable shows a structured skeleton instead of a blank page", async ({ page }) => {
  const delays: DelayOpts = { virtualDelayMs: 2_500 };
  await signedIn(page, delays);
  await page.goto("/workspace/virtual");
  await expect(page.getByRole("heading", { name: /Virtual Stayblz/ })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading tracked horses" })).toBeVisible({ timeout: 2_000 });
  await expect(page.getByText("Tracked Mare")).toBeVisible({ timeout: 6_000 });
  await page.getByRole("link", { name: "Barn home" }).click();
  await page.waitForTimeout(5_500);
  delays.virtualDelayMs = 4_000;
  await page.locator('a.gx-nav-item[href="/workspace/virtual"]').click();
  await expect(page.getByText("Tracked Mare")).toBeVisible({ timeout: 2_000 });
});

test("team messages shows the chat shell and last-good list on return", async ({ page }) => {
  const delays: DelayOpts = { teamDelayMs: 2_000 };
  await signedIn(page, delays);
  await page.goto("/team-messages");
  await expect(page.getByRole("heading", { name: "Team chat" })).toBeVisible({ timeout: 3_000 });
  await expect(page.getByLabel("Loading chats")).toBeVisible({ timeout: 2_000 });
  await expect(page.getByText("Barn crew")).toBeVisible({ timeout: 6_000 });
  await page.getByRole("link", { name: "Barn home" }).click();
  await page.waitForTimeout(5_500);
  delays.teamDelayMs = 4_000;
  await page.getByRole("link", { name: "Team chat" }).click();
  await expect(page.getByText("Barn crew")).toBeVisible({ timeout: 2_000 });
});
