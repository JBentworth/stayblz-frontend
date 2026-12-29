import { test, expect, type Page } from "@playwright/test";

// Mocked APIs: these tests prove the Marketplace Followed horses tab, not the live racing index.
const ME = "11111111-1111-4111-8111-111111111111";
const LISTING = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const listing = {
  id: LISTING,
  name: "Northern Ledger",
  price: 45000,
  breed: "thoroughbred",
  discipline: "flat-racing",
  type: "racehorse",
  gender: "gelding",
  color: "bay",
  age: 4,
  heightIn: 66,
  location: "Lexington, Kentucky",
  sellerName: "Alice Seller",
  mine: false,
  createdAt: "2026-11-10T12:00:00Z",
  updatedAt: "2026-11-10T12:00:00Z",
  photoCount: 0,
  videoCount: 0,
  documentCount: 0,
};

const raceRow = (name: string, followers: number) => ({
  name,
  code: "gallops",
  countries: ["us"],
  starts: 3,
  wins: 1,
  places: 2,
  lastStart: { date: day(-5), track: "Parx", slug: "parx", position: 2 },
  nextEntry: { date: day(0), track: "Parx", slug: "parx", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 4, startTime: null },
  jockey: "J. Acosta",
  trainer: "Bob Smith",
  followers,
  trackingId: null,
});

const memberHorse = {
  id: "77777777-7777-4777-8777-777777777777",
  ownerId: "x",
  name: "Popular Pony",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2020,
  color: "bay",
  sire: "Into Mischief",
  dam: "Take Charge",
  status: "racing",
  trainer: "Bob Smith",
  location: "",
  description: "",
  visibility: "public",
  coverImageId: null,
  stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: 120000, lastRace: null },
  mine: false,
  raceData: null,
  createdAt: "2026-11-01T12:00:00Z",
  updatedAt: "2026-11-01T12:00:00Z",
  images: [],
  records: [],
  owner: { id: "x", name: "Sam", headline: "", isFollowing: false, me: false },
  followers: 7,
};

async function mockApp(page: Page, { theme = "light" }: { theme?: "light" | "dark" } = {}) {
  const follows: string[] = [];
  await page.addInitScript((nextTheme: string) => {
    localStorage.setItem("stayblz.theme", nextTheme);
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  }, theme);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "rita", displayName: "Rita Racer", role: "member" } } });
    }
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/features") return route.fulfill({ json: { alertSettings: true } });
    if (path === "/api/marketplace/listings" && method === "GET") {
      const breed = url.searchParams.get("breed");
      const shown = !breed || listing.breed === breed ? [listing] : [];
      return route.fulfill({ json: { listings: shown, more: false } });
    }
    const one = path.match(/^\/api\/marketplace\/listings\/([^/]+)$/);
    if (one && method === "GET") {
      if (one[1] !== LISTING) return route.fulfill({ status: 404, json: { error: "Listing not found." } });
      return route.fulfill({ json: { listing: { ...listing, media: [], documents: [] } } });
    }
    if (path === "/api/community/public-horses/breeds") return route.fulfill({ json: { breeds: [] } });
    if (path === "/api/community/public-horses") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const horses = memberHorse.name.toLowerCase().includes(q) ? [memberHorse] : [];
      return route.fulfill({ json: { horses, next: null } });
    }
    if (path === "/api/my-racing/virtual/racing-horses") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const records = [raceRow("Lucky Star", 12), raceRow("Other One", 4)].filter((row) => row.name.toLowerCase().includes(q));
      return route.fulfill({
        json: {
          building: false,
          updatedAt: new Date().toISOString(),
          coverage: { from: day(-29), to: day(2) },
          records,
          nextOffset: null,
          total: records.length,
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") {
      const name = url.searchParams.get("formfavName") ?? url.searchParams.get("communityHorseId") ?? "";
      return route.fulfill({ json: { added: follows.includes(name), id: follows.includes(name) ? "tracked-1" : null } });
    }
    if (path === "/api/my-racing/virtual" && method === "POST") {
      const body = request.postDataJSON() as { formfavName?: string; communityHorseId?: string };
      follows.push(body.formfavName ?? body.communityHorseId ?? "");
      return route.fulfill({
        status: 201,
        json: { horse: { id: "tracked-1", name: body.formfavName ?? "Popular Pony", source: body.formfavName ? "formfav" : "community" } },
      });
    }
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [
            { key: "racing", label: "Racing", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "community", label: "Community", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
          ],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/alerts/prefs") {
      return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } });
    }
    if (path === "/api/my-racing/preferences") return route.fulfill({ json: { preferences: { email_enabled: true } } });
    return route.fulfill({ json: {} });
  });
}

test("/marketplace?tab=followed opens the Followed horses tab with Follow and Track", async ({ page }) => {
  await mockApp(page);
  await page.goto("/marketplace?tab=followed");
  await expect(page.getByRole("tab", { name: "Followed horses" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "For sale" })).toHaveAttribute("aria-selected", "false");
  await expect(page.getByRole("heading", { name: "Followed horses" })).toBeVisible();
  await expect(page.getByText("These are horses Stayblz members are following and racing soon.")).toBeVisible();
  await expect(page.getByText("Lucky Star")).toBeVisible();
  await expect(page.getByText("12 following")).toBeVisible();
  await expect(page.getByRole("button", { name: "Follow Lucky Star" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" }).first()).toBeVisible();
  await expect(page.getByText("Popular Pony")).toBeVisible();
  await expect(page.getByRole("button", { name: "Follow Popular Pony" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Horses for sale" })).toHaveCount(0);
});

test("switching tabs updates the address and keeps for-sale filters", async ({ page }) => {
  await mockApp(page);
  await page.goto("/marketplace?breed=thoroughbred");
  await expect(page.getByRole("tab", { name: "For sale" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Northern Ledger" })).toBeVisible();
  await page.getByRole("tab", { name: "Followed horses" }).click();
  await expect(page).toHaveURL(/\/marketplace\?/);
  await expect(page).toHaveURL(/tab=followed/);
  await expect(page).toHaveURL(/breed=thoroughbred/);
  await expect(page.getByText("Lucky Star")).toBeVisible();
  await page.getByRole("tab", { name: "For sale" }).click();
  await expect(page).not.toHaveURL(/tab=followed/);
  await expect(page).toHaveURL(/breed=thoroughbred/);
  await expect(page.getByRole("heading", { name: "Northern Ledger" })).toBeVisible();
});

test("a listing details link still opens on Marketplace", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/marketplace?listing=${LISTING}`);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Northern Ledger" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /close/i }).first().click();
  await expect(page).toHaveURL(/\/marketplace$/);
});

test("Followed horses stays usable on an iPhone-sized screen", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/marketplace?tab=followed");
  await expect(page.getByRole("tab", { name: "Followed horses" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Follow Lucky Star" })).toBeVisible();
  const follow = page.getByRole("button", { name: "Follow Lucky Star" });
  const box = await follow.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Follow Lucky Star" }).click();
  await expect(page.getByRole("button", { name: "Following Lucky Star" })).toBeVisible();
});

test("Followed horses matches the dark theme", async ({ page }) => {
  await mockApp(page, { theme: "dark" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/marketplace?tab=followed");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("tab", { name: "Followed horses" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Lucky Star")).toBeVisible();
});

test("pre-race categories render in notification settings and keep the followed-horses link", async ({ page }) => {
  await mockApp(page);
  await page.goto("/account/notifications");
  await expect(page.getByText("Followed horse pre-race")).toBeVisible();
  await expect(page.getByText("Community horse pre-race")).toBeVisible();
  await expect(page.getByRole("link", { name: "Follow horses members are watching" }).first()).toHaveAttribute("href", "/marketplace?tab=followed");
  await page.goto("/settings/notifications");
  await expect(page.getByText("Followed horse pre-race")).toBeVisible();
  await expect(page.getByText("Community horse pre-race")).toBeVisible();
});
