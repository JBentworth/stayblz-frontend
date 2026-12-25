import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
const categories = [
  { id: "training-income", label: "Training", kind: "income" },
  { id: "boarding-income", label: "Boarding", kind: "income" },
  { id: "training-expense", label: "Training", kind: "expense" },
  { id: "boarding-expense", label: "Boarding", kind: "expense" },
  { id: "feed", label: "Feed", kind: "expense" },
];

async function signedIn(page: Page, { horses = [] as { id: string; name: string }[], prompt = false } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.removeItem("stayblz.notify.prompt");
    if (typeof Notification !== "undefined") {
      Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
    }
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true, barnAssistant: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({ role: "owner", stableName: "Supreme Q Racing", merchant: null, settings: {}, invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 }, charges: { unbilled: 0, unbilledTotal: 0 }, clients: 0, recentPayments: [] });
    }
    if (path === "/api/workspace/billing/horses") return json({ horses });
    if (path === "/api/workspace/billing/bank/accounts") {
      return json({
        categories,
        items: [{ id: "item-1", institution_name: "First Platypus Bank", status: "ok", last_synced_at: "2026-03-02T15:00:00Z" }],
        accounts: [{ id: "acc-1", item_id: "item-1", name: "Operating", mask: "4412", subtype: "checking", current_cents: 0, available_cents: 0 }],
        horses: [],
        loginRequired: false,
      });
    }
    if (path === "/api/workspace/billing/bank/transactions") {
      return json({
        transactions: [{
          id: "txn-1",
          name: "Arena rent",
          merchantName: "Arena",
          amountCents: 0,
          bookedOn: "2026-03-02",
          category: "training-income",
          horseId: null,
          personal: false,
          excluded: false,
          pending: false,
          suggestion: null,
        }],
      });
    }
    if (path === "/api/workspace/billing/bank/profit") {
      return json({ incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] });
    }
    if (path === "/api/workspace/billing/assistant") {
      return json({ name: "Anna", welcome: "Hi, I'm Anna.", suggestedPrompts: ["Who owes me money?"], checklist: { steps: [], done: 0, total: 0 } });
    }
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: false, promptedAt: prompt ? null : "2099-01-01T00:00:00Z", devices: 0, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false },
        categories: [],
        push: { available: false, publicKey: null },
      });
    }
    if (path === "/api/inventory") return json({ items: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

function boxesOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

test("Plaid Link hosts are on the production CSP", async () => {
  const { readFileSync } = await import("node:fs");
  const csp = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers.find(
    (header: { key: string }) => header.key === "Content-Security-Policy",
  ).value as string;
  expect(csp).toMatch(/script-src[^;]*https:\/\/cdn\.plaid\.com/);
  expect(csp).toMatch(/frame-src[^;]*https:\/\/cdn\.plaid\.com/);
  expect(csp).toMatch(/connect-src[^;]*https:\/\/cdn\.plaid\.com/);
  expect(csp).toMatch(/connect-src[^;]*https:\/\/production\.plaid\.com/);
  expect(csp).toMatch(/connect-src[^;]*https:\/\/sandbox\.plaid\.com/);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
});

test("bank Category menu is opaque and groups Income and Expense", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/bank");
  await expect(page.getByText("$0.00").first()).toBeVisible();
  await page.getByRole("button", { name: "All categories" }).click();
  const menu = page.getByRole("listbox", { name: "Category" }).first();
  await expect(menu).toBeVisible();
  await expect(menu.getByText("Income", { exact: true })).toBeVisible();
  await expect(menu.getByText("Expense", { exact: true })).toBeVisible();
  await expect(menu.getByRole("option", { name: "Income Training" })).toBeVisible();
  await expect(menu.getByRole("option", { name: "Expense Training" })).toBeVisible();
  await expect(menu.getByRole("option", { name: "Income Boarding" })).toBeVisible();
  await expect(menu.getByRole("option", { name: "Expense Boarding" })).toBeVisible();
  const paint = await menu.evaluate((node) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, filter: style.backdropFilter || (style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter || "none" };
  });
  expect(paint.background).not.toMatch(/rgba?\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/i);
  expect(paint.background).toMatch(/rgb/);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/sb-040-category-menu-1280.png` });
  await page.getByRole("option", { name: "Expense Training" }).click();
  await expect(page.getByRole("button", { name: "Expense · Training" })).toBeVisible();
});

test("Turn on notifications stays clear of Ask Anna and the Anna composer", async ({ page }) => {
  test.setTimeout(60_000);
  await signedIn(page, { prompt: true });
  for (const width of [1280, 1920, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/workspace/billing");
    const note = page.getByRole("note", { name: "Turn on notifications" });
    await expect(note).toBeVisible({ timeout: 12_000 });
    if (width >= 721) {
      const anna = page.getByRole("button", { name: "Ask Anna", exact: true });
      await expect(anna).toBeVisible();
      const noteBox = await note.boundingBox();
      const annaBox = await anna.boundingBox();
      expect(noteBox && annaBox).toBeTruthy();
      expect(boxesOverlap(noteBox!, annaBox!), `Ask Anna overlap at ${width}`).toBe(false);
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/sb-041-notify-anna-${width}.png` });
    }
    const openAnna = width < 721
      ? page.locator(".anna-open")
      : page.getByRole("button", { name: "Ask Anna", exact: true });
    await openAnna.click();
    const composer = page.getByLabel("Ask Anna");
    await expect(composer).toBeVisible();
    await expect(page.getByRole("note", { name: "Turn on notifications" })).toHaveCount(0);
    const composerBox = await composer.boundingBox();
    expect(composerBox).toBeTruthy();
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/sb-041-anna-composer-${width}.png` });
    await page.getByRole("button", { name: "Close", exact: true }).click();
  }
});

test("empty owner statements link to add a horse in Inventory", async ({ page }) => {
  await signedIn(page, { horses: [] });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/statements");
  await expect(page.getByText("No horses in this stable yet.")).toBeVisible();
  const link = page.getByRole("link", { name: "Add a horse in Inventory" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/inventory?new=1");
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/sb-042-statements-empty-1280.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/inventory\?new=1/);
});
