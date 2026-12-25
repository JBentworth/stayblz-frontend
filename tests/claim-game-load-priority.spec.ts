/**
 * Claim Game should start its own reads first. Race Entries must fire the board
 * request as soon as the tab is chosen, and unrelated shell calls stay deferred
 * until the weekly picks have settled.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function pick(index: number) {
  return {
    id: `pick-${index}`,
    horseName: index === 0 ? "Hot Filly" : `Pick Horse ${index}`,
    sire: "Into Mischief",
    dam: "Sample Dam",
    claimingPrice: 10000 + index * 250,
    track: "Saratoga",
    raceNumber: String((index % 8) + 1),
    raceDate: "2026-12-25",
    sex: "filly",
  };
}

const picks = Array.from({ length: 20 }, (_, index) => pick(index));

const DEFERRED = [
  "/api/workspaces",
  "/api/features",
  "/api/nominations/races",
  "/api/paddock/alerts",
  "/api/tv/status",
  "/api/ai/status",
  "/api/ai/assistant/reminders",
];

async function install(page: Page, holdPicks?: Promise<void>) {
  const hits: { path: string; search: string; at: number }[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return;
    hits.push({ path: url.pathname, search: url.search, at: Date.now() });
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/nominations/races") return json({ races: [], total: 0 });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/picks") {
      if (holdPicks) await holdPicks;
      return json({ picks, nearMisses: [], updatedAt: "2026-12-25T18:00:00.000Z" });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") {
      return json({
        entries: picks.slice(0, 15),
        totalEntries: 20,
        hasMore: true,
        tracks: ["Saratoga"],
        dates: ["2026-12-25"],
      });
    }
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/notifications/settings") return json({ enabled: false });
    return json({});
  });
  return hits;
}

test("Race Entries fires the board fetch immediately on tab switch", async ({ page }) => {
  const hits = await install(page);
  await page.goto("/claim-game");
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 15_000 });
  const clickAt = Date.now();
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect.poll(() => hits.some((hit) => hit.path === "/api/claim-game/board" && hit.search.includes("days=14"))).toBe(true);
  const board = hits.find((hit) => hit.path === "/api/claim-game/board" && hit.search.includes("days=14"))!;
  expect(board.at - clickAt).toBeLessThan(250);
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.locator(".cg-entries").getByText("Hot Filly")).toBeVisible();

  await page.getByRole("tab", { name: "Top 20 Picks" }).click();
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.locator(".cg-entries").getByText("Hot Filly")).toBeVisible();
  await expect(page.getByText("Loading race entries…")).toHaveCount(0);
  await expect(page.getByText("Still loading…")).toHaveCount(0);
});

test("unrelated heavy fetches stay deferred while Claim Game picks are in flight", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const hits = await install(page, held);
  await page.goto("/claim-game");
  await expect.poll(() => hits.some((hit) => hit.path === "/api/claim-game/status")).toBe(true);
  await expect.poll(() => hits.some((hit) => hit.path === "/api/claim-game/picks")).toBe(true);
  await page.waitForTimeout(700);
  for (const path of DEFERRED) {
    expect(hits.some((hit) => hit.path === path), `${path} should wait for Claim Game picks`).toBe(false);
  }
  release();
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => hits.some((hit) => hit.path === "/api/workspaces")).toBe(true);
  await expect.poll(() => hits.some((hit) => hit.path === "/api/features")).toBe(true);
});
