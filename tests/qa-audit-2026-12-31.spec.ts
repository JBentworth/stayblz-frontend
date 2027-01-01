import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Jason Berry",
  role: "member",
  profile: { firstName: "Jason", lastName: "Berry", racingRole: "owner" },
};
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const horseId = "d93b001a-674b-4785-bac0-8f8191bc7908";

async function mockApp(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ nominationsCalendar: true, sms: true, auctionArchive: true, catalogLookup: true, catalogAnyHorse: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({
        today: "2026-12-31",
        building: false,
        updatedAt: null,
        tracks: [],
        upcoming: [
          {
            date: "2026-12-31",
            code: "harness",
            timezone: "America/Winnipeg",
            track: "Western Fair",
            slug: "western-fair",
            country: "ca",
            raceNumber: 5,
            raceName: "Western Fair CDG Pace Ms",
            raceClass: "Colts & Geldings",
            distance: "1m",
            startTime: "2020-01-01T17:50:00-07:00",
            runners: 8,
            stakes: false,
          },
          {
            date: "2027-01-01",
            code: "gallops",
            timezone: "America/Denver",
            track: "Turf Paradise",
            slug: "turf-paradise",
            country: "us",
            raceNumber: 2,
            raceName: "Maiden Claiming",
            raceClass: "Maiden",
            distance: "6f",
            startTime: "2099-01-02T13:25:00-07:00",
            runners: 8,
            stakes: false,
          },
        ],
        results: [],
        stakes: { upcoming: [], results: [] },
        leaders: { horses: [], jockeys: [], trainers: [] },
        inForm: [],
      });
    }
    if (path === "/api/my-racing/race-watch") {
      return json({
        building: false,
        updatedAt: null,
        horses: [
          {
            key: "fedra",
            name: "Fedra",
            linked: true,
            raceData: { name: "Fedra", code: "gallops" },
            coverImageId: null,
            lists: [{ kind: "owned", id: horseId, role: "lead" }],
            race: {
              starts: 0,
              wins: 0,
              places: 0,
              trainer: null,
              jockey: null,
              lastStart: {
                date: "2026-12-19",
                track: "Los Alamitos",
                slug: "los-alamitos",
                position: 5,
                raceNumber: 4,
                code: "gallops",
                country: "us",
                timezone: "America/Los_Angeles",
                fieldSize: 8,
              },
              nextEntry: {
                date: "2027-01-02",
                track: "Turf Paradise",
                slug: "turf-paradise",
                country: "us",
                code: "gallops",
                timezone: "America/Phoenix",
                raceNumber: 2,
                startTime: "2027-01-02T13:25:00-07:00",
              },
              recent: [],
            },
          },
        ],
      });
    }
    if (path === "/api/dashboard/growth") {
      return json({
        sinceLastVisit: {
          items: [{ id: "r1", kind: "result", horseName: "Fedra", summary: "Fedra finished 5th at los-alamitos on Dec 19." }],
        },
      });
    }
    if (path === "/api/horses") {
      return json({
        horses: [
          {
            id: "fedra-barn",
            name: "Fedra",
            breed: "Quarter Horse",
            age: 4,
            location: "",
            trainer: "",
            jockey: "",
            form: "",
            lastWorkout: "",
            nextRace: null,
            status: "Resting",
            condition: 0,
            saddlecloth: 1,
            silksColor: "#365b43",
          },
          {
            id: "unknown-age",
            name: "Royal Post",
            breed: "Quarter Horse",
            age: 0,
            location: "",
            trainer: "",
            jockey: "",
            form: "",
            lastWorkout: "",
            nextRace: null,
            status: "Resting",
            condition: 0,
            saddlecloth: 2,
            silksColor: "#365b43",
          },
        ],
      });
    }
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/workspace/billing/feature-consents") {
      return json({
        hasPaymentMethod: true,
        features: [
          {
            featureKey: "sms",
            title: "Stayblz Texting",
            description: "",
            priceSummary: "Stayblz Texting — $0.05 per text segment",
            priceCents: 5,
            billingUnit: "segment",
            termsVersion: "1",
            approved: true,
            acceptedAt: "2026-12-26T12:00:00Z",
            acceptedByUserId: "m",
          },
        ],
      });
    }
    if (path === "/api/nominations/my-schedule") {
      return json({
        items: [
          {
            deadlineId: "d1",
            raceId: "r1",
            raceName: "Wyoming Bred Maturity (SWD)",
            trackName: "Sweetwater Downs",
            dueOn: "2027-01-15",
            label: "January 15 $150 ($100 per horse for 2027 WABRA members).",
            passed: false,
          },
        ],
      });
    }
    if (path === `/api/community/horses/${horseId}`) {
      return json({
        horse: {
          id: horseId,
          ownerId: member.id,
          name: "Sb Hoonagain",
          breed: "Quarter Horse",
          sex: "gelding",
          foaledYear: 2019,
          status: "training",
          visibility: "members",
          stats: { starts: 5, wins: 0, places: 1, shows: 0, earningsCents: 0, lastRace: null },
          mine: true,
          role: "lead",
          images: [],
          records: [],
          owner: { id: member.id, name: "Jason Berry", headline: "", isFollowing: false, me: true },
          owners: [],
        },
      });
    }
    if (path === `/api/community/horses/${horseId}/posts`) return json({ posts: [], next: null });
    if (path === `/api/nominations/horses/${horseId}/nominations`) return json({ canEdit: true, nominations: [] });
    if (path === `/api/nominations/horses/${horseId}/schedule`) {
      return json({
        items: [
          {
            horseId: "barn-id",
            raceId: "wy-maturity",
            raceName: "Wyoming Bred Maturity (SWD)",
            trackName: "Sweetwater Downs",
            deadlineId: "due-1",
            label: "Sustaining",
            eventKind: "deadline",
            dueOn: "2027-01-15",
            amountCents: 15000,
            paymentStatus: "unpaid",
          },
        ],
      });
    }
    if (path === `/api/nominations/horses/${horseId}/suggestions`) {
      return json({
        eligible: [
          {
            raceId: "wy-maturity",
            raceName: "Wyoming Bred Maturity (SWD)",
            trackName: "Sweetwater Downs",
            year: 2027,
            reasons: ["Foaled 2019 -> age 8 is inside 4-"],
            fixes: [],
          },
        ],
        unclear: [],
        gaps: [],
      });
    }
    if (path === "/api/search/catalog") return json({ error: "Search isn't available right now." }, 503);
    if (path === "/api/public/racing/search") return json({ error: "Racing data is unavailable. Please try again later." }, 503);
    if (path === "/api/community/search") return json({ people: [], horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    return json({});
  });
}

test("QA audit screens show the corrected dashboard, tracker, horse, workspace, and search states", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Entries & results" })).toBeVisible();
  await expect(page.getByText("Western Fair CDG Pace Ms")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Maiden Claiming/ })).toBeVisible();
  await expect(page.locator("#your-horses").getByText("1–0–0")).toBeVisible();
  await expect(page.getByText("Fedra finished 5th at Los Alamitos on Dec 19.")).toBeVisible();

  await page.goto("/tracker");
  await expect(page.getByText("Age unknown")).toBeVisible();
  await expect(page.getByText("0 yo")).toHaveCount(0);
  await expect(page.locator(".horse-card").filter({ hasText: "Fedra" }).getByText(/Turf Paradise/)).toBeVisible();
  await expect(page.locator(".horse-card").filter({ hasText: "Royal Post" }).locator(".d")).toHaveText("Quarter Horse · Age unknown");

  await page.goto(`/community/horses/${horseId}`);
  await expect(page.getByRole("heading", { name: "Sb Hoonagain" })).toBeVisible();
  await expect(page.locator(".nom-year-strip")).toContainText("1 race");
  await expect(page.getByText("Not nominated to any races yet.")).toHaveCount(0);
  await expect(page.getByText(/fits 4 and up/)).toBeVisible();
  await expect(page.getByText(/age 8 is inside 4-/)).toHaveCount(0);

  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Stayblz Texting" })).toBeVisible();
  await expect(page.getByText("Stayblz Texting — $0.05 per text segment")).toHaveCount(1);
  await expect(page.getByText("Sweetwater Downs · January 15 $150")).toBeVisible();
  await expect(page.getByText("2027-01-15")).toHaveCount(0);

  await page.goto("/community");
  await page.getByRole("combobox", { name: "Search members, horses and racing records" }).fill("Sb Hoonagain");
  await expect(page.getByText("Sale catalog search is unavailable right now. Other matches still show.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Racing records search is unavailable right now. Other matches still show.")).toBeVisible();

  await page.goto("/stayblz-data?tab=stats");
  await expect(page.getByRole("heading", { name: "Entries & Results." })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 80));
  const covered = await page.evaluate(() => {
    const title = document.querySelector(".cm.sd .cm-hero h1");
    const copy = document.querySelector(".cm.sd .cm-hero-main p");
    if (!(title instanceof HTMLElement) || !(copy instanceof HTMLElement)) return true;
    const a = title.getBoundingClientRect();
    const b = copy.getBoundingClientRect();
    return a.bottom > b.top + 2 && getComputedStyle(title).position === "sticky";
  });
  expect(covered).toBe(false);
});
