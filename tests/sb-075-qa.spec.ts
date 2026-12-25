import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SHOTS = "/opt/cursor/artifacts";

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function noOverflow(page: Page, width: number, route: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${route} horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
}

async function textWraps(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 1 && rect.height > 1);
      if (rects.length === 0) return { text: node.textContent ?? "", wraps: false };
      const top = Math.min(...rects.map((rect) => rect.top));
      return { text: (node.textContent ?? "").trim(), wraps: rects.some((rect) => rect.top - top > 6) };
    }),
  );
}

async function mockApp(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.ai.orb-welcome", "1");
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
  });
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({ alertSettings: true, alertPromptPushFirst1223: true, nominationsCalendar: true, barnAssistant: true });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path === "/api/inventory") {
      return json({
        items: [
          { id: "h1", horseName: "Fast Colt", breed: "Quarter Horse", status: "In training" },
          { id: "h2", horseName: "Night Owl", breed: "Quarter Horse", status: "Active" },
        ],
      });
    }
    if (path === "/api/ai/status") return json({ available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true });
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return json({ reminders: [], items: [], migrationPending: false });
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: false, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: null, devices: 0 },
        categories: [],
        push: { available: false, publicKey: null },
      });
    }
    if (path === "/api/notifications/alerts") return json({ items: [], unread: 0 });
    if (path === "/api/messages/unread") return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/alerts/prefs") return json({ prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({
        enabled: true,
        building: false,
        races: [],
        results: [],
        tracks: [{ name: "Los Alamitos Race Course (PCQHRA)" }],
        updatedAt: "2026-12-25T10:57:00.000Z",
      });
    }
    if (path === "/api/my-racing/race-watch") {
      return json({
        horses: [{
          key: "classic-legacy",
          name: "Classic Legacy",
          linked: true,
          raceData: { name: "Classic Legacy", code: "gallops" },
          coverImageId: null,
          lists: [{ kind: "owned", id: "h-classic", role: "lead" }],
          race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, nextEntry: { date: "2026-12-26", raceNumber: 4, track: "Los Alamitos Race Course" }, recent: [] },
        }],
        building: false,
        updatedAt: null,
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Supreme Q Racing",
        clients: 0,
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        recentPayments: [],
        settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
        merchant: { status: "active" },
      });
    }
    if (path === "/api/workspace/billing/assistant") {
      return json({ name: "Anna", welcome: "Hi, I'm Anna.", suggestedPrompts: ["Who owes me money?"], checklist: { steps: [], done: 0, total: 0 } });
    }
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    if (path === "/api/nominations/my-schedule") {
      return json({
        items: [{ deadlineId: "d1", raceId: "r1", raceName: "Dash for Cash", trackName: "Los Alamitos Race Course (PCQHRA)", dueOn: "2026-12-29", label: "Payment", passed: false }],
      });
    }
    if (path === "/api/billing/overview") return json({ methods: [], settings: { mode: "test" } });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") {
      return json({ rules: { allowedSexes: ["colt_horse", "filly_mare", "gelding"], blackType: "any", maxStarts: null, maxClaimPrice: null, maxAge: null } });
    }
    if (path === "/api/claim-game/picks") {
      const window = url.searchParams.get("window") || "today";
      return json({
        window,
        windowStart: "2026-12-25",
        windowEnd: window === "week" ? "2026-12-31" : "2026-12-25",
        weekStart: "2026-12-25",
        weekEnd: "2026-12-31",
        windowDays: 7,
        poolSize: 186,
        windowPoolSize: 24,
        evaluatedDates: ["2026-12-25"],
        nextActiveRacingDate: null,
        todayPickCount: 20,
        tomorrowPickCount: 20,
        weekPickCount: 20,
        windows: {
          today: { start: "2026-12-25", end: "2026-12-25", pickCount: 20, poolSize: 24, dates: ["2026-12-25"] },
          tomorrow: { start: "2026-12-26", end: "2026-12-26", pickCount: 20, poolSize: 31, dates: ["2026-12-26"] },
          week: { start: "2026-12-25", end: "2026-12-31", pickCount: 20, poolSize: 186, dates: ["2026-12-25"] },
        },
        picks: [{
          id: "today-1",
          horseName: "Classic Legacy",
          track: "Los Alamitos Race Course",
          raceNumber: 5,
          raceDate: "2026-12-25",
          claimingPrice: 10000,
          claimingLabel: "CLAIM FOR $10,000",
          sex: "F",
          age: 4,
          whySummary: "Entered for a claiming tag.",
        }],
        nearMisses: [],
        updatedAt: "2026-12-25T18:00:00.000Z",
        emptyReason: "",
      });
    }
    if (path === "/api/claim-game/board") return json({ tiers: [], totalEntries: 0 });
    if (path === "/api/claim-game/profile") return json({ profile: {} });
    if (path === "/api/claim-game/watchlist") {
      return json({
        watchlist: [
          { id: "w1", horseName: "Classic Legacy", horseKey: "classic-legacy" },
          { id: "w2", horseName: "Night Owl", horseKey: "night-owl" },
        ],
      });
    }
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    if (path === "/api/community/me") return json({ settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: null });
    return json({});
  });
}

test("SB-075 mobile polish keeps billing tabs, claim-game labels, stacked prompt, and orb clearance", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await mockApp(page);

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 400, height: 985 },
  ] as const) {
    const { width, height } = viewport;
    await page.setViewportSize({ width, height });
    await page.goto("/dashboard");
    const prompt = page.locator("#shell-note-slot").locator(".as-prompt");
    await expect(prompt).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole("heading", { name: /Want an alert when Classic Legacy runs/ })).toBeVisible();
    const headingBox = await prompt.locator("h2").boundingBox();
    const actionBox = await prompt.getByRole("button", { name: /Turn on push alerts/ }).boundingBox();
    expect(headingBox && actionBox).toBeTruthy();
    expect(actionBox!.y, `prompt stacked at ${width}`).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height - 1);
    expect(actionBox!.width).toBeGreaterThan(headingBox!.width * 0.7);
    await noOverflow(page, width, "/dashboard");
    await page.screenshot({ path: `${SHOTS}/sb075-dashboard-prompt-${width}.png` });

    const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
    await expect(orb).toBeVisible();
    const orbBox = await orb.boundingBox();
    expect(orbBox).toBeTruthy();
    expect(orbBox!.width, `orb width at ${width}`).toBeGreaterThanOrEqual(44);
    expect(orbBox!.height, `orb height at ${width}`).toBeGreaterThanOrEqual(44);
    expect(orbBox!.width, `orb compact width at ${width}`).toBeLessThanOrEqual(50);
    const tabbar = page.locator(".gx-tabbar");
    await expect(tabbar).toBeVisible();
    const tabbarBox = await tabbar.boundingBox();
    expect(tabbarBox).toBeTruthy();
    expect(orbBox!.y + orbBox!.height, `orb above tab bar at ${width}`).toBeLessThanOrEqual(tabbarBox!.y + 1);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const mainPad = await page.locator(".gx-main").evaluate((node) => parseFloat(getComputedStyle(node).paddingBottom));
    expect(mainPad, `gx-main bottom padding at ${width}`).toBeGreaterThanOrEqual(tabbarBox!.height + orbBox!.height);
    const updated = page.getByText(/Updated /).first();
    if ((await updated.count()) > 0 && (await updated.isVisible())) {
      const updatedBox = await updated.boundingBox();
      if (updatedBox) expect(boxesOverlap(updatedBox, orbBox!), `dashboard updated text vs orb at ${width}`).toBe(false);
    }

    await page.goto("/workspace/billing");
    const billingNav = page.getByRole("navigation", { name: "Billing sections" });
    await expect(billingNav).toBeVisible({ timeout: 12_000 });
    for (const label of ["Overview", "Clients", "Invoices", "Charges", "Payouts", "Settings"]) {
      const tab = billingNav.getByRole("link", { name: label });
      await expect(tab).toBeVisible();
      const box = await tab.boundingBox();
      expect(box, `${label} box at ${width}`).toBeTruthy();
      expect(box!.x, `${label} left at ${width}`).toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width, `${label} right at ${width}`).toBeLessThanOrEqual(width + 1);
    }
    const settings = billingNav.getByRole("link", { name: "Settings" });
    const settingsBox = await settings.boundingBox();
    expect(settingsBox!.width).toBeGreaterThan(40);
    await expect(billingNav).not.toHaveClass(/has-more/);
    await noOverflow(page, width, "/workspace/billing");
    await page.screenshot({ path: `${SHOTS}/sb075-billing-${width}.png` });

    await page.goto("/claim-game");
    await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole("tab", { name: /My Targets/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Tomorrow (20)" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "This Week (20)" })).toBeVisible();
    const wrappedTabs = await textWraps(page, ".cg-tab, .cg-day-tab");
    for (const tab of wrappedTabs) {
      expect(tab.wraps, `${tab.text} wrapped at ${width}`).toBe(false);
    }
    const nowrap = await page.locator(".cg-tab, .cg-day-tab").evaluateAll((nodes) =>
      nodes.every((node) => getComputedStyle(node).whiteSpace === "nowrap"),
    );
    expect(nowrap, `claim-game tabs nowrap at ${width}`).toBe(true);
    await noOverflow(page, width, "/claim-game");
    await page.screenshot({ path: `${SHOTS}/sb075-claim-game-${width}.png` });

    await page.goto("/workspace");
    await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible({ timeout: 12_000 });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const workspaceOrb = await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox();
    const track = page.getByText(/Los Alamitos Race Course/).first();
    if ((await track.count()) > 0 && (await track.isVisible()) && workspaceOrb) {
      const trackBox = await track.boundingBox();
      if (trackBox) expect(boxesOverlap(trackBox, workspaceOrb), `workspace track vs orb at ${width}`).toBe(false);
    }
    await noOverflow(page, width, "/workspace");
    await page.screenshot({ path: `${SHOTS}/sb075-workspace-${width}.png` });
    await page.evaluate(() => {
      localStorage.removeItem("stayblz.alerts.promptDismissedAt");
      sessionStorage.clear();
    });
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const desktopPrompt = page.locator("#shell-note-slot").locator(".as-prompt");
  await expect(desktopPrompt).toBeVisible({ timeout: 12_000 });
  const desktopHeading = await desktopPrompt.locator("h2").boundingBox();
  const desktopAction = await desktopPrompt.getByRole("button", { name: /Turn on push alerts/ }).boundingBox();
  expect(desktopHeading && desktopAction).toBeTruthy();
  expect(desktopAction!.x, "desktop prompt stays a horizontal row").toBeGreaterThan(desktopHeading!.x + 40);
  expect(Math.abs(desktopAction!.y - desktopHeading!.y), "desktop prompt heading and action share a row").toBeLessThan(28);
  const desktopOrb = await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox();
  expect(desktopOrb!.width).toBeGreaterThanOrEqual(56);
  await noOverflow(page, 1280, "/dashboard");

  await page.goto("/workspace/billing");
  await expect(page.getByRole("navigation", { name: "Billing sections" }).getByRole("link", { name: "Settings" })).toBeVisible();
  await noOverflow(page, 1280, "/workspace/billing");

  await page.goto("/claim-game");
  await expect(page.getByRole("tab", { name: "This Week (20)" })).toBeVisible({ timeout: 12_000 });
  await noOverflow(page, 1280, "/claim-game");
  await page.screenshot({ path: `${SHOTS}/sb075-desktop-1280.png` });
});
