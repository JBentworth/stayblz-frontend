import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const COVER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function signIn(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  }, member);
}

function json(route: { fulfill: (body: { json: unknown; status?: number }) => Promise<void> }, body: unknown, status = 200) {
  return route.fulfill({ status, json: body });
}

test("billing starts overview and consents in parallel on mount", async ({ page }) => {
  await signIn(page);
  const started: { path: string; at: number }[] = [];
  let overviewDone = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    started.push({ path, at: Date.now() });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json(route, { user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(route, { barnAssistant: false });
    if (path === "/api/billing/overview") {
      await new Promise((resolve) => setTimeout(resolve, 700));
      overviewDone = Date.now();
      return json(route, {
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
        catalog: [],
      });
    }
    if (path === "/api/billing/consents") return json(route, { consents: [] });
    if (path === "/api/pay/processor") return json(route, { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } });
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  const opened = Date.now();
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "My bills & plans", exact: true })).toBeVisible();
  await expect.poll(() => started.some((row) => row.path === "/api/billing/overview")).toBe(true);
  await expect.poll(() => started.some((row) => row.path === "/api/billing/consents")).toBe(true);
  const overviewAt = started.find((row) => row.path === "/api/billing/overview")!.at;
  const consentsAt = started.find((row) => row.path === "/api/billing/consents")!.at;
  expect(Math.abs(consentsAt - overviewAt)).toBeLessThan(400);
  expect(consentsAt - opened).toBeLessThan(2000);
  await expect.poll(() => overviewDone).toBeGreaterThan(0);
  expect(consentsAt).toBeLessThan(overviewDone);
  await expect(page.getByRole("heading", { name: "Your billing & feature authorizations" })).toBeVisible();
});

test("nominations starts races and filters without waiting on my-schedule", async ({ page }) => {
  await signIn(page);
  const started: { path: string; search: string; at: number }[] = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    started.push({ path: url.pathname, search: url.search, at: Date.now() });
    if (url.pathname === "/api/auth/session" || url.pathname === "/api/auth/me") return json(route, { user: member, passSeconds: 3600 });
    if (url.pathname === "/api/features") return json(route, { nominationsCalendar: true });
    if (url.pathname === "/api/nominations/my-schedule") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return json(route, { items: [] });
    }
    if (url.pathname === "/api/nominations/races") return json(route, { total: 0, races: [] });
    if (url.pathname === "/api/nominations/filters") return json(route, { states: [], tracks: [], unmapped: [], unsetBreed: 0 });
    if (url.pathname === "/api/community/me") return json(route, { person: { id: ME, name: "Member User" }, settings: {} });
    if (url.pathname === "/api/workspaces") return json(route, { stables: [] });
    if (url.pathname.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (url.pathname.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  const opened = Date.now();
  await page.goto("/nominations");
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
  await expect.poll(() => started.some((row) => row.path === "/api/nominations/races")).toBe(true);
  await expect.poll(() => started.some((row) => row.path === "/api/nominations/filters")).toBe(true);
  const racesAt = started.find((row) => row.path === "/api/nominations/races")!.at - opened;
  const filtersAt = started.find((row) => row.path === "/api/nominations/filters")!.at - opened;
  expect(racesAt).toBeLessThan(1500);
  expect(filtersAt).toBeLessThan(1500);
  expect(Math.abs(filtersAt - racesAt)).toBeLessThan(500);
  const schedule = started.find((row) => row.path === "/api/nominations/my-schedule" && !row.search.includes("window="));
  if (schedule) expect(filtersAt).toBeLessThan(schedule.at - opened + 50);
  await expect(page.getByRole("tab", { name: "Shop" })).toBeVisible();
});

test("account horses starts above-the-fold cover photos as soon as the list resolves", async ({ page }) => {
  await signIn(page);
  const started: { path: string; at: number }[] = [];
  let horsesDone = 0;
  let caringDone = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    started.push({ path, at: Date.now() });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json(route, { user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(route, { ownershipStates: true, nominationsCalendar: false });
    if (path === "/api/community/me") {
      return json(route, {
        person: { id: ME, name: "Member User", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
        settings: { inventoryVisibility: "members", showEarnings: true, listed: true, headline: "" },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      horsesDone = Date.now();
      return json(route, {
        horses: [{
          id: "horse-1",
          ownerId: ME,
          name: "Flashin The Moon",
          breed: "Quarter Horse",
          sex: "mare",
          foaledYear: 2020,
          color: "",
          sire: "Sire",
          dam: "Dam",
          damSire: "Dam Sire",
          status: "racing",
          trainer: "",
          location: "",
          description: "",
          visibility: "members",
          coverImageId: COVER,
          imageCount: 1,
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
          mine: true,
        }],
        restricted: false,
      });
    }
    if (path === "/api/provider-invites/horses") {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      caringDone = Date.now();
      return json(route, { horses: [] });
    }
    if (path === "/api/community/horse-invites") return json(route, { invites: [] });
    if (path === `/api/community/media/horse/${COVER}`) {
      return route.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") });
    }
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "My horses" })).toBeVisible();
  await expect.poll(() => started.some((row) => row.path === `/api/community/media/horse/${COVER}`)).toBe(true);
  const photoAt = started.find((row) => row.path === `/api/community/media/horse/${COVER}`)!.at;
  await expect.poll(() => horsesDone).toBeGreaterThan(0);
  expect(photoAt - horsesDone).toBeLessThan(500);
  if (caringDone) expect(photoAt).toBeLessThan(caringDone);
  const img = page.locator(".cm-horse-media img").first();
  await expect(img).toHaveAttribute("loading", "eager");
  await expect(img).toHaveAttribute("fetchpriority", "high");
});

test("challenge leaderboard does not request the payout ledger on first paint", async ({ page }) => {
  await signIn(page);
  const hits: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    hits.push(path);
    if (path === "/api/auth/session" || path === "/api/auth/me") return json(route, { user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(route, {});
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "2YO Colts & Geldings" })).toHaveAttribute("aria-selected", "true");
  expect(hits.some((path) => path.includes("/api/challenge/payout-ledger"))).toBe(false);
});
