import { mockWorkspace } from "./workspace-fixture";
import { test, expect } from "@playwright/test";

const sections = {
  racecards: [
    {
      id: "r1",
      name: "Autumn Cup",
      track: "Test Park",
      date: "2026-11-03",
      race: "R4",
      time: "14:30",
      distance: "1600m",
      surface: "Turf",
      runners: 8,
    },
    {
      id: "r2",
      name: "Evening Sprint",
      track: "Second Park",
      race: "R6",
      time: "16:00",
      distance: "1200m",
      surface: "Dirt",
      runners: 7,
    },
  ],
  results: [
    {
      id: "result1",
      name: "Published Winner",
      track: "Test Park",
      race: "R2",
      time: "12:00",
      margin: "1 length",
    },
  ],
  workouts: [
    {
      id: "work1",
      name: "Morning Horse",
      track: "Test Park",
      time: "06:00",
      distance: "800m",
    },
  ],
  horses: [
    { id: "h1", name: "Form Leader", starts: 10, wins: 4, figure: 110 },
    { id: "h2", name: "Next Horse", starts: 5, wins: 1, figure: 98 },
  ],
  jockeys: [{ id: "j1", name: "Published Rider", starts: 20, wins: 5 }],
  trainers: [{ id: "t1", name: "Published Trainer", starts: 30, wins: 6 }],
  stakes: [
    {
      id: "s1",
      name: "Autumn Stakes",
      track: "Test Park",
      date: "2026-11-06",
      distance: "1800m",
      surface: "Turf",
    },
  ],
  notes: [
    {
      id: "n1",
      name: "Track notice",
      category: "Race day changes",
      summary: "Published update",
      body: "Complete published notice.",
    },
  ],
};
// ── FormFav US/Canada race data (dashboard overview) and "Your horses" ───────────────────────────────────────────────
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOffset = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const TODAY = dayOffset(0);
const YESTERDAY = dayOffset(-1);
const LONG_AGO = dayOffset(-9);
const raceRow = <T extends Record<string, unknown>>(o: T) => ({
  date: TODAY,
  code: "gallops",
  timezone: "America/New_York",
  country: "us",
  raceClass: null as string | null,
  distance: "1609m",
  startTime: new Date(Date.now() + 3_600_000).toISOString(),
  runners: 8,
  stakes: false,
  ...o,
});
const autumnMile = raceRow({ track: "Woodbine", slug: "woodbine", country: "ca", raceNumber: 5, raceName: "Autumn Mile", raceClass: "Stakes", stakes: true, purse: 500000, claimingPrice: 10000 });
const eveningSprint = raceRow({ track: "Aqueduct", slug: "aqueduct", raceNumber: 2, raceName: "Evening Sprint", distance: "1207m", raceClass: "Maiden Claiming", purse_usd: 36000, claiming_price: 25000 });
const gotham = {
  ...raceRow({ date: YESTERDAY, track: "Aqueduct", slug: "aqueduct", raceNumber: 8, raceName: "Gotham Stakes (G3)", stakes: true, purseAmount: 75000, claimingPrice: 5000 }),
  placings: [
    { position: 1, name: "Fast Fox", jockey: "J. Ortiz", trainer: "T. Pletcher" },
    { position: 2, name: "Slow Joe", jockey: "K. Lee", trainer: "B. Cox" },
    { position: 3, name: "Back Marker", jockey: "K. Lee", trainer: "B. Cox" },
  ],
};
const horseRow = (name: string, starts: number, wins: number, form: string) => ({
  name,
  code: "gallops",
  countries: ["us"],
  starts,
  wins,
  places: wins + 1,
  winRate: wins / starts,
  form,
  lastStart: null,
  nextEntry: null,
  jockey: "J. Ortiz",
  trainer: "T. Pletcher",
});
const person = (kind: "jockey" | "trainer", name: string, wins: number) => ({ kind, name, rides: 10, wins, places: wins + 2, winRate: wins / 10, upcoming: 1, tracks: 2, lastRide: YESTERDAY });
const overview = (track: string | null) => {
  const on = (r: { slug: string }) => !track || r.slug === track;
  return {
    today: TODAY,
    building: false,
    updatedAt: new Date().toISOString(),
    coverage: { from: dayOffset(-29), to: dayOffset(2) },
    tracks: [
      { slug: "aqueduct", name: "Aqueduct", country: "us", codes: ["gallops"] },
      { slug: "woodbine", name: "Woodbine", country: "ca", codes: ["gallops"] },
    ],
    counts: { meetingsToday: 2, racesToday: 18, resultsToday: 4, stakesAhead: 1 },
    upcoming: [eveningSprint, autumnMile].filter(on),
    results: [gotham].filter(on),
    stakes: { upcoming: [autumnMile].filter(on), results: [gotham].filter(on) },
    leaders: {
      horses: [horseRow("Fast Fox", 3, 2, "1-1-2"), horseRow("Slow Joe", 3, 1, "2-3-1")],
      jockeys: [person("jockey", "J. Ortiz", 6)],
      trainers: [person("trainer", "T. Pletcher", 5)],
    },
    inForm: [horseRow("Fast Fox", 3, 2, "1-1-2"), horseRow("Slow Joe", 3, 1, "2-3-1"), horseRow("Back Marker", 2, 0, "3-4"), horseRow("Fourth Horse", 4, 0, "3-5-6-2")],
  };
};
const start = (date: string, position: number, slug = "aqueduct", track = "Aqueduct") => ({ date, track, slug, position, raceNumber: 3, code: "gallops", country: "us", timezone: "America/New_York", fieldSize: 9 });
const raceWatch = {
  building: false,
  updatedAt: new Date().toISOString(),
  horses: [
    {
      key: "race:gallops|slow joe",
      name: "Slow Joe",
      linked: true,
      raceData: { name: "Slow Joe", code: "gallops" },
      coverImageId: null,
      lists: [{ kind: "stable", id: "v-team-joe", source: "formfav", stableId: "stable-1", stableName: "Bishop Racing" }],
      race: {
        starts: 3, wins: 1, places: 3, trainer: "B. Cox", jockey: "K. Lee",
        lastStart: start(YESTERDAY, 2),
        nextEntry: { date: TODAY, track: "Woodbine", slug: "woodbine", country: "ca", code: "gallops", timezone: "America/New_York", raceNumber: 5, startTime: autumnMile.startTime },
        recent: [{ date: YESTERDAY, position: 2, track: "Aqueduct", fieldSize: 9 }, { date: LONG_AGO, position: 3, track: "Aqueduct", fieldSize: 8 }],
      },
    },
    {
      key: "race:gallops|fast fox",
      name: "Fast Fox",
      linked: true,
      raceData: { name: "Fast Fox", code: "gallops" },
      coverImageId: null,
      lists: [{ kind: "personal", id: "v-mine-fox", source: "formfav" }],
      race: { starts: 3, wins: 2, places: 3, trainer: "T. Pletcher", jockey: "J. Ortiz", lastStart: start(YESTERDAY, 1), nextEntry: null, recent: [{ date: YESTERDAY, position: 1, track: "Aqueduct", fieldSize: 9 }] },
    },
    {
      key: "race:gallops|back marker",
      name: "Back Marker (mine)",
      linked: true,
      raceData: { name: "Back Marker", code: "gallops" },
      coverImageId: null,
      lists: [{ kind: "owned", id: "owned-back", role: "lead" }],
      race: { starts: 2, wins: 0, places: 1, trainer: "B. Cox", jockey: "K. Lee", lastStart: start(LONG_AGO, 7), nextEntry: null, recent: [{ date: LONG_AGO, position: 7, track: "Aqueduct", fieldSize: 9 }] },
    },
    {
      key: "owned:owned-yearling",
      name: "Yearling",
      linked: false,
      raceData: null,
      coverImageId: null,
      lists: [{ kind: "owned", id: "owned-yearling", role: "lead" }],
      race: null,
    },
  ],
};
const raceDetail = {
  form: { date: TODAY, track: "Woodbine", raceNumber: 5, raceName: "Autumn Mile", distance: "1609m", condition: null, weather: null, raceClass: "Stakes", abandoned: false, startTime: autumnMile.startTime, timezone: "America/New_York", prizeMoney: null, purse: 500000, claimingPrice: 10000, numberOfRunners: 2, runners: [
    { number: 1, name: "Maple Leaf", jockey: "J. Ortiz", trainer: "M. Casse", weight: 122, claim: 5, claimingPrice: 8000, barrier: 1, age: 4, sex: "Colt", sire: null, dam: null, careerPrizeMoney: null, form: "121", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  ] },
  predictions: null,
  results: null,
};
const overviewRequests: string[] = [];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("stayblz.theme", "light"),
  );
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: {
          user: {
            id: "member",
            username: "member",
            displayName: "Racing Member",
            role: "member",
          },
        },
      });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/overview") {
      overviewRequests.push(route.request().url());
      return route.fulfill({ json: overview(new URL(route.request().url()).searchParams.get("track")) });
    }
    if (path === "/api/stayblz-data/formfav/race") return route.fulfill({ json: raceDetail });
    if (path === "/api/my-racing/race-watch") return route.fulfill({ json: raceWatch });
    if (path === "/api/public/racing-overview")
      return route.fulfill({
        json: { sections, fetchedAt: "2026-11-03T06:00:00Z" },
      });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false, subscribed: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: true, hasAccess: false, complimentary: false } });
    if (path.startsWith("/api/racing/published/"))
      return route.fulfill({
        json: {
          records:
            sections[path.split("/").pop() as keyof typeof sections] ?? [],
          nextOffset: null,
        },
      });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
});

test("members get race data, Your horses, filtered tracks and race cards", async ({
  page,
}) => {
  const privateRequests: string[] = [];
  page.on("request", (r) => {
    if (
      /\/api\/(feed|dashboard|messages|inventory|horses)(\/|$)/.test(
        new URL(r.url()).pathname,
      )
    ) {
      privateRequests.push(r.url());
      expect(r.headers()["x-stayblz-stable"]).toBeUndefined();
    }
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "US & Canada race data" }).first()).toBeVisible();
  await expect(page.locator(".gd-stage")).toContainText("Autumn Mile");
  await expect(page.locator(".gd-stage")).toContainText("Evening Sprint");
  await expect(
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Messages", exact: true }),
  ).toBeVisible();

  const desk = page.locator("#racing-desk");
  await expect(desk.locator(".gd-feature")).toContainText("Next stakes race");
  await expect(desk.locator(".gd-feature")).toContainText("Autumn Mile");
  await expect(desk.getByRole("button", { name: /Evening Sprint/ })).toBeVisible();
  // US distances (boss: furlongs and yards, not metres): 1207 m = 6 furlongs, 1609 m = 1 mile.
  await expect(desk.locator("tr", { hasText: "Evening Sprint" })).toContainText("6f");
  await expect(desk.locator("tr", { hasText: "Evening Sprint" })).toContainText("Purse");
  await expect(desk.locator("tr", { hasText: "Evening Sprint" })).toContainText("$36,000");
  await expect(desk.locator("tr", { hasText: "Evening Sprint" })).toContainText("$25,000");
  await expect(desk.locator(".gd-feature")).toContainText("Purse");
  await expect(desk.locator(".gd-feature")).toContainText("$500,000");
  await expect(desk.locator(".gd-feature")).not.toContainText("Claim");
  await expect(desk.locator(".gd-feature")).toContainText("1m");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(desk.locator("tr", { hasText: "Evening Sprint" })).toContainText("$25,000");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      `dashboard ${width}`,
    ).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(desk).not.toContainText("1207m");
  await expect(desk).not.toContainText("1609m");
  // The track filter is sent to the server.
  await page.getByRole("combobox", { name: "Filter overview by track" }).click();
  await page.getByRole("option", { name: /Woodbine/ }).click();
  await expect(desk.getByRole("button", { name: /Evening Sprint/ })).toHaveCount(0);
  await expect.poll(() => overviewRequests.some((u) => new URL(u).searchParams.get("track") === "woodbine")).toBe(true);
  await desk.getByRole("button", { name: /Autumn Mile/ }).click();
  const dialog = page.getByRole("dialog", { name: "Woodbine race 5" });
  await expect(dialog).toContainText("Autumn Mile");
  await expect(dialog).toContainText("$500,000");
  await expect(dialog).not.toContainText("Claim");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filter overview by track" }).click();
  await page.getByRole("option", { name: "All tracks" }).click();

  await desk.getByRole("button", { name: "Results", exact: true }).click();
  await expect(desk.getByRole("button", { name: "Fast Fox", exact: true })).toBeVisible();
  await expect(desk.locator("tr", { hasText: "Gotham Stakes" })).toContainText("$75,000");
  await expect(desk.locator("tr", { hasText: "Gotham Stakes" })).not.toContainText("Claim");
  await expect(desk).toContainText("Slow Joe · Back Marker");
  const leaders = page.locator("#leaderboard");
  await leaders.getByRole("button", { name: "Jockeys", exact: true }).click();
  await expect(leaders.getByRole("button", { name: /J\. Ortiz/ })).toBeVisible();
  await expect(page.locator("#in-form .gd-insight").first()).toContainText("Fast Fox");
  await expect(page.locator("#in-form .gd-form-list")).toContainText("Fourth Horse");
  await page.locator("#stakes").getByRole("button", { name: "Results", exact: true }).click();
  await expect(page.locator("#stakes")).toContainText("Gotham Stakes (G3)");

  await page.getByRole("combobox", { name: "Search members, horses and racing records" }).fill("Gotham");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(desk.getByRole("button", { name: /Gotham Stakes/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Messages", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Messages", exact: true }),
  ).toBeVisible();
  await expect.poll(() => privateRequests.length).toBeGreaterThan(0);
  for (const url of privateRequests)
    expect(new URL(url).pathname).not.toBe("/api/dashboard");
});

// User, 2026-12-01: a horse in a race's details opens that horse, like Entries & Results → Horses.
test("a runner in the dashboard's race card opens the horse, with Track in Virtual Stayblz", async ({ page }) => {
  const horseRequests: string[] = [];
  await page.route("**/api/stayblz-data/formfav/horse**", (route) => {
    horseRequests.push(new URL(route.request().url()).search);
    return route.fulfill({
      json: {
        name: "Maple Leaf", code: "gallops", countries: ["ca"], starts: 2, wins: 1, places: 2, lastStart: null, nextEntry: null, jockey: "J. Ortiz", trainer: "M. Casse",
        history: [{ date: TODAY, code: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", raceNumber: 5, raceName: "Autumn Mile", startTime: autumnMile.startTime, status: "pending", position: null, scratched: false, jockey: "J. Ortiz", trainer: "M. Casse" }],
      },
    });
  });
  await page.goto("/dashboard");
  await page.locator("#racing-desk").getByRole("button", { name: /Autumn Mile/ }).click();
  const race = page.getByRole("dialog", { name: "Woodbine race 5" });
  await race.getByRole("button", { name: "Maple Leaf", exact: true }).click();
  const horse = page.getByRole("dialog", { name: "Maple Leaf" });
  await expect(horse.getByRole("heading", { name: "Maple Leaf", level: 2 })).toBeVisible();
  await expect(race).toHaveCount(0);
  expect(horseRequests).toContain("?name=Maple+Leaf&code=gallops"); // twice in dev (StrictMode)
  await expect(horse.getByRole("button", { name: "Track in Virtual Stayblz" })).toBeVisible();
  // Its race opens the race card again.
  await horse.getByRole("row").nth(1).getByRole("button").click();
  await expect(page.getByRole("dialog", { name: "Woodbine race 5" })).toBeVisible();
});

test("Your horses: entered first, result colours, New tag, filters and the right links", async ({ page }) => {
  await page.goto("/dashboard");
  const panel = page.locator("#your-horses");
  const rows = panel.locator(".gd-yh-row");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Slow Joe");
  const joe = rows.filter({ hasText: "Slow Joe" });
  await expect(joe).toHaveAttribute("data-finish", "place");
  await expect(joe.getByText("Entered", { exact: true })).toBeVisible();
  await expect(joe.getByText("New", { exact: true })).toBeVisible();
  await expect(joe).toContainText("Team · Bishop Racing");
  await expect(joe).toContainText("2nd of 9");
  await expect(joe.getByRole("link", { name: "Slow Joe" })).toHaveAttribute("href", "/workspace/virtual?stable=stable-1&horse=v-team-joe");

  const fox = rows.filter({ hasText: "Fast Fox" });
  await expect(fox).toHaveAttribute("data-finish", "win");
  await expect(fox).toHaveClass(/is-win/);
  await expect(fox).toContainText("Won · 1st of 9");
  await expect(fox.getByText("Entered", { exact: true })).toHaveCount(0);
  await expect(fox.getByRole("link", { name: "Fast Fox" })).toHaveAttribute("href", "/my-racing?tab=virtual&horse=v-mine-fox");

  const mine = rows.filter({ hasText: "Back Marker (mine)" });
  await expect(mine).toHaveAttribute("data-finish", "out");
  await expect(mine.getByText("New", { exact: true })).toHaveCount(0, { timeout: 1000 });
  await expect(mine.getByRole("link", { name: "Back Marker (mine)" })).toHaveAttribute("href", "/community/horses/owned-back");
  const yearling = rows.filter({ hasText: "Yearling" });
  await expect(yearling).toHaveAttribute("data-finish", "none");
  await expect(yearling.getByRole("link", { name: "Link it" })).toHaveAttribute("href", "/account/horses?edit=owned-yearling");

  // The colour is real: won = green, placed = gold (the theme's accent and warm tokens).
  const border = (loc: typeof rows) => loc.evaluate((el) => getComputedStyle(el).borderLeftColor);
  expect(await border(fox)).not.toBe(await border(joe));
  expect(await border(fox)).not.toBe(await border(mine));

  await panel.getByRole("button", { name: /^Entered/ }).click();
  await expect(rows).toHaveCount(1);
  await panel.getByRole("button", { name: /^My horses/ }).click();
  await expect(rows).toHaveCount(2);
  await panel.getByRole("button", { name: /^Tracked/ }).click();
  await expect(rows).toHaveCount(2);

  await joe.getByRole("button", { name: /Woodbine R5/ }).click();
  await expect(page.getByRole("dialog", { name: "Woodbine race 5" })).toBeVisible();
});

test("a long Virtual Stayblz list stays one row, with the count and View all", async ({ page }) => {
  const horses = Array.from({ length: 12 }, (_, i) => ({
    key: `race:gallops|horse ${i + 1}`,
    name: `Horse ${i + 1}`,
    linked: true,
    raceData: { name: `Horse ${i + 1}`, code: "gallops" },
    coverImageId: null,
    lists: [{ kind: "personal", id: `v-${i + 1}`, source: "formfav" }],
    race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, nextEntry: null, recent: [] },
  }));
  await page.route("**/api/my-racing/race-watch", (route) => route.fulfill({ json: { horses, building: false, updatedAt: null } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  const panel = page.locator("#your-horses");
  await expect(panel.getByText("12 racing horses")).toBeVisible();
  await expect(panel.getByText("showing 6")).toBeVisible();
  await expect(panel.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/my-racing?tab=virtual");
  await expect(panel.locator(".gd-yh-row")).toHaveCount(6);
  await expect(panel.getByRole("link", { name: "Horse 6" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Horse 7" })).toHaveCount(0);
  const box = await panel.locator(".gd-yh-scroll").boundingBox();
  const row = await panel.locator(".gd-yh-row").first().boundingBox();
  expect(box && row && box.height).toBeLessThan((row?.height ?? 0) * 2);

  await panel.getByRole("button", { name: "Hide horses" }).click();
  await expect(panel.locator(".gd-yh-row")).toHaveCount(0);
  await page.reload();
  await expect(panel.locator(".gd-yh-row")).toHaveCount(0);
  await panel.getByRole("button", { name: "Show horses" }).click();
  await expect(panel.locator(".gd-yh-row")).toHaveCount(6);
});

test("Entries & results shows 10 rows and See all opens the meetings for those days", async ({ page }) => {
  const many = Array.from({ length: 15 }, (_, i) =>
    raceRow({ track: "Aqueduct", slug: "aqueduct", raceNumber: i + 1, raceName: `Race Name ${i + 1}`, startTime: new Date(Date.now() + (i + 1) * 600_000).toISOString() }),
  );
  const results = Array.from({ length: 12 }, (_, i) => ({ ...gotham, raceNumber: i + 1, raceName: `Result Race ${i + 1}` }));
  await page.route("**/api/stayblz-data/formfav/overview*", (route) =>
    route.fulfill({ json: { ...overview(null), upcoming: many, results } }),
  );
  await page.goto("/dashboard");
  const desk = page.locator("#racing-desk");
  await expect(desk.locator("tbody tr")).toHaveCount(10);
  await expect(desk.getByRole("button", { name: /Race Name 10\b/ })).toBeVisible();
  await expect(desk.getByRole("button", { name: /Race Name 11\b/ })).toHaveCount(0);
  await expect(desk.locator(".gd-table-foot")).toContainText("Showing 10 next races");
  const all = desk.getByRole("link", { name: "See all entries" });
  await expect(all).toHaveAttribute("href", `/stayblz-data?from=${TODAY}&to=${dayOffset(2)}`);
  await expect(desk.getByRole("link", { name: "See all: Entries & results" })).toHaveAttribute("href", `/stayblz-data?from=${TODAY}&to=${dayOffset(2)}`);

  await desk.getByRole("button", { name: "Results", exact: true }).click();
  await expect(desk.locator("tbody tr")).toHaveCount(10);
  const allResults = desk.getByRole("link", { name: "See all results" });
  await expect(allResults).toHaveAttribute("href", `/stayblz-data?from=${dayOffset(-6)}&to=${TODAY}`);
  await allResults.click();
  await expect(page).toHaveURL(new RegExp(`/stayblz-data\\?from=${dayOffset(-6)}&to=${TODAY}$`));
});

test("Your horses shows an empty state with where to start, and its own error", async ({ page }) => {
  await page.route("**/api/my-racing/race-watch", (route) => route.fulfill({ json: { horses: [], building: false, updatedAt: null } }));
  await page.goto("/dashboard");
  const panel = page.locator("#your-horses");
  await expect(panel.getByRole("link", { name: "Find racing horses" })).toHaveAttribute("href", "/my-racing?tab=virtual&vtab=public&vshow=race");
  await page.route("**/api/my-racing/race-watch", (route) => route.fulfill({ status: 503, json: { error: "Your racing notebook is temporarily unavailable. Please try again." } }));
  await page.reload();
  await expect(panel.getByRole("alert").filter({ hasText: "temporarily unavailable" })).toBeVisible();
  await expect(page.locator("#racing-desk").getByRole("button", { name: /Evening Sprint/ })).toBeVisible();
});

test("Stable workspace is the first menu item, above Feeds, for every role", async ({ page }) => {
  const labelsIn = (root: ReturnType<typeof page.locator>) =>
    root.evaluate((nav) =>
      [...nav.children].map((el) => {
        if (el.classList.contains("gx-context")) return "Context";
        const label = el.querySelector(":scope > .gx-label");
        return (label?.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      }),
    );
  const main = () => labelsIn(page.getByRole("navigation", { name: "Main" }));
  const shared = [
    "Context",
    "Barn home",
    "Dashboard",
    "RACING",
    "Entries & Results",
    "Stayblz TV",
    "Claim Game",
    "Racing Challenge",
    "MY BARN",
    "Barn horses",
    "My horses",
    "Virtual Stayblz & notes",
    "BREEDING & SALES",
    "Stallions",
    "Marketplace",
    "Auctions & Catalogs",
    "COMMUNITY",
    "Community",
    "Messages",
    "Stayblz Paddock",
    "Members",
    "Account",
    "My account",
    "Billing",
    "Updates",
    "Help & FAQ",
    "Notifications",
  ];
  const sharedWithBarnOffice = [
    ...shared.slice(0, shared.indexOf("My horses") + 1),
    "Barn office",
    "Chat",
    "Barn team",
    ...shared.slice(shared.indexOf("My horses") + 1),
  ];

  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto("/dashboard");
  await expect.poll(main).toEqual(sharedWithBarnOffice);
  const side = page.getByRole("complementary", { name: "Workspace navigation" });
  await expect(side.getByRole("link", { name: "Barn office" })).toBeVisible();
  await expect(side.getByRole("link", { name: "Barn home" })).toBeVisible();
  await side.screenshot({ path: "test-results/nav-order-desktop.png" });
  await side.getByRole("link", { name: "Community", exact: true }).click();
  await expect(page).toHaveURL(/\/community$/);
  await expect(page.getByRole("heading", { name: "Community." })).toBeVisible();

  await page.route("**/api/workspaces", (route) =>
    route.fulfill({
      json: { stables: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Test stable", role: "member" }] },
    }),
  );
  await page.goto("/dashboard");
  await expect.poll(main).toEqual([...shared.slice(0, shared.indexOf("My horses") + 1), "Chat", "Barn team", ...shared.slice(shared.indexOf("My horses") + 1)]);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Barn office" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Barn horses", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My horses", exact: true })).toBeVisible();

  const asUser = (user: Record<string, unknown>, tail: string[]) => {
    return page.route("**/api/auth/me", (route) => route.fulfill({ json: { user } })).then(async () => {
      await page.goto("/dashboard");
      await expect.poll(main).toEqual([...shared.slice(0, shared.indexOf("My horses") + 1), "Chat", "Barn team", ...shared.slice(shared.indexOf("My horses") + 1), ...tail]);
    });
  };
  await asUser(
    { id: "qa", displayName: "QA", role: "member", teamTasks: true },
    ["Team", "Team tasks"],
  );
  await asUser(
    { id: "admin", displayName: "Admin", role: "admin", platformRole: "admin" },
    ["Admin", "Team tasks", "Publish racing", "Administration"],
  );
  await asUser(
    { id: "super", displayName: "Super", role: "superadmin", platformRole: "superadmin" },
    ["Admin", "Team tasks", "Publish racing", "Administration"],
  );

  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu).toBeVisible();
  await expect.poll(() => labelsIn(menu.getByRole("navigation", { name: "Main" }))).toEqual([
    ...shared.slice(0, shared.indexOf("My horses") + 1),
    "Chat",
    "Barn team",
    ...shared.slice(shared.indexOf("My horses") + 1),
    "Admin",
    "Team tasks",
    "Publish racing",
    "Administration",
  ]);
  await menu.screenshot({ path: "test-results/nav-order-mobile.png" });
  await menu.getByRole("link", { name: "Barn home", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(/\/workspace$/);
});

test("sidebar leaves out the racing pages and the PP menu", async ({ page }) => {
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(
    nav.getByRole("link", { name: "Virtual Stayblz & notes", exact: true }),
  ).toBeVisible();
  for (const name of [
    "Overview",
    "Entries",
    "Results & Charts",
    "Workouts",
    "Speed Figures",
    "Statistics",
    "Stakes Schedule",
    "Past performances (PPs)",
  ])
    await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
  await expect(nav.getByText("RACING", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Entries & Results", exact: true })).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "Toggle PP menu" }),
  ).toHaveCount(0);
});

test("sidebar collapse persists, theme works and header actions are honest", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Shopping cart" })).toHaveCount(0);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Share overview" }).click();
  await expect(page.getByText("Overview link copied.")).toBeVisible();
});

test("race data: unavailable, still building, and keeps the last data after a failed refresh", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const desk = page.locator("#racing-desk");
  await expect(desk.getByRole("button", { name: /Evening Sprint/ })).toBeVisible();
  await page.route("**/api/stayblz-data/formfav/overview*", (route) =>
    route.fulfill({ status: 503, json: { error: "FormFav data isn't available right now." } }),
  );
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.locator(".gd-toolbar").getByRole("status").filter({ hasText: "Showing the last race data loaded." })).toBeVisible();
  await expect(desk.getByRole("button", { name: /Evening Sprint/ })).toBeVisible();
  await page.reload();
  await expect(page.locator(".gd-toolbar").getByRole("status").filter({ hasText: "FormFav data isn't available right now." })).toBeVisible();
  await expect(desk).toContainText("Race data is unavailable");

  await page.route("**/api/stayblz-data/formfav/overview*", (route) =>
    route.fulfill({ json: { ...overview(null), building: true, upcoming: [], results: [] } }),
  );
  await page.reload();
  await expect(page.locator(".gd-toolbar")).toContainText("loading on the server for the first time");

  await page.route("**/api/stayblz-data/formfav/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.reload();
  await expect(page.locator(".gd-toolbar")).toContainText("Race data isn't available right now.");
  await expect(page.getByRole("heading", { name: "Entries & results", exact: true })).toBeVisible();
});

test("dashboard works across widths, themes, mobile navigation and reduced motion", async ({
  page,
}) => {
  // Eight full page loads on the dev server: more than the default 30 s budget.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 375, 640, 768, 1024, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/dashboard");
    await expect(page.locator("#your-horses .gd-yh-row").first()).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    if (width === 375) {
      await page.getByRole("button", { name: "Open menu" }).click();
      const menu = page.getByRole("dialog", { name: "Navigation" });
      await expect(menu).toBeVisible();
      await menu.getByRole("link", { name: "Barn horses", exact: true }).click();
      await expect(menu).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Horses", exact: true }),
      ).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/dashboard");
  await expect(page.locator("#your-horses .gd-yh-row").first()).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/dashboard");
  await expect(page.locator("#your-horses .gd-yh-row").first()).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/dashboard-dark.png",
    fullPage: true,
  });
});

test("admin stable summaries use stored records and keep working when one source fails", async ({
  page,
}) => {
  const mockCalls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/dashboard")
      mockCalls.push(request.url());
  });
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: { id: "admin", displayName: "Stable Admin", role: "superadmin" },
      },
    }),
  );
  await page.route("**/api/inventory", (route) =>
    route.fulfill({ json: { items: [{ id: "stored-horse" }] } }),
  );
  await page.route("**/api/horses", (route) =>
    route.fulfill({
      json: {
        horses: [
          {
            id: "stored-horse",
            name: "Stored Horse",
            status: "Race ready",
            nextRace: "Published engagement",
          },
        ],
      },
    }),
  );
  await page.route("**/api/feed", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? {
              post: {
                id: "p2",
                author: "Stable Admin",
                role: "superadmin",
                body: "Saved update",
                createdAt: "2026-11-03T00:00:00Z",
              },
            }
          : { posts: [] },
    }),
  );
  await page.route("**/api/team-messages", (route) =>
    route.fulfill({ status: 503, json: { error: "Messages unavailable" } }),
  );
  await page.goto("/workspace");
  const stable = page.locator("#stable-activity");
  await expect(stable.getByText("Stored Horse", { exact: true })).toBeVisible();
  await expect(
    stable
      .locator(".ov-stable-stats")
      .getByRole("link", { name: "1 Horses in stable" }),
  ).toBeVisible();
  await expect(
    stable.getByText("Messages could not be loaded.", { exact: true }),
  ).toBeVisible();
  await stable.getByLabel("Write a feed post").fill("Saved update");
  await stable.getByRole("button", { name: "Post", exact: true }).click();
  await expect(stable.getByLabel("Write a feed post")).toHaveValue("");
  await expect(stable.getByText("Saved update", { exact: true })).toBeVisible();
  expect(mockCalls).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/dashboard-admin.png",
    fullPage: true,
  });
});

test("getting started is a compact strip and the overview stays in view", async ({ page }) => {
  await page.goto("/dashboard");
  const strip = page.locator(".gd-start");
  await expect(strip.getByRole("heading", { name: /Getting started/ })).toBeVisible();
  await expect(strip.getByText(/of 6 completed/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  const startBox = await strip.boundingBox();
  const stageBox = await page.locator(".gd-stage").boundingBox();
  expect(startBox && stageBox && startBox.y < stageBox.y, "Getting started stays above Overview").toBeTruthy();
  await expect(strip.getByRole("link", { name: /Complete your profile/ })).toHaveAttribute("href", "/account");
  await expect(strip.getByRole("link", { name: /Add a horse/ })).toHaveAttribute("href", "/account/horses?edit=new");
  await expect(strip.getByRole("link", { name: /Connect with members/ })).toHaveAttribute("href", "/community?tab=members");
  await expect(strip.getByRole("link", { name: /Explore Claim Game/ })).toHaveAttribute("href", "/claim-game");
  await expect(strip.locator('a[href="/dashboard"]')).toHaveCount(0);
  await expect(strip.locator('a[href="/my-horses"]')).toHaveCount(0);
  await expect(strip.locator('a[href="/entries"]')).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
    const columns = await strip.locator(".gd-start-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
    expect(columns, `${width}px columns`).toBe(width < 768 ? 1 : width < 1100 ? 2 : 3);
    await strip.getByRole("button", { name: "Follow a horse" }).scrollIntoViewIfNeeded();
    const tile = await strip.getByRole("button", { name: "Follow a horse" }).boundingBox();
    expect(tile && tile.height >= 44, `${width}px tile`).toBeTruthy();
  }
  await strip.getByRole("button", { name: "Minimize" }).click();
  await expect(strip.getByRole("button", { name: "Expand" })).toBeVisible();
  await expect(strip.locator(".gd-start-grid")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await strip.getByRole("button", { name: "Expand" }).click();
  await expect(strip.locator(".gd-start-grid")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/dashboard-checklist-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await strip.screenshot({ path: "/opt/cursor/artifacts/dashboard-checklist-390.png" });
});

test("getting started hides once all 6 steps are completed", async ({ page }) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "member",
          username: "member",
          displayName: "Racing Member",
          role: "member",
          profile: { firstName: "Racing", lastName: "Member", country: "US", racingRole: "owner" },
        },
      },
    }),
  );
  await page.route("**/api/community/me", (route) =>
    route.fulfill({
      json: {
        settings: {},
        person: { id: "member", name: "Racing Member", horses: 1, followingCount: 2, followers: 0, posts: 0, isFollowing: false, followsYou: false, me: true },
      },
    }),
  );
  await page.route("**/api/notifications/settings", (route) =>
    route.fulfill({
      json: {
        settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: true, promptedAt: null, devices: 0 },
        categories: [],
        push: { available: false, publicKey: null },
      },
    }),
  );
  await page.route("**/api/claim-game/watchlist", (route) =>
    route.fulfill({ json: { watchlist: [{ id: "watch-1", horseName: "Fast Fox", horseKey: "race:gallops|fast fox" }] } }),
  );
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await expect(page.locator(".gd-start")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Getting started/ })).toHaveCount(0);
  await expect(page.getByText(/6 of 6 completed/)).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/dashboard-checklist-complete-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".gd-start")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/dashboard-checklist-complete-390.png" });
});

test("getting started links stay on real routes and Claim Game checks off", async ({ page }) => {
  const events: { event?: string; stepKey?: string; channel?: string; surface?: string; completedCount?: number }[] = [];
  await page.route("**/api/dashboard/growth/events", async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 404, json: { error: "route_not_found" } });
  });
  await page.route("**/api/community/me", async (route) => {
    await route.fulfill({
      json: {
        settings: {},
        person: { id: "member", name: "Racing Member", horses: 0, followingCount: 0, followers: 0, posts: 0, isFollowing: false, followsYou: false, me: true },
      },
    });
  });
  await page.goto("/dashboard");
  const strip = page.locator(".gd-start");
  await expect(strip.getByRole("link", { name: /Complete your profile/ })).toBeVisible();
  await strip.getByRole("link", { name: /Explore Claim Game/ }).click();
  await expect(page).toHaveURL(/\/claim-game/);
  await page.goto("/dashboard");
  await expect(page.locator(".gd-start").getByRole("link", { name: /Explore Claim Game/ })).toHaveClass(/is-done/);
  await expect.poll(() => events.some((event) => event.event === "onboarding_step_completed" && event.stepKey === "claim")).toBe(true);
  await expect(page.getByRole("heading", { name: "Invite & Share Stayblz" })).toBeVisible();
});

test("follow a horse uses today's runners and alerts save the return draws", async ({ page }) => {
  const events: { event?: string; stepKey?: string; channel?: string }[] = [];
  const posts: { path: string; body: unknown }[] = [];
  await page.route("**/api/dashboard/growth/events", async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 404, json: { error: "route_not_found" } });
  });
  await page.route("**/api/my-racing/virtual", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    posts.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    await route.fulfill({ json: { horse: { id: "v-maple", name: "Maple Leaf" } } });
  });
  await page.route("**/api/my-racing/preferences", async (route) => {
    const body = route.request().method() === "PATCH" ? route.request().postDataJSON() : null;
    if (body) posts.push({ path: "/api/my-racing/preferences", body });
    await route.fulfill({
      json: {
        preferences: body ?? { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: false },
      },
    });
  });
  const categories = [
    { key: "racing", label: "Racing you follow", description: "Entries and results.", level: "all", default: "all", min: "off", ownSwitches: false },
    { key: "community", label: "Community", description: "Likes and comments.", level: "all", default: "all", min: "off", ownSwitches: false },
    { key: "horse_discovery", label: "Horse follow prompts", description: "A prompt to follow.", level: "all", default: "all", min: "off", ownSwitches: false },
  ];
  await page.route("**/api/notifications/settings", async (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : null;
    if (body) posts.push({ path: "/api/notifications/settings", body });
    const levels = body && typeof body === "object" ? (body as { categories?: Record<string, string> }).categories : undefined;
    if (levels) {
      for (const row of categories) if (levels[row.key]) row.level = levels[row.key];
    }
    await route.fulfill({
      json: {
        settings: {
          enabled: body?.enabled ?? true,
          chatMessages: true,
          chatRequests: true,
          paddockCalls: true,
          previews: true,
          sound: true,
          promptedAt: null,
          devices: 0,
        },
        categories: categories.map((row) => ({ ...row })),
        push: { available: false, publicKey: null },
      },
    });
  });
  await page.context().grantPermissions(["notifications"]);
  await page.goto("/dashboard");
  const strip = page.locator(".gd-start");
  await strip.getByRole("button", { name: "Follow a horse" }).click();
  const follow = page.getByRole("dialog", { name: "Follow a horse" });
  await expect(follow.getByText("Maple Leaf")).toBeVisible();
  await expect(follow.getByText("Running today")).toBeVisible();
  await expect(follow).not.toContainText("Example Horse");
  await follow.getByRole("button", { name: "Follow Maple Leaf" }).click();
  await expect(follow.getByText("Following Maple Leaf.")).toBeVisible();
  await expect.poll(() => posts.some((post) => post.path === "/api/my-racing/virtual")).toBe(true);
  expect(posts.find((post) => post.path === "/api/my-racing/virtual")?.body).toMatchObject({
    source: "formfav",
    formfavName: "Maple Leaf",
    formfavCode: "gallops",
  });
  await expect(strip.getByRole("button", { name: "Follow a horse" })).toHaveClass(/is-done/);
  await expect.poll(() => events.some((event) => event.event === "onboarding_horse_followed")).toBe(true);
  await follow.getByRole("button", { name: "Close" }).click();

  await strip.getByRole("button", { name: "Turn on alerts" }).click();
  const alerts = page.getByRole("dialog", { name: "Turn on alerts" });
  await expect(alerts.getByRole("button", { name: /Race-day entries/ })).toHaveAttribute("aria-pressed", "true");
  await alerts.getByRole("button", { name: /Community & follower/ }).click();
  await expect(alerts.getByRole("button", { name: /Community & follower/ })).toHaveAttribute("aria-pressed", "false");
  await alerts.getByRole("button", { name: "Turn on alerts" }).click();
  await expect(alerts.getByText(/Alerts are on/)).toBeVisible();
  await expect(strip.getByRole("button", { name: "Turn on alerts" })).toHaveClass(/is-done/);
  const prefs = posts.find((post) => post.path === "/api/my-racing/preferences")?.body as Record<string, boolean>;
  expect(prefs.entry_alerts).toBe(true);
  expect(prefs.result_alerts).toBe(true);
  expect(prefs.workout_alerts).toBe(true);
  const settings = posts.filter((post) => post.path === "/api/notifications/settings").map((post) => post.body as { categories?: Record<string, string>; enabled?: boolean });
  expect(settings.some((body) => body.categories?.community === "off" && body.categories?.horse_discovery === "off")).toBe(true);
  expect(settings.some((body) => body.enabled === true)).toBe(true);
  await expect.poll(() => events.some((event) => event.event === "onboarding_alerts_enabled")).toBe(true);
});

async function asRole(page: import("@playwright/test").Page, racingRole: string, extras: string[] = []) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "member",
          username: "member",
          displayName: "Racing Member",
          role: "member",
          profile: { firstName: "Racing", lastName: "Member", country: "US", racingRole, communityRoles: extras },
        },
      },
    }),
  );
}

const utahDay = (offset = 0) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset, 12)).toISOString().slice(0, 10);
};

test("Your entries show the race date and post time from race-watch", async ({ page }) => {
  await asRole(page, "trainer");
  const today = utahDay(0);
  const tomorrow = utahDay(1);
  const later = utahDay(3);
  const post = new Date(`${today}T18:35:00`).toISOString();
  await page.route("**/api/my-racing/race-watch", (route) =>
    route.fulfill({
      json: {
        building: false,
        updatedAt: new Date().toISOString(),
        horses: [
          {
            key: "race:gallops|fall classic",
            name: "Fall Classic",
            linked: true,
            raceData: { name: "Fall Classic", code: "gallops" },
            coverImageId: null,
            lists: [{ kind: "owned", id: "owned-fall", role: "lead" }],
            race: {
              starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, recent: [],
              nextEntry: { date: today, track: "Evangeline Downs", slug: "evangeline-downs", country: "us", code: "gallops", timezone: "America/Chicago", raceNumber: 11, startTime: post },
            },
          },
          {
            key: "race:gallops|royal companion",
            name: "Royal Companion",
            linked: true,
            raceData: { name: "Royal Companion", code: "gallops" },
            coverImageId: null,
            lists: [{ kind: "owned", id: "owned-royal", role: "lead" }],
            race: {
              starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, recent: [],
              nextEntry: { date: tomorrow, track: "Gulfstream Park", slug: "gulfstream-park", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 5, startTime: null },
            },
          },
          {
            key: "race:gallops|later horse",
            name: "Later Horse",
            linked: true,
            raceData: { name: "Later Horse", code: "gallops" },
            coverImageId: null,
            lists: [{ kind: "personal", id: "v-later", source: "formfav" }],
            race: {
              starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, recent: [],
              nextEntry: { race_date: later, track: "Aqueduct", slug: "aqueduct", country: "us", code: "gallops", timezone: "America/New_York", race_number: 2, start_time: `${later}T20:00:00.000Z` },
            },
          },
        ],
      },
    }),
  );
  await page.goto("/dashboard");
  const entries = page.locator(".gd-stage .gd-spot-card").filter({ hasText: "Your entries" });
  await expect(entries.getByRole("button", { name: /Fall Classic/ })).toContainText("Evangeline Downs · Race 11 · Today");
  await expect(entries.getByRole("button", { name: /Fall Classic/ })).toContainText("6:35 PM");
  await expect(entries.getByRole("button", { name: /Fall Classic/ })).toContainText(/M[SD]T/);
  await expect(entries.getByRole("button", { name: /Royal Companion/ })).toContainText("Gulfstream Park · Race 5 · Tomorrow");
  await expect(entries.getByRole("button", { name: /Royal Companion/ })).not.toContainText(/AM|PM/);
  await expect(entries.getByRole("button", { name: /Later Horse/ })).toContainText("Aqueduct · Race 2");
  await expect(entries.getByRole("button", { name: /Later Horse/ })).toContainText(/[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}/);
  await expect(entries.getByRole("button", { name: /Later Horse/ })).toContainText(/1:00 PM M[SD]T|2:00 PM M[SD]T/);
  await entries.getByRole("button", { name: /Fall Classic/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await entries.scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Your entries overflow at ${width}px`).toBeLessThanOrEqual(1);
    const taps = await entries.locator("button").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
    expect(taps.every((height) => Math.round(height) >= 44), `Your entries taps at ${width}px`).toBeTruthy();
    await page.screenshot({ path: `/opt/cursor/artifacts/overview-your-entries-${width}.png` });
    await entries.screenshot({ path: `/opt/cursor/artifacts/overview-your-entries-card-${width}.png` });
  }
});

test("dashboard order follows the racing role and stays free of prices", async ({ page }) => {
  await asRole(page, "trainer");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await expect(page.getByText("Trainer").first()).toBeVisible();
  const trainerOrder = await page.locator(".gd-primary > section[id], .gd-primary > div[id]").evaluateAll((nodes) => nodes.map((node) => node.id).filter(Boolean));
  expect(trainerOrder.indexOf("your-horses")).toBeLessThan(trainerOrder.indexOf("racing-desk"));
  expect(trainerOrder.indexOf("workouts")).toBeGreaterThan(-1);
  await expect(page.getByText("$99")).toHaveCount(0);
  await expect(page.getByText("$19")).toHaveCount(0);
  await expect(page.locator(".gd-stage").getByRole("link", { name: /Race briefing/ })).toBeVisible();

  await asRole(page, "breeder");
  await page.goto("/dashboard");
  await expect(page.getByText("Breeder").first()).toBeVisible();
  await expect(page.locator("#breeding")).toBeVisible();
  await expect(page.locator("#breeding").getByRole("link", { name: "Stallions", exact: true })).toBeVisible();

  await asRole(page, "owner", ["trainer"]);
  await page.goto("/dashboard");
  await expect(page.getByText("Horse owner").first()).toBeVisible();
  const ownerOrder = await page.locator(".gd-primary > section[id], .gd-primary > div[id]").evaluateAll((nodes) => nodes.map((node) => node.id).filter(Boolean));
  expect(ownerOrder[0]).toBe("your-horses");
});

test("the first viewport leads with live racing, even for a new account", async ({ page }) => {
  for (const width of [390, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/dashboard");
    const stage = page.locator(".gd-stage");
    await expect(stage.getByRole("heading", { name: "Overview." })).toBeVisible();
    await expect(stage.getByText("Autumn Mile").first()).toBeVisible();
    const box = await stage.boundingBox();
    expect(box && box.y < (width === 390 ? 844 : 900), `${width}px stage starts in the first viewport`).toBeTruthy();
    await expect(page.getByText("$99")).toHaveCount(0);
    await expect(page.getByText("$19")).toHaveCount(0);
    await page.screenshot({ path: `/opt/cursor/artifacts/dashboard-stage-${width}.png` });
  }
});

test("dashboard stays inside the viewport at phone and desktop widths", async ({ page }) => {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow at ${width}px`).toBeLessThanOrEqual(1);
    const taps = await page.locator(".gd .gd-btn, .gd .gd-focus-link, .gd-jumps a, .gd-spot-races button, .gd-spot-more").evaluateAll((nodes) =>
      nodes
        .filter((node) => (node as HTMLElement).offsetParent !== null)
        .map((node) => ({ height: node.getBoundingClientRect().height, text: (node.textContent || "").trim().slice(0, 40) })),
    );
    expect(taps.filter((tap) => Math.round(tap.height) < 44), `short taps at ${width}px`).toEqual([]);
  }
});

test.beforeEach(async ({ page }) => {
  await mockWorkspace(page);
});
