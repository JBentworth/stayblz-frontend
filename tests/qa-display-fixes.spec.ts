import { expect, test, type Page } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RACE_YEAR = "11111111-1111-4111-8111-111111111111";
const RACE_PLAIN = "22222222-2222-4222-8222-222222222222";
const RACE_OTHER = "33333333-3333-4333-8333-333333333333";
const STORED = "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/lazy-e.jpg";
const FARM = "https://static.wixstatic.com/media/kiss-my-maruska.png";

const member = {
  id: USER,
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

async function signIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("https://sxeienenawvnysnrtgyd.supabase.co/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PNG }),
  );
  await page.route("https://static.wixstatic.com/**", (route) => route.abort());
}

async function mockNominations(page: Page) {
  await signIn(page);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: false });
    if (path === "/api/tv/status") return json({ state: "off_air", title: null, startsAt: null });
    if (path === "/api/nominations/regions") return json({ regions: [] });
    if (path === "/api/nominations/tracks") return json({ tracks: [] });
    if (path === "/api/nominations/races") {
      return json({
        races: [
          {
            id: RACE_YEAR,
            name: "2027 New Mexican Spring Futurity (RG2)",
            year: 2027,
            trackName: "Sunland Park",
            regionIds: [],
            deadlines: [{ dueOn: "2026-12-21", label: "Nomination", kind: "original_nomination" }],
          },
          {
            id: RACE_PLAIN,
            name: "New Mexican Spring Futurity (RG2)",
            year: 2027,
            trackName: "Sunland Park",
            regionIds: [],
            deadlines: [{ dueOn: "2026-12-21", label: "$800 on or before December 21, 2026", kind: "original_nomination" }],
          },
          {
            id: RACE_OTHER,
            name: "West Texas Derby (G3)",
            year: 2027,
            trackName: "Sunland Park",
            regionIds: [],
            deadlines: [
              { dueOn: "2026-12-31", label: "Supplemental nominations by December 31, 2026: $3,000 plus remaining trial fee", kind: "supplement" },
              { dueOn: "2026-12-07", label: "$600 on or before 2026-12-07", kind: "original_nomination" },
            ],
          },
        ],
        items: [
          { id: "i-year", raceId: RACE_YEAR, raceName: "2027 New Mexican Spring Futurity (RG2)", date: "2026-12-21", kind: "original_nomination", label: "Nomination" },
          { id: "i-plain", raceId: RACE_PLAIN, raceName: "New Mexican Spring Futurity (RG2)", date: "2026-12-21", kind: "original_nomination", label: "$800 on or before December 21, 2026" },
          { id: "i-supp", raceId: RACE_OTHER, raceName: "West Texas Derby (G3)", date: "2026-12-31", kind: "supplement", label: "Supplemental nominations by December 31, 2026: $3,000 plus remaining trial fee" },
          { id: "i-nom", raceId: RACE_OTHER, raceName: "West Texas Derby (G3)", date: "2026-12-07", kind: "original_nomination", label: "$600 on or before 2026-12-07" },
        ],
        total: 3,
      });
    }
    if (path === "/api/nominations/my-schedule") {
      return json({
        items: [
          {
            horseId: HORSE,
            horseName: "Demo Foal",
            raceId: RACE_YEAR,
            raceName: "2027 New Mexican Spring Futurity (RG2)",
            deadlineId: "d-year",
            label: "Nomination",
            dueOn: "2026-12-21",
            amountCents: null,
            paymentStatus: "unpaid",
            eventKind: "deadline",
          },
          {
            horseId: HORSE,
            horseName: "Demo Foal",
            raceId: RACE_PLAIN,
            raceName: "New Mexican Spring Futurity (RG2)",
            deadlineId: "d-plain",
            label: "$800 on or before December 21, 2026",
            dueOn: "2026-12-21",
            amountCents: 80000,
            paymentStatus: "unpaid",
            eventKind: "deadline",
          },
        ],
      });
    }
    if (path === "/api/community/horses") return json({ horses: [] });
    return json({});
  });
}

test("calendar list and month show one New Mexican deadline with the fee line", async ({ page }) => {
  await mockNominations(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations/calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New Mexican Spring Futurity (RG2)" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "2027 New Mexican Spring Futurity (RG2)" })).toHaveCount(0);
  await expect(page.getByText("$800 on or before December 21, 2026")).toBeVisible();
  await expect(page.getByText("Supplemental nominations by December 31, 2026")).toBeVisible();
  await page.getByRole("button", { name: "Month" }).click();
  await expect(page.getByRole("button", { name: "Previous" })).toBeVisible();
  await expect(page.getByText("2027 New Mexican Spring Futurity (RG2)")).toHaveCount(0);
  await expect(page.locator(".nom-day-list").getByText("New Mexican Spring Futurity (RG2)")).toHaveCount(1);
  await expect(page.locator(".nom-day-list").getByText("$800 on or before December 21, 2026")).toBeVisible();
});

test("My horses upcoming deadlines keep one New Mexican row", async ({ page }) => {
  await mockNominations(page);
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
  await expect(page.getByText("New Mexican Spring Futurity (RG2)")).toHaveCount(1);
  await expect(page.getByText("2027 New Mexican Spring Futurity (RG2)")).toHaveCount(0);
  await expect(page.getByText("$800.00")).toBeVisible();
});

test("stallion cards show one Photo prefix and skip a CSP-blocked farm URL", async ({ page }) => {
  await signIn(page);
  const requested: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") requested.push(request.url());
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: null });
    if (path === "/api/features") return json({});
    if (path === "/api/tv/status") return json({ state: "off_air" });
    if (path === "/api/public/stallions") {
      return json({
        stallions: [
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            name: "Flying Cowboy 123",
            breed: "quarter_horse",
            farm: "Lazy E Ranch",
            location: "Guthrie, Oklahoma",
            region: "US-OK",
            seasonYear: 2026,
            fee: 250000,
            feeCurrency: "USD",
            availability: "open",
            methods: ["live_cover"],
            raceRecord: {},
            featured: false,
            saves: 0,
            saved: false,
            mine: false,
            status: "published",
            cover: null,
            photoCount: 0,
            videoCount: 0,
            photoUrl: STORED,
            photo: { url: STORED, credit: "Photo: Lazy E Ranch", source: "farm", pageUrl: "https://lazyeranch.com/flying-cowboy-123/", licenseUrl: null },
          },
          {
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            name: "Kiss My Maruska",
            breed: "quarter_horse",
            farm: "Scarlett Hill Farm",
            location: "Oklahoma",
            region: "US-OK",
            seasonYear: 2026,
            fee: null,
            feeCurrency: "USD",
            availability: "open",
            methods: ["live_cover"],
            raceRecord: {},
            featured: false,
            saves: 0,
            saved: false,
            mine: false,
            status: "published",
            cover: null,
            photoCount: 0,
            videoCount: 0,
            photoUrl: FARM,
            photo: { url: FARM, credit: "Photo: Scarlett Hill Farm", source: "farm", pageUrl: "https://www.scarletthillfarm.com/kiss-my-maruska", licenseUrl: null },
          },
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            name: "Stored Copy",
            breed: "quarter_horse",
            farm: "Lazy E Ranch",
            location: "Guthrie, Oklahoma",
            region: "US-OK",
            seasonYear: 2026,
            fee: 100000,
            feeCurrency: "USD",
            availability: "open",
            methods: ["live_cover"],
            raceRecord: {},
            featured: false,
            saves: 0,
            saved: false,
            mine: false,
            status: "published",
            cover: null,
            photoCount: 0,
            videoCount: 0,
            photoUrl: STORED,
            photo: { url: FARM, credit: "Photo: Lazy E Ranch", source: "farm", pageUrl: "https://lazyeranch.com/", licenseUrl: null },
          },
        ],
        total: 3,
        page: 0,
        more: false,
        facets: { total: 3, breeds: [{ value: "quarter_horse", count: 3 }], regions: [] },
      });
    }
    return json({});
  });
  await page.goto("/stallions/quarter-horses");
  const stored = page.locator(".st-card").filter({ hasText: "Flying Cowboy 123" });
  await expect(stored.locator(".st-photo-credit")).toHaveText("Photo: Lazy E Ranch");
  await expect(stored.locator(".st-photo-credit")).not.toContainText("Photo: Photo:");
  await expect(stored.locator("img")).toHaveAttribute("src", STORED);
  const copy = page.locator(".st-card").filter({ hasText: "Stored Copy" });
  await expect(copy.locator("img")).toHaveAttribute("src", STORED);
  const farm = page.locator(".st-card").filter({ hasText: "Kiss My Maruska" });
  await expect(farm.locator("img")).toHaveCount(0);
  expect(
    requested.some((url) => {
      try {
        const host = new URL(url).hostname.toLowerCase();
        return host === "static.wixstatic.com" || host.endsWith(".wixstatic.com");
      } catch {
        return false;
      }
    }),
  ).toBe(false);
});
