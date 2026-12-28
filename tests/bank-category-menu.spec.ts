import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
const categories = [
  { id: "training-income", label: "Training", kind: "income" },
  { id: "boarding-income", label: "Boarding", kind: "income" },
  { id: "purses", label: "Purses", kind: "income" },
  { id: "training-expense", label: "Training", kind: "expense" },
  { id: "boarding-expense", label: "Boarding", kind: "expense" },
  { id: "feed", label: "Feed", kind: "expense" },
  { id: "vet", label: "Vet", kind: "expense" },
  { id: "farrier", label: "Farrier", kind: "expense" },
];

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.removeItem("stayblz.notify.prompt");
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({ role: "owner", stableName: "Supreme Q Racing", merchant: null, settings: {}, invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 }, charges: { unbilled: 0, unbilledTotal: 0 }, clients: 0, recentPayments: [] });
    }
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
      return json({ transactions: [] });
    }
    if (path === "/api/workspace/billing/bank/profit") {
      return json({ incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

function backgroundAlpha(color: string) {
  const match = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!match) return color === "transparent" ? 0 : 1;
  return match[4] == null ? 1 : Number(match[4]);
}

test("bank Category listbox stays opaque and above Profitability tiles", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto("/workspace/billing/bank");
  await expect(page.getByRole("heading", { name: "Profitability", exact: true })).toBeVisible();
  await expect(page.getByText("$0.00").first()).toBeVisible();
  await page.getByRole("button", { name: "All categories" }).click();
  const menu = page.getByRole("listbox", { name: "Category" }).first();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option", { name: "Expense Feed" })).toBeVisible();

  const paint = await menu.evaluate((node) => {
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const clips: string[] = [];
    let parent = node.parentElement;
    while (parent) {
      const ancestor = getComputedStyle(parent);
      const overflow = [ancestor.overflow, ancestor.overflowX, ancestor.overflowY];
      if (overflow.some((value) => value === "hidden" || value === "clip" || value === "auto" || value === "scroll")) {
        const box = parent.getBoundingClientRect();
        if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.top < box.top - 1 || rect.bottom > box.bottom + 1) {
          clips.push(parent.className || parent.tagName);
        }
      }
      parent = parent.parentElement;
    }
    const profit = [...document.querySelectorAll("h2")].find((heading) => heading.textContent === "Profitability")?.closest("section");
    const tiles = [...(profit?.querySelectorAll(".bn-summary p") ?? [])];
    const hits = tiles.flatMap((tile) => {
      const tileBox = tile.getBoundingClientRect();
      const left = Math.max(rect.left, tileBox.left);
      const right = Math.min(rect.right, tileBox.right);
      const top = Math.max(rect.top, tileBox.top);
      const bottom = Math.min(rect.bottom, tileBox.bottom);
      if (right - left < 4 || bottom - top < 4) return [];
      return [0.25, 0.5, 0.75].flatMap((fy) => [0.25, 0.5, 0.75].flatMap((fx) => {
        const x = left + (right - left) * fx;
        const y = top + (bottom - top) * fy;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return [];
        const hit = document.elementFromPoint(x, y);
        return {
          tile: tile.textContent,
          x,
          y,
          inMenu: Boolean(hit && node.contains(hit)),
          hit: hit ? `${hit.tagName}.${String(hit.className)}` : "none",
        };
      }));
    });
    return {
      background: style.backgroundColor,
      filter: style.backdropFilter || "none",
      parentIsBody: node.parentElement === document.body,
      clips,
      hits,
      menu: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    };
  });

  expect(backgroundAlpha(paint.background), paint.background).toBe(1);
  expect(paint.background).not.toMatch(/transparent/i);
  expect(paint.filter === "none" || paint.filter === "").toBeTruthy();
  expect(paint.clips, `clipped by ${paint.clips.join(", ")}`).toEqual([]);
  expect(paint.parentIsBody).toBe(true);
  expect(paint.hits.length, "Category menu should overlap a Profitability $0.00 tile on desktop").toBeGreaterThan(0);
  for (const hit of paint.hits) {
    expect(hit.inMenu, `${hit.tile} at ${hit.x},${hit.y} hit ${hit.hit}`).toBe(true);
  }

  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/sb-040-category-menu-stack-1280.png` });
  await page.getByRole("option", { name: "Expense Training" }).click();
  await expect(page.getByRole("button", { name: "Expense · Training" })).toBeVisible();
});

test("bank Category listbox stays above Profitability tiles on a phone", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/bank");
  await expect(page.getByRole("heading", { name: "Profitability", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "All categories" }).click();
  const menu = page.getByRole("listbox", { name: "Category" }).first();
  await expect(menu).toBeVisible();
  const report = await menu.evaluate((node) => {
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const profit = [...document.querySelectorAll("h2")].find((heading) => heading.textContent === "Profitability")?.closest("section");
    const tiles = [...(profit?.querySelectorAll(".bn-summary p") ?? [])];
    const hits = tiles.flatMap((tile) => {
      const tileBox = tile.getBoundingClientRect();
      const left = Math.max(rect.left, tileBox.left);
      const right = Math.min(rect.right, tileBox.right);
      const top = Math.max(rect.top, tileBox.top);
      const bottom = Math.min(rect.bottom, tileBox.bottom);
      if (right - left < 4 || bottom - top < 4) return [];
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return [];
      const hit = document.elementFromPoint(x, y);
      return [{ inMenu: Boolean(hit && node.contains(hit)), tile: tile.textContent }];
    });
    return {
      background: style.backgroundColor,
      parentIsBody: node.parentElement === document.body,
      hits,
    };
  });
  expect(backgroundAlpha(report.background), report.background).toBe(1);
  expect(report.parentIsBody).toBe(true);
  expect(report.hits.length).toBeGreaterThan(0);
  for (const hit of report.hits) expect(hit.inMenu, hit.tile ?? "").toBe(true);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/sb-040-category-menu-stack-390.png` });
});
