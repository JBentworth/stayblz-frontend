import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const clientId = "c1111111-1111-4111-8111-111111111111";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };
const draftKey = `stayblz.draft.u.m.stable-invoice-${stable}`;

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { status: "active", charges_enabled: true, terms_days: 15 },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 361969, overdue: 1, overdueTotal: 361969, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

const client = {
  id: clientId,
  name: "Savannah Canales",
  email: "bcracingstables84631@gmail.com",
  phone: "(208) 871-8567",
  company: "Canales Racing Stable",
  notes: "",
  archived: false,
  owed: 361969,
  overdue: 361969,
};

const invoice = {
  id: "i1111111-1111-4111-8111-111111111111",
  number: "SQR-0006",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: stable,
  stableName: "Supreme Q Racing",
  clientId,
  from: { name: "Supreme Q Racing", email: "", phone: "" },
  billTo: { name: "Savannah Canales" },
  subtotal: 361969,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 361969,
  paid: 0,
  refunded: 0,
  due: 361969,
  allowCard: true,
  allowBank: false,
  memo: "",
  dueOn: "2026-12-29",
  issuedAt: "2026-12-29T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-29T12:00:00Z",
  lines: [],
  payments: [],
};

async function signedIn(page: Page, { sms = false }: { sms?: boolean } = {}) {
  await page.clock.setFixedTime(new Date("2026-12-30T00:26:00Z"));
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: { sms } });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [client, { ...client, id: "c2", name: "Eve Evans", phone: "", email: "eve@example.test", company: "", owed: 0, overdue: 0 }] } });
    if (path === `/api/workspace/billing/clients/${clientId}`) {
      return route.fulfill({
        json: {
          client,
          horses: [],
          invoices: [invoice],
          charges: [],
          totals: { billed: 361969, paid: 0, owed: 361969, overdue: 361969, lastPaidAt: null },
        },
      });
    }
    if (path === `/api/workspace/billing/clients/${clientId}/horses`) return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/invoices") {
      const status = url.searchParams.get("status") || "";
      const rows = !status || status === "open" || status === "overdue" ? [invoice] : [];
      return route.fulfill({ json: { invoices: rows, hasMore: false } });
    }
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    if (path === "/api/workspace/billing/sms/usage") return route.fulfill({ json: { sms: true, from: "+15550100", priceCentsPerSegment: 5, month: { messages: 0, segments: 0, billedCents: 0 } } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

test("client page uses Mountain Time overdue, fills the summary row, and drops the CLIENT kicker", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signedIn(page);
  await page.goto(`/workspace/billing/clients/${clientId}`);
  await expect(page.getByRole("heading", { name: "Savannah Canales" })).toBeVisible();
  await expect(page.locator(".bl-card .bl-kicker", { hasText: "CLIENT" })).toHaveCount(0);
  await expect(page.getByText("Nothing overdue")).toBeVisible();
  await expect(page.getByText("$3,619.69 overdue")).toHaveCount(0);
  await expect(page.locator(".bl-pill", { hasText: "Due" })).toBeVisible();
  await expect(page.locator(".bl-pill", { hasText: "Overdue" })).toHaveCount(0);
  const stats = page.locator(".bl-stats.is-fill");
  const row = await stats.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const cards = [...el.querySelectorAll(".bl-stat")].map((card) => card.getBoundingClientRect());
    return { width: box.width, lastRight: cards[cards.length - 1]?.right ?? 0, firstLeft: cards[0]?.left ?? 0, count: cards.length };
  });
  expect(row.count).toBe(4);
  expect(row.lastRight - row.firstLeft).toBeGreaterThan(row.width - 8);
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/client-page-overdue-followup.png", fullPage: true });
});

test("overview and clients list do not call a due-today invoice overdue after UTC midnight", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Who owes you" })).toBeVisible();
  await expect(page.getByText("Not overdue yet")).toBeVisible();
  await expect(page.getByText("Nothing overdue")).toBeVisible();
  await page.goto("/workspace/billing/clients");
  await expect(page.getByRole("link", { name: "Savannah Canales" })).toBeVisible();
  await expect(page.getByText("$3,619.69 owed")).toBeVisible();
  await expect(page.getByText("$3,619.69 overdue")).toHaveCount(0);
  await page.goto("/workspace/billing/invoices?status=overdue");
  await expect(page.getByText("Nothing overdue")).toBeVisible();
});

test("new invoice hides the no-phone note until a client is picked", async ({ page }) => {
  await signedIn(page, { sms: true });
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("combobox", { name: "Bill to" })).toBeVisible();
  await expect(page.getByText("This client has no phone number, so a text cannot be sent.")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: /Eve Evans/ }).click();
  await expect(page.getByText("This client has no phone number, so a text cannot be sent.")).toBeVisible();
  await page.getByRole("combobox", { name: "Bill to" }).fill("Savannah");
  await page.getByRole("option", { name: /Savannah Canales/ }).click();
  await expect(page.getByText("This client has no phone number, so a text cannot be sent.")).toHaveCount(0);
});

test("new invoice hides We kept what you typed when the restored form is still blank", async ({ page }) => {
  await signedIn(page);
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        v: { clientId: "", dueOn: "", memo: "", taxRate: "", allowCard: true, allowBank: false, rows: [{ key: "r9", category: "training", description: "", quantity: "1", price: "", taxable: false, horseId: "", serviceOn: "", shareBps: null, chargeId: null }] },
        at: Date.now(),
      }),
    );
  }, draftKey);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
  await expect(page.getByText("We kept what you typed")).toHaveCount(0);
});
