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

async function mockApp(page: Page) {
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
    if (path === "/api/inventory") return json({ items: [] });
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
        horses: [{
          key: "daybreak",
          name: "Daybreak",
          linked: true,
          raceData: { name: "Daybreak", code: "gallops" },
          coverImageId: null,
          lists: [{ kind: "owned", id: "h-day", role: "lead" }],
          race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, nextEntry: { date: "2026-12-26", raceNumber: 4, track: "Test Park" }, recent: [] },
        }],
        building: false,
        updatedAt: null,
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/community/me") return json({ settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: null });
    if (path === "/api/community/feed" || path === "/api/community/feed/following") {
      return json({
        posts: [{
          id: "33333333-3333-4333-8333-333333333333",
          kind: "update",
          body: "Morning gallop.",
          result: null,
          visibility: "members",
          createdAt: "2026-12-24T15:00:00Z",
          editedAt: null,
          mine: false,
          author: { id: "44444444-4444-4444-8444-444444444444", name: "Sam Seller", headline: "" },
          horse: null,
          images: [],
          imageUrls: ["/images/racing-editorial.jpg"],
          likes: 0,
          liked: false,
          comments: 0,
        }],
        next: null,
      });
    }
    if (path === "/api/community/feed/new") return json({ count: 0 });
    if (path === "/api/community/people") return json({ people: [], page: 1, hasNext: false });
    if (path === "/api/auction/sales") {
      return json({
        sales: [{ id: "sale-mixed", name: "Mixed Sale", house: "Sample House", breed: "thoroughbred", year: 2026, start_date: "2026-12-20", hip_count: 12 }],
      });
    }
    if (path === "/api/claim-game/status") return json({ available: true, hasAccess: false, complimentary: false });
    return json({});
  });
}

async function assertPromptClear(page: Page, content: string, width: number) {
  const prompt = page.getByRole("dialog", { name: /Want an alert when Daybreak runs/ });
  await expect(prompt).toBeVisible({ timeout: 12_000 });
  await expect(page.locator("#shell-note-slot").locator(".as-prompt")).toBeVisible();
  await expect(page.locator(".as-backdrop")).toHaveCount(0);
  await expect(prompt).not.toHaveAttribute("aria-modal", "true");
  expect(await prompt.evaluate((node) => getComputedStyle(node).position)).toBe("static");
  const promptBox = await prompt.boundingBox();
  expect(promptBox).toBeTruthy();
  const pageContent = page.locator(content).first();
  await expect(pageContent).toBeVisible();
  const contentBox = await pageContent.boundingBox();
  expect(contentBox).toBeTruthy();
  expect(boxesOverlap(promptBox!, contentBox!), `page content overlap at ${width}`).toBe(false);
  for (const [selector, name] of [
    [".gx-content", "main column"],
    [".gx-sidebar", "sidebar"],
    [".nt-stack", "notification toasts"],
    ['[aria-label="Ask Stayblz AI"]', "Stayblz AI orb"],
    ['[aria-label="Stayblz AI message"]', "AI tip"],
  ] as const) {
    const other = await visibleBox(page, selector);
    if (!other || other.width < 2 || other.height < 2) continue;
    expect(boxesOverlap(promptBox!, other), `${name} overlap at ${width}`).toBe(false);
  }
  const note = page.getByRole("note", { name: "Turn on notifications" });
  if ((await note.count()) > 0 && (await note.isVisible())) {
    const noteBox = await note.boundingBox();
    expect(noteBox).toBeTruthy();
    expect(boxesOverlap(noteBox!, contentBox!), `notification note content overlap at ${width}`).toBe(false);
    const orb = await visibleBox(page, '[aria-label="Ask Stayblz AI"]');
    if (orb) expect(boxesOverlap(noteBox!, orb), `notification note orb overlap at ${width}`).toBe(false);
  }
}

test("in-flow prompts stay clear of Challenge, Feeds, and Auctions content", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await mockApp(page);
  const pages = [
    { path: "/challenge", ready: "Live Activity", content: ".sq-ticker", shot: "challenge" },
    { path: "/community", ready: "Morning gallop.", content: ".cm-photos img", shot: "community" },
    { path: "/auctions", ready: "Mixed Sale", content: ".auc-sale", shot: "auctions" },
  ] as const;
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    for (const item of pages) {
      await page.goto(item.path);
      await expect(page.getByText(item.ready).first()).toBeVisible({ timeout: 12_000 });
      await assertPromptClear(page, item.content, width);
      await page.screenshot({ path: `${SHOTS}/sb071-${item.shot}-${width}.png` });
      await page.evaluate(() => {
        localStorage.removeItem("stayblz.alerts.promptDismissedAt");
        sessionStorage.clear();
      });
    }
  }
});
