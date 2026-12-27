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

async function visibleBox(page: Page, selector: string) {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0 || !(await loc.isVisible())) return null;
  return loc.boundingBox();
}

async function assertNoOverlap(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
  label: string,
  width: number,
) {
  const targets: Array<[string, string]> = [
    [".gx-content", "page content"],
    [".gx-sidebar", "sidebar"],
    [".gd-spot-ai", "Race briefing"],
    [".nt-stack", "notification toasts"],
    ['[aria-label="Ask Stayblz AI"]', "Stayblz AI orb"],
    ['[aria-label="Stayblz AI message"]', "AI tip"],
  ];
  for (const [selector, name] of targets) {
    const other = await visibleBox(page, selector);
    if (!other || other.width < 2 || other.height < 2) continue;
    expect(boxesOverlap(box, other), `${label} ${name} overlap at ${width}`).toBe(false);
  }
}

async function mockApp(page: Page, options: { prompt?: boolean; inventory?: "ok" | "fail" } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.ai.orb-welcome", "1");
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ alertSettings: true, alertPromptPushFirst1223: true, nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path === "/api/inventory") {
      if (options.inventory === "fail") return json({ error: "Stable records are unavailable. Please try again." }, 503);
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
    if (path === "/api/stayblz-data/formfav/overview") return json({ enabled: true, building: false, races: [], results: [], tracks: [], updatedAt: null });
    if (path === "/api/my-racing/race-watch") {
      return json({
        horses: options.prompt
          ? [{
              key: "daybreak",
              name: "Daybreak",
              linked: true,
              raceData: { name: "Daybreak", code: "gallops" },
              coverImageId: null,
              lists: [{ kind: "owned", id: "h-day", role: "lead" }],
              race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, nextEntry: { date: "2026-12-26", raceNumber: 4, track: "Test Park" }, recent: [] },
            }]
          : [],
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
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/billing/overview") return json({ methods: [], settings: { mode: "test" } });
    if (path === "/api/claim-game/status") return json({ available: true, hasAccess: false, complimentary: false });
    return json({});
  });
}

test("dashboard push prompt stays clear of Race briefing and the Stayblz AI orb", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await mockApp(page, { prompt: true });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
    const prompt = page.getByRole("dialog", { name: /Want an alert when Daybreak runs/ });
    await expect(prompt).toBeVisible({ timeout: 12_000 });
    await expect(page.locator("#shell-note-slot").getByRole("dialog", { name: /Want an alert when Daybreak runs/ })).toBeVisible();
    await expect(page.locator(".as-backdrop")).toHaveCount(0);
    await expect(prompt).not.toHaveAttribute("aria-modal", "true");
    expect(await prompt.evaluate((node) => getComputedStyle(node).position)).toBe("static");
    const promptBox = await prompt.boundingBox();
    const briefing = page.locator(".gd-spot-ai");
    await expect(briefing).toBeVisible();
    const briefingBox = await briefing.boundingBox();
    const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
    await expect(orb).toBeVisible();
    const orbBox = await orb.boundingBox();
    expect(promptBox && briefingBox && orbBox).toBeTruthy();
    expect(boxesOverlap(promptBox!, briefingBox!), `Race briefing overlap at ${width}`).toBe(false);
    expect(boxesOverlap(promptBox!, orbBox!), `Stayblz AI orb overlap at ${width}`).toBe(false);
    await assertNoOverlap(page, promptBox!, "push prompt", width);
    const note = page.getByRole("note", { name: "Turn on notifications" });
    await expect(note).toBeVisible({ timeout: 12_000 });
    const noteBox = await note.boundingBox();
    expect(noteBox).toBeTruthy();
    await assertNoOverlap(page, noteBox!, "notification note", width);
    await page.screenshot({ path: `${SHOTS}/sb066-dashboard-prompt-${width}.png` });
    await page.evaluate(() => {
      localStorage.removeItem("stayblz.alerts.promptDismissedAt");
      sessionStorage.clear();
    });
  }
});

test("workspace Turn on notifications stays clear of the Stayblz AI tip and orb", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await mockApp(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/workspace");
    const note = page.getByRole("note", { name: "Turn on notifications" });
    await expect(note).toBeVisible({ timeout: 12_000 });
    await expect(page.locator("#shell-note-slot").getByRole("note", { name: "Turn on notifications" })).toBeVisible();
    await expect(page.locator("#page-note-slot")).toHaveCount(0);
    expect(await note.evaluate((node) => getComputedStyle(node).position)).not.toBe("fixed");
    const noteBox = await note.boundingBox();
    const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
    await expect(orb).toBeVisible();
    const orbBox = await orb.boundingBox();
    const bubble = page.getByRole("note", { name: "Stayblz AI message" });
    const bubbleVisible = (await bubble.count()) > 0 && (await bubble.isVisible());
    const bubbleBox = bubbleVisible ? await bubble.boundingBox() : null;
    expect(noteBox && orbBox).toBeTruthy();
    expect(boxesOverlap(noteBox!, orbBox!), `orb overlap at ${width}`).toBe(false);
    if (bubbleBox) expect(boxesOverlap(noteBox!, bubbleBox), `AI tip overlap at ${width}`).toBe(false);
    await assertNoOverlap(page, noteBox!, "notification note", width);
    await page.screenshot({ path: `${SHOTS}/sb066-workspace-notify-${width}.png` });
  }
});

test("workspace barn and stable horse counts match the inventory roster", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horses in barn/ })).toContainText("2");
  await expect(page.locator("#stable-activity").getByRole("link", { name: "2 Horses in stable" })).toBeVisible();
});

test("a failed inventory read does not show a stale zero horse count", async ({ page }) => {
  await mockApp(page, { inventory: "fail" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horses in barn/ })).toContainText("—");
  await expect(page.locator("#stable-activity").getByRole("link", { name: "— Horses in stable" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horses in barn/ })).not.toContainText(/^0$/);
});
