/**
 * Race Entries prefetch, 60s tab cache, and single-flight auth session.
 * Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const DEFAULT_BOARD = "days=14&limit=15&offset=0&sort=hottest";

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

async function install(page: Page, opts?: { sessionDelayMs?: number; hangSession?: boolean }) {
  const hits: { method: string; path: string; search: string; at: number }[] = [];
  const sessionFailed: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return;
    hits.push({ method: request.method(), path: url.pathname, search: url.search, at: Date.now() });
  });
  page.on("requestfailed", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/auth/session") sessionFailed.push(request.failure()?.errorText || "failed");
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem(
      "stayblz.session.user",
      JSON.stringify({ id: "member", username: "member", displayName: "Racing Member", role: "member" }),
    );
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") {
      if (opts?.hangSession) {
        await new Promise(() => undefined);
        return;
      }
      if (opts?.sessionDelayMs) await new Promise((resolve) => setTimeout(resolve, opts.sessionDelayMs));
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/picks") {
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
  return { hits, sessionFailed };
}

function defaultBoardHits(hits: { path: string; search: string }[]) {
  return hits.filter((hit) => hit.path === "/api/claim-game/board" && hit.search.includes("days=14"));
}

test("default Claim Game prefetch URL matches the default Race Entries request", async ({ page }) => {
  const { hits } = await install(page);
  await page.goto("/claim-game");
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => defaultBoardHits(hits).length).toBeGreaterThan(0);
  const prefetch = defaultBoardHits(hits)[0];
  expect(prefetch.search.replace(/^\?/, "")).toBe(DEFAULT_BOARD);
  expect(hits.some((hit) => hit.path === "/api/claim-game/board" && hit.search.includes("limit=60") && !hit.search.includes("days=14"))).toBe(false);

  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.locator(".cg-entries").getByText("Hot Filly")).toBeVisible();
  const raceEntries = defaultBoardHits(hits);
  expect(raceEntries.every((hit) => hit.search.replace(/^\?/, "") === DEFAULT_BOARD)).toBe(true);
});

test("switching Picks to Race Entries within 60s makes no new board request", async ({ page }) => {
  const { hits } = await install(page, { sessionDelayMs: 1200 });
  await page.goto("/claim-game");
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => defaultBoardHits(hits).length).toBeGreaterThan(0);
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.locator(".cg-entries").getByText("Hot Filly")).toBeVisible();
  await expect.poll(() => hits.filter((hit) => hit.path === "/api/auth/session").length).toBeGreaterThan(0);
  await page.waitForTimeout(1400);

  const before = defaultBoardHits(hits).length;
  await page.getByRole("tab", { name: "Top 20 Picks" }).click();
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  const switchAt = Date.now();
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.locator(".cg-entries").getByText("Hot Filly")).toBeVisible();
  await expect(page.getByText("Loading race entries…")).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(defaultBoardHits(hits).length).toBe(before);
  expect(Date.now() - switchAt).toBeLessThan(2000);
});

test("single-flight auth session does not self-abort in a loop", async ({ page }) => {
  test.setTimeout(45_000);
  const { hits, sessionFailed } = await install(page, { sessionDelayMs: 4500 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Still opening Claim Game…")).toHaveCount(0);
  await page.waitForTimeout(6000);
  const sessionHits = hits.filter((hit) => hit.path === "/api/auth/session");
  expect(sessionHits.length).toBe(1);
  expect(sessionFailed).toEqual([]);
  await expect(page.getByText("Still opening Claim Game…")).toHaveCount(0);
  await expect(page.getByText("Hot Filly")).toBeVisible();
});
