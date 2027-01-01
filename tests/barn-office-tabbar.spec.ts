import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnAssistant: true, bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
        merchant: null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 1, open: 1, openTotal: 2500, overdue: 1, overdueTotal: 2500, paid30: 0 },
        charges: { unbilled: 1, unbilledTotal: 1000 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") return json({ invoices: [] });
    if (path === "/api/workspace/billing/charges") return json({ charges: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    if (path === "/api/workspace/billing/horses") return json({ horses: [] });
    if (path === "/api/workspace/billing/horse-pnl") {
      return json({ from: "2026-01-01", to: "2026-12-31", incomeCents: 3600, expenseCents: 0, netCents: 3600, horses: [], owners: [] });
    }
    return json({});
  });
}

async function tabbarAtBottom(page: Page, label: string) {
  const tabbar = page.locator(".gx-tabbar");
  await expect(tabbar).toBeVisible();
  const box = await tabbar.boundingBox();
  expect(box, label).toBeTruthy();
  const viewport = page.viewportSize();
  expect(viewport, label).toBeTruthy();
  expect(box!.y + box!.height, `${label} tab bar bottom`).toBeGreaterThanOrEqual(viewport!.height - 2);
  expect(box!.y + box!.height, `${label} tab bar stays on screen`).toBeLessThanOrEqual(viewport!.height + 1);
  const main = page.locator(".gx-main");
  const mainBox = await main.boundingBox();
  expect(mainBox, label).toBeTruthy();
  const pad = await main.evaluate((node) => parseFloat(getComputedStyle(node).paddingBottom));
  expect(pad, `${label} page padding clears the tab bar`).toBeGreaterThanOrEqual(box!.height);
}

test("phone tab bar stays on the viewport bottom and clears Barn Office content", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page);
  for (const path of ["/workspace/billing", "/workspace/billing/invoices", "/workspace/billing/charges", "/workspace/billing/pnl"]) {
    await page.goto(path);
    await expect(page.locator(".gx-tabbar")).toBeVisible({ timeout: 15_000 });
    await tabbarAtBottom(page, `${path} top`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await tabbarAtBottom(page, `${path} scrolled`);
    const footer = page.locator(".gx-footer");
    if (await footer.count()) {
      const footerBox = await footer.boundingBox();
      const tabBox = await page.locator(".gx-tabbar").boundingBox();
      if (footerBox && tabBox) expect(footerBox.y + footerBox.height, `${path} footer clears tab bar`).toBeLessThanOrEqual(tabBox.y + 1);
    }
  }
});

test("the update note stays in the page flow and does not cover Horse profit dates", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({ user: { ...member, preferences: { updatesSeenAt: "2026-11-01T00:00:00Z", updatesPopup: true } }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ barnAssistant: true, bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/updates") {
      return json({
        updates: [{ id: "u1", slug: "faster-racecards", title: "Faster racecards", kind: "feature", popup: true, publishedAt: "2026-12-01T00:00:00Z" }],
        pinned: [],
        hasMore: false,
        signedIn: true,
      });
    }
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
        merchant: null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 1, open: 1, openTotal: 2500, overdue: 1, overdueTotal: 2500, paid30: 0 },
        charges: { unbilled: 1, unbilledTotal: 1000 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/horse-pnl") {
      return json({ from: "2026-01-01", to: "2026-12-31", incomeCents: 3600, expenseCents: 0, netCents: 3600, horses: [], owners: [] });
    }
    return json({});
  });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("link", { name: "Horse profit" })).toBeVisible({ timeout: 15_000 });
  await page.goto("/workspace/billing/pnl");
  await expect(page.getByRole("heading", { name: "Horse profit" })).toBeVisible({ timeout: 15_000 });
  const note = page.getByRole("note", { name: "New on Stayblz" });
  await expect(note).toBeVisible({ timeout: 15_000 });
  const noteBox = await note.boundingBox();
  const dates = page.locator('input[type="date"]');
  await expect(dates).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const dateBox = await dates.nth(i).boundingBox();
    expect(noteBox && dateBox).toBeTruthy();
    const overlap = noteBox!.x < dateBox!.x + dateBox!.width && noteBox!.x + noteBox!.width > dateBox!.x && noteBox!.y < dateBox!.y + dateBox!.height && noteBox!.y + noteBox!.height > dateBox!.y;
    expect(overlap, `date ${i} stays clear of the update note`).toBe(false);
  }
  const tabBox = await page.locator(".gx-tabbar").boundingBox();
  expect(noteBox!.y + noteBox!.height, "update note stays above the tab bar").toBeLessThanOrEqual(tabBox!.y + 1);
});
