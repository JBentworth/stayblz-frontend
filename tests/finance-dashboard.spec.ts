import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member" };
const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const today = new Date();
const iso = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const daysAgo = (n: number) => {
  const date = new Date(today);
  date.setDate(date.getDate() - n);
  return iso(date);
};

test("the barn office dashboard shows cash, profit, and who owes you", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({ bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Supreme Q Racing",
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
        merchant: null,
        balance: { available: 250000, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 2, openTotal: 180000, overdue: 1, overdueTotal: 80000, paid30: 450000 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 2,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") {
      return json({
        invoices: [
          { id: "inv-paid", number: "104", status: "paid", clientId: "c1", billTo: { name: "Ada Cole" }, total: 450000, paid: 450000, due: 0, dueOn: daysAgo(10), paidAt: daysAgo(2), issuedAt: daysAgo(12), createdAt: daysAgo(12) },
          { id: "inv-open", number: "105", status: "open", clientId: "c2", billTo: { name: "North Barn" }, total: 100000, paid: 0, due: 100000, dueOn: daysAgo(-20), issuedAt: daysAgo(5), createdAt: daysAgo(5) },
          { id: "inv-late", number: "106", status: "open", clientId: "c1", billTo: { name: "Ada Cole" }, total: 80000, paid: 0, due: 80000, dueOn: daysAgo(12), issuedAt: daysAgo(20), createdAt: daysAgo(20) },
        ],
      });
    }
    if (path === "/api/workspace/billing/payments") {
      return json({ payments: [{ id: "pay-1", invoiceId: "inv-paid", channel: "card", method: { type: "card", last4: "4242" }, amount: 450000, refunded: 0, status: "succeeded", createdAt: `${daysAgo(2)}T15:00:00Z`, client: "Ada Cole" }] });
    }
    if (path === "/api/workspace/billing/clients") {
      return json({ clients: [{ id: "c1", name: "Ada Cole", email: "", phone: "", company: "", notes: "", archived: false, owed: 80000, overdue: 80000 }, { id: "c2", name: "North Barn", email: "", phone: "", company: "", notes: "", archived: false, owed: 100000, overdue: 0 }] });
    }
    if (path === "/api/workspace/billing/bank/accounts") {
      return json({
        categories: [],
        loginRequired: false,
        items: [{ id: "item-1", institution_name: "First Platypus Bank", status: "ok", last_synced_at: `${daysAgo(0)}T15:00:00Z` }],
        accounts: [{ id: "acc-1", item_id: "item-1", name: "Operating", mask: "4412", subtype: "checking", current_cents: 2500000, available_cents: 2400000 }],
        horses: [],
      });
    }
    if (path === "/api/workspace/billing/bank/transactions") {
      return json({
        transactions: [
          { id: "t1", amountCents: -450000, bookedOn: daysAgo(2), name: "Purse", personal: false, excluded: false, pending: false, removed: false },
          { id: "t2", amountCents: 80000, bookedOn: daysAgo(4), name: "Feed", personal: false, excluded: false, pending: false, removed: false },
          { id: "t3", amountCents: -320000, bookedOn: daysAgo(35), name: "Purse", personal: false, excluded: false, pending: false, removed: false },
          { id: "t4", amountCents: 90000, bookedOn: daysAgo(40), name: "Hay", personal: false, excluded: false, pending: false, removed: false },
        ],
        rules: [],
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Who owes you" })).toBeVisible();
  await expect(page.locator(".fd-clients").getByRole("link", { name: /Ada Cole/ })).toBeVisible();
  await expect(page.locator(".fd-clients").getByRole("link", { name: /North Barn/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "See overdue invoices" })).toHaveAttribute("href", "/workspace/billing/invoices?status=overdue");
  await page.getByText("Money in, profit, and bank").click();
  await expect(page.getByRole("heading", { name: "Net profit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "Profit and cash" }).getByText("$25,000.00")).toBeVisible();
  await expect(page.getByRole("region", { name: "Profit and cash" }).getByText("$3,700.00")).toBeVisible();
  await expect(page.getByText("82.2% margin")).toBeVisible();
  await expect(page.getByText("••••4412")).toBeVisible();
  await page.getByRole("button", { name: "90 days" }).click();
  await expect(page.getByText("No results")).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/finance-dashboard-1280.png" });
  await page.evaluate(() => window.scrollTo(0, 480));
  await page.screenshot({ path: "/opt/cursor/artifacts/finance-dashboard-1280-lower.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/opt/cursor/artifacts/finance-dashboard-390.png" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const covered = await page.evaluate(() => {
    const bank = document.querySelector(".fd-banks, #fd-bank");
    const bar = document.querySelector(".gx-tabbar, nav.gx-tab");
    if (!bank) return 0;
    const bottom = bank.getBoundingClientRect().bottom;
    const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
    return Math.max(0, Math.round(bottom - barTop));
  });
  expect(covered).toBeLessThanOrEqual(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/finance-dashboard-390-lower.png" });
});
