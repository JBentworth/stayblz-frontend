import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "admin",
  platformRole: "admin",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const preview = {
  confirmPhrase: "DELETE",
  reauth: { password: true, recentSessionMinutes: 15 },
  subscriptions: [],
  sharedStables: [],
  horsesKeptForOthers: [],
  blockers: [],
};

const person = (over: Record<string, unknown> = {}) => ({
  id: "46d0eadd-6c2c-471c-bfce-13df65cd6ac3",
  name: "Angel Canales",
  headline: "Stayblz member",
  me: false,
  horses: 1,
  starts: 21,
  wins: 7,
  earningsCents: 6839800,
  followers: 3,
  followingCount: 1,
  posts: 22,
  isFollowing: true,
  followsYou: true,
  inventoryOpen: true,
  lastActive: null,
  joinedAt: "2026-11-01T00:00:00Z",
  ...over,
});

async function signedIn(
  page: Page,
  options: { deletionDelayMs?: number; deletionFailOnce?: boolean; alertSettings?: boolean } = {},
) {
  let holdDeletion = options.deletionFailOnce === true;
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.alerts.defaultsOn", "1");
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { accountDeletion: true, alertSettings: options.alertSettings !== false, sms: true, barnAssistant: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [
            { key: "racing", label: "Racing you follow", description: "Entries, scratches, results and workouts for horses and people you follow. Choose which ones in My racing.", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "live_racing", label: "Live racing", description: "Stayblz TV going live, and a followed horse close to post.", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "follows", label: "Follows", description: "Someone followed your horse, your profile, or your farm.", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "community", label: "Community", description: "Likes and comments on your posts.", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "security", label: "Account security", description: "A sign-in from a new device.", level: "all", default: "all", min: "all", ownSwitches: false },
          ],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/alerts/prefs") return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } });
    if (path === "/api/my-racing/preferences") return route.fulfill({ json: { preferences: { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: true } } });
    if (path === "/api/sms/alerts") return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
    if (path === "/api/me/deletion" && req.method() === "GET") {
      if (holdDeletion) await new Promise((resolve) => setTimeout(resolve, options.deletionDelayMs ?? 9_500));
      return route.fulfill({ json: preview });
    }
    if (path === "/api/billing/overview") {
      return route.fulfill({
        json: {
          settings: { mode: "test", enforcePaywalls: false },
          provider: { name: "test", live: false },
          profile: null,
          methods: [],
          subscriptions: [],
          features: [],
          trialUsed: [],
          bills: [],
          autopay: [],
          billers: [],
          catalog: [
            { id: "listing_feature_7", kind: "product", family: "marketplace", name: "Featured listing - 7 days", description: "Shows first.", amount: 999, currency: "usd", interval: null, trialDays: 0, features: [], effect: "marketplace_feature", effectDays: 7 },
            { id: "stallion_feature_7", kind: "product", family: "stallions", name: "Featured stallion - 7 days", description: "Your stallion shows first in Stayblz Stallions with a Featured tag for 7 days.", amount: 999, currency: "usd", interval: null, trialDays: 0, features: [], effect: "stallion_feature", effectDays: 7 },
            { id: "stallion_feature_30", kind: "product", family: "stallions", name: "Featured stallion - 30 days", description: "Your stallion shows first in Stayblz Stallions with a Featured tag for 30 days.", amount: 2999, currency: "usd", interval: null, trialDays: 0, features: [], effect: "stallion_feature", effectDays: 30 },
          ],
        },
      });
    }
    if (path === "/api/billing/consents") {
      return route.fulfill({
        json: {
          consents: [
            {
              id: "c1",
              title: "Stayblz Bank & Profit Linking — $9.00 per month per barn",
              stableName: "Supreme Q Racing",
              priceSummary: "Stayblz Bank & Profit Linking — $9.00 per month per barn · 2026-12-17",
              termsVersion: "bank-link-v1",
              acceptedAt: "2026-12-26T18:00:00Z",
              status: "saved",
            },
            {
              id: "c2",
              title: "Card processing fee",
              stableName: "Stayblz",
              priceSummary: "Credit-card processing fee 30 cents on a 1000 cent invoice.",
              termsVersion: "card-surcharge",
              acceptedAt: "2026-12-26T18:00:00Z",
              status: "saved",
            },
          ],
        },
      });
    }
    if (path === "/api/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
          person: person({ id: member.id, name: "Member User", me: true, earningsCents: 0 }),
        },
      });
    }
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [], next: null } });
    if (path === "/api/community/people") {
      const url = new URL(req.url());
      const sort = url.searchParams.get("sort");
      if (sort === "earnings") {
        return route.fulfill({
          json: {
            people: [
              person({ earningsCents: 6839800 }),
              person({ id: "jasmin-1", name: "Jasmin Mascarinas", earningsCents: 200, horses: 0, wins: 0, followers: 2 }),
            ],
            page: 1,
            hasNext: false,
          },
        });
      }
      return route.fulfill({
        json: {
          people: [person({ id: "jasmin-1", name: "Jasmin Mascarinas", earningsCents: 200, horses: 0, wins: 0, followers: 2 })],
          page: 1,
          hasNext: false,
        },
      });
    }
    if (path === "/api/community/people/jasmin-1") {
      return route.fulfill({ json: { person: person({ id: "jasmin-1", name: "Jasmin Mascarinas", earningsCents: 200, horses: 0, wins: 0, followers: 2 }) } });
    }
    if (path.startsWith("/api/community/people/")) {
      return route.fulfill({ json: { person: person() } });
    }
    if (path.includes("/horses") && path.startsWith("/api/community/people/")) return route.fulfill({ json: { horses: [], restricted: false } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return {
    releaseDeletion: () => {
      holdDeletion = false;
    },
  };
}

test("deletion preview times out with retry and does not hang", async ({ page }) => {
  const session = await signedIn(page, { deletionFailOnce: true, deletionDelayMs: 9_500 });
  await page.goto("/account/security");
  await expect(page.getByRole("alert")).toContainText("took too long", { timeout: 12_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  session.releaseDeletion();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "What will be deleted" })).toBeVisible();
});

test("notifications rename overlapping alerts and hide true duplicates", async ({ page }) => {
  await signedIn(page);
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "What to send" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Horses you follow" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Horses about to run" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Everything else" })).toHaveCount(0);
  await expect(page.getByText("These can also arrive by text when Text message is on.")).toHaveCount(0);
  await expect(page.getByText("My racingThese")).toHaveCount(0);
});

test("everything else keeps distinct follower and TV labels when alert settings are off", async ({ page }) => {
  await signedIn(page, { alertSettings: false });
  await page.goto("/account/notifications");
  const rest = page.locator("section").filter({ has: page.getByRole("heading", { name: "Everything else" }) });
  await expect(rest.getByText("New followers")).toBeVisible();
  await expect(rest.getByText("Stayblz TV live")).toBeVisible();
  await expect(rest.getByText("Horses you follow")).toBeVisible();
  await expect(rest.getByText("Racing you follow")).toHaveCount(0);
});

test("billing overview, add-ons, consents, and admin button stay aligned", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/billing");
  await expect(page.getByText("No paid Stayblz features yet.")).toBeVisible();
  await expect(page.getByText("Nothing paid yet.")).toHaveCount(0);
  await expect(page.getByText("$0.30")).toBeVisible();
  await expect(page.getByText("$10.00")).toBeVisible();
  await expect(page.getByText("card-surcharge")).toHaveCount(0);
  await expect(page.getByText("2026-12-17")).toHaveCount(0);
  await expect(page.getByText("Dec 17, 2026")).toBeVisible();
  const admin = page.getByRole("link", { name: "Billing admin" });
  const card = page.locator(".bl-card").first();
  const adminBox = await admin.boundingBox();
  const cardBox = await card.boundingBox();
  expect(adminBox && cardBox).toBeTruthy();
  expect(Math.abs((adminBox!.x + adminBox!.width) - (cardBox!.x + cardBox!.width))).toBeLessThanOrEqual(8);

  await page.goto("/billing/plans");
  await expect(page.getByRole("link", { name: "Choose a stallion" }).first()).toHaveAttribute("href", "/stallions/manage");
  await expect(page.getByText("use Feature this stallion on his page").first()).toBeVisible();
  const listingPrice = page.locator(".bl-list > li").filter({ hasText: "Featured listing - 7 days" }).locator(".bl-amount");
  const stallionPrice = page.locator(".bl-list > li").filter({ hasText: "Featured stallion - 7 days" }).locator(".bl-amount");
  const listingBox = await listingPrice.boundingBox();
  const stallionBox = await stallionPrice.boundingBox();
  expect(listingBox && stallionBox).toBeTruthy();
  expect(Math.abs(listingBox!.x - stallionBox!.x)).toBeLessThanOrEqual(4);
});

test("member profile name sits below the cover at desktop and 390px", async ({ page }) => {
  await signedIn(page);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/community/people/46d0eadd-6c2c-471c-bfce-13df65cd6ac3");
    const name = page.getByRole("heading", { name: "Angel Canales" });
    await expect(name).toBeVisible();
    const overlap = await page.evaluate(() => {
      const banner = document.querySelector(".cm-member-banner");
      const heading = document.querySelector(".cm-member-id h1");
      if (!banner || !heading) return 999;
      return heading.getBoundingClientRect().top - banner.getBoundingClientRect().bottom;
    });
    expect(overlap, `name clears the banner at ${width}px`).toBeGreaterThanOrEqual(0);
  }
});

test("top earners and Members show the same listed earnings", async ({ page }) => {
  await signedIn(page);
  await page.goto("/community");
  const earners = page.locator("section").filter({ has: page.getByRole("heading", { name: "Top earners" }) });
  await expect(earners.getByText("Angel Canales")).toBeVisible();
  await expect(earners.getByText("Jasmin Mascarinas")).toBeVisible();
  await expect(earners.getByText("$2")).toBeVisible();
  await page.goto("/community?tab=members");
  const jasmin = page.locator("article").filter({ hasText: "Jasmin Mascarinas" });
  await expect(jasmin.getByText("$2")).toBeVisible();
});
