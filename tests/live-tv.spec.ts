import { test, expect, type Page } from "@playwright/test";

const CH_LA = "UCalamitosLive000000001";
const CH_WB = "UCwoodbineLive0000000001";

const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts;
};

const LIVE = {
  state: "live",
  title: "Race 4",
  startsAt: null,
  featured: false,
  live: [
    { channelId: CH_LA, channelName: "Los Alamitos Race Course", track: "Los Alamitos", videoId: "LIVEvideo01", title: "Race 4", startedAt: "2026-12-20T01:00:00Z", viewers: 500 },
    { channelId: CH_WB, channelName: "Woodbine", track: "Woodbine", videoId: "WBlive00001", title: "Autumn Mile", startedAt: "2026-12-20T00:30:00Z", viewers: 80 },
  ],
};

const overview = () => {
  const day = today();
  const start = new Date(Date.now() + 40 * 60_000).toISOString();
  return {
    today: day,
    building: false,
    updatedAt: new Date().toISOString(),
    coverage: { from: day, to: day },
    tracks: [
      { slug: "woodbine", name: "Woodbine", country: "ca", codes: ["gallops"] },
      { slug: "aqueduct", name: "Aqueduct", country: "us", codes: ["gallops"] },
    ],
    counts: { meetingsToday: 2, racesToday: 2, resultsToday: 0, stakesAhead: 1 },
    upcoming: [
      { date: day, code: "gallops", timezone: "America/New_York", country: "us", track: "Aqueduct", slug: "aqueduct", raceNumber: 2, raceName: "Evening Sprint", raceClass: "Maiden Claiming", distance: "1207m", startTime: start, runners: 8, stakes: false },
      { date: day, code: "gallops", timezone: "America/New_York", country: "ca", track: "Woodbine", slug: "woodbine", raceNumber: 5, raceName: "Autumn Mile", raceClass: "Stakes", distance: "1609m", startTime: start, runners: 8, stakes: true },
    ],
    results: [],
    stakes: {
      upcoming: [
        { date: day, code: "gallops", timezone: "America/New_York", country: "ca", track: "Woodbine", slug: "woodbine", raceNumber: 5, raceName: "Autumn Mile", raceClass: "Stakes", distance: "1609m", startTime: start, runners: 8, stakes: true },
      ],
      results: [],
    },
    leaders: { horses: [], jockeys: [], trainers: [] },
    inForm: [],
  };
};

const raceWatch = () => ({
  building: false,
  updatedAt: new Date().toISOString(),
  horses: [
    {
      key: "race:gallops|slow joe",
      name: "Slow Joe",
      linked: true,
      raceData: { name: "Slow Joe", code: "gallops" },
      coverImageId: null,
      lists: [],
      race: {
        starts: 3, wins: 1, places: 3, trainer: "B. Cox", jockey: "K. Lee",
        lastStart: null,
        nextEntry: { date: today(), track: "Woodbine", slug: "woodbine", country: "ca", code: "gallops", timezone: "America/New_York", raceNumber: 5, startTime: new Date(Date.now() + 40 * 60_000).toISOString() },
        recent: [],
      },
    },
  ],
});

function meetings() {
  const day = today();
  const soon = new Date(Date.now() + 25 * 60_000).toISOString();
  const later = new Date(Date.now() + 55 * 60_000).toISOString();
  return {
    from: day,
    to: day,
    partial: false,
    meetings: [
      {
        date: day,
        raceCode: "gallops",
        timezone: "America/Los_Angeles",
        track: "Los Alamitos",
        slug: "los-alamitos",
        country: "us",
        abandoned: false,
        races: [
          { number: 1, name: "Maiden Claiming", distance: "6f", raceClass: "MAIDEN CLAIMING", abandoned: false, startTime: soon, timezone: "America/Los_Angeles", runners: 2, purse: 18000, claimingPrice: 16000 },
          { number: 2, name: "Allowance", distance: "1m", raceClass: "ALLOWANCE", abandoned: false, startTime: later, timezone: "America/Los_Angeles", runners: 2, purse: 24000 },
          ...[3, 4, 5, 6, 7, 8].map((number) => ({
            number,
            name: `Race ${number}`,
            distance: "6f",
            raceClass: "ALLOWANCE",
            abandoned: false,
            startTime: later,
            timezone: "America/Los_Angeles",
            runners: 2,
            purse: 20000,
          })),
        ],
      },
      {
        date: day,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Del Mar",
        slug: "del-mar",
        country: "us",
        abandoned: false,
        races: [{ number: 1, name: "Del Mar Allowance", distance: "6f", raceClass: "ALLOWANCE", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 3 }],
      },
    ],
  };
}

const raceDetail = (race: string) => ({
  form: {
    date: today(),
    track: "Los Alamitos",
    raceNumber: Number(race),
    raceName: race === "2" ? "Allowance" : "Maiden Claiming",
    distance: race === "2" ? "1609m" : "1207m",
    condition: "Fast",
    weather: "Clear",
    raceClass: race === "2" ? "ALLOWANCE" : "MAIDEN CLAIMING",
    abandoned: false,
    startTime: new Date(Date.now() + (race === "2" ? 55 : 25) * 60_000).toISOString(),
    timezone: "America/Los_Angeles",
    prizeMoney: "18000",
    purse: 18000,
    claimingPrice: race === "2" ? null : 16000,
    numberOfRunners: 2,
    runners: [
      { number: 1, name: "First Runner", jockey: "A. Rider", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One", form: "1-2-3", mlOdds: "5-2", scratched: false, badges: [{ label: "Blinkers", sentiment: null, detail: null }] },
      { number: 2, name: "Second Runner", jockey: "C. Rider", trainer: "D. Trainer", sire: "Sire Two", dam: "Dam Two", form: "4-5", mlOdds: "8-1", scratched: false, badges: [] },
    ],
  },
  predictions: null,
  results: null,
});

async function mockApp(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member", profile: { racingRole: "owner" } } } });
    if (path === "/api/tv/status") return route.fulfill({ json: LIVE });
    if (path === "/api/tv/playback") {
      const id = url.searchParams.get("channel") === CH_WB ? "WBlive00001" : "LIVEvideo01";
      return route.fulfill({ json: { url: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, title: "Live", kind: "embed", embeddable: true } });
    }
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/overview") return route.fulfill({ json: overview() });
    if (path === "/api/stayblz-data/formfav/meetings") return route.fulfill({ json: meetings() });
    if (path === "/api/stayblz-data/formfav/race") return route.fulfill({ json: raceDetail(url.searchParams.get("race") ?? "1") });
    if (path === "/api/my-racing/race-watch") return route.fulfill({ json: raceWatch() });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: true } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const wide = [...document.querySelectorAll("body *")].filter((node) => node.getBoundingClientRect().right > doc.clientWidth + 1).slice(0, 8).map((node) => `${node.className}`.slice(0, 80));
    return { extra: doc.scrollWidth - doc.clientWidth, wide };
  });
  expect(overflow.extra, overflow.wide.join(" | ")).toBeLessThanOrEqual(1);
}

test("live TV pills use real broadcasts and open the matching stream", async ({ page }) => {
  await mockApp(page);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Stayblz TV (live)" })).toBeVisible();

  const hero = page.locator(".gd-spot");
  await expect(hero.getByRole("link", { name: "Live on Stayblz TV: Woodbine" })).toBeVisible();
  await expect(page.locator(".gd-spot-races").getByRole("link", { name: /Live on Stayblz TV/ })).toHaveCount(0);
  await expect(page.locator(".gd-spot-card").filter({ hasText: "Your entries" }).getByRole("link", { name: "Live on Stayblz TV: Woodbine" })).toBeVisible();

  await hero.getByRole("link", { name: "Live on Stayblz TV: Woodbine" }).click();
  await expect(page).toHaveURL(/\/tv\?/);
  await expect(page).toHaveURL(/stream=UCwoodbineLive0000000001/);
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /WBlive00001/);
});

test("Entries track cards show Live TV in the header without toggling the card", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  const card = page.locator(".sd-ff-meeting").filter({ hasText: "Los Alamitos" }).first();
  await expect(card.getByRole("link", { name: "Live on Stayblz TV: Los Alamitos" })).toBeVisible();
  await expect(card.getByRole("button", { name: /Los Alamitos/ }).first()).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".sd-ff-meeting").filter({ hasText: "Del Mar" }).getByRole("link", { name: /Live on Stayblz TV/ })).toHaveCount(0);

  await card.getByRole("link", { name: "Live on Stayblz TV: Los Alamitos" }).click();
  await expect(page).toHaveURL(/\/tv\?/);
  await expect(page).toHaveURL(/track=Los/);
  await expect(page.locator(".tvg-bar-title")).toContainText("Los Alamitos");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Los Alamitos", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "R1" })).toBeVisible();
  const cardPanel = page.locator(".tvg-today");
  await expect(cardPanel.getByRole("link", { name: "First Runner, horse profile" })).toBeVisible();
  await expect(cardPanel).toContainText("Sire One x Dam One");
  await cardPanel.getByRole("tab", { name: "R2" }).click();
  await expect(cardPanel.locator(".tvg-today-race")).toContainText("Allowance");
});

test("Today's card runner opens the full horse profile page, even when the horse index misses", async ({ page }) => {
  await mockApp(page);
  await page.route("**/api/stayblz-data/formfav/horse**", (route) =>
    route.fulfill({ status: 404, json: { error: "Not found." } }),
  );
  await page.route("**/api/stayblz-data/formfav/search**", (route) =>
    route.fulfill({ json: { results: [] } }),
  );
  await page.goto("/tv?track=Los%20Alamitos");
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("link", { name: "Entries & Results" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Race detail" })).toBeVisible();
  const runner = card.getByRole("link", { name: "First Runner, horse profile" });
  await expect(runner).toHaveAttribute("href", /^\/h\/ff_/);
  await runner.click();
  await expect(page).toHaveURL(/\/h\/ff_/);
  await expect(page.getByRole("heading", { name: "First Runner", level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "First Runner" })).toHaveCount(0);
  await expect(page.locator(".horse-pedigree-line").first()).toContainText("Sire One");
  await expect(page.locator(".horse-pedigree-line").first()).toContainText("Dam One");
});

test("Today's card matches a combined NYRA live label", async ({ page }) => {
  const day = today();
  const soon = new Date(Date.now() + 25 * 60_000).toISOString();
  await mockApp(page);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "live",
        title: "Talking Horses - Saturday December 26, 2026",
        startsAt: null,
        featured: false,
        live: [
          {
            channelId: "UCnyraLive000000000001",
            channelName: "NYRA",
            track: "Aqueduct · Belmont · Saratoga",
            videoId: "NYRAlive001",
            title: "Talking Horses - Saturday December 26, 2026",
            startedAt: "2026-12-26T16:00:00Z",
            viewers: 653,
          },
        ],
      },
    }),
  );
  await page.route("**/api/tv/playback**", (route) =>
    route.fulfill({ json: { url: "https://www.youtube-nocookie.com/embed/NYRAlive001?autoplay=1", title: "Live", kind: "embed", embeddable: true } }),
  );
  await page.route("**/api/stayblz-data/formfav/meetings**", (route) =>
    route.fulfill({
      json: {
        from: day,
        to: day,
        partial: false,
        meetings: [
          {
            date: day,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Aqueduct",
            slug: "aqueduct",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Aqueduct Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 }],
          },
          {
            date: day,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Belmont Park",
            slug: "belmont-park",
            country: "us",
            abandoned: false,
            races: [
              { number: 1, name: "Belmont Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
              { number: 2, name: "Belmont Allowance", distance: "1m", raceClass: "ALLOWANCE", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
              { number: 3, name: "Belmont Claiming", distance: "6f", raceClass: "CLAIMING", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
            ],
          },
        ],
      },
    }),
  );
  await page.route("**/api/stayblz-data/formfav/race**", (route) =>
    route.fulfill({
      json: {
        form: {
          date: day,
          track: "Belmont Park",
          raceNumber: 1,
          raceName: "Belmont Maiden",
          distance: "1207m",
          condition: "Fast",
          weather: "Clear",
          raceClass: "MAIDEN",
          abandoned: false,
          startTime: soon,
          timezone: "America/New_York",
          prizeMoney: "18000",
          purse: 18000,
          claimingPrice: null,
          numberOfRunners: 2,
          runners: [
            { number: 1, name: "Belmont Runner", jockey: "A. Rider", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One", form: "1-2-3", mlOdds: "5-2", scratched: false, badges: [] },
          ],
        },
        predictions: null,
        results: null,
      },
    }),
  );
  await page.goto("/tv");
  await expect(page.locator(".tvg-side-time")).toContainText("Aqueduct · Belmont · Saratoga");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Belmont Park", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "R3" })).toBeVisible();
  await expect(page.locator(".tvg-today").getByRole("link", { name: "Belmont Runner, horse profile" })).toBeVisible();
});

test("Today's card matches a combined Woodbine · Mohawk live label", async ({ page }) => {
  const day = today();
  const soon = new Date(Date.now() + 25 * 60_000).toISOString();
  await mockApp(page);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "live",
        title: "Mohawk harness card",
        startsAt: null,
        featured: false,
        live: [
          {
            channelId: CH_WB,
            channelName: "Woodbine",
            track: "Woodbine · Mohawk",
            videoId: "WBlive00001",
            title: "Mohawk harness card",
            startedAt: "2026-12-26T16:00:00Z",
            viewers: 80,
          },
        ],
      },
    }),
  );
  await page.route("**/api/stayblz-data/formfav/meetings**", (route) =>
    route.fulfill({
      json: {
        from: day,
        to: day,
        partial: false,
        meetings: [
          {
            date: day,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Woodbine",
            slug: "woodbine",
            country: "ca",
            abandoned: false,
            races: [{ number: 1, name: "Woodbine Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 }],
          },
          {
            date: day,
            raceCode: "harness",
            timezone: "America/New_York",
            track: "Woodbine Mohawk Park",
            slug: "woodbine-mohawk-park",
            country: "ca",
            abandoned: false,
            races: [
              { number: 1, name: "Mohawk Pace", distance: "1m", raceClass: "PACE", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
              { number: 2, name: "Mohawk Trot", distance: "1m", raceClass: "TROT", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
            ],
          },
        ],
      },
    }),
  );
  await page.route("**/api/stayblz-data/formfav/race**", (route) =>
    route.fulfill({
      json: {
        form: {
          date: day,
          track: "Woodbine Mohawk Park",
          raceNumber: 1,
          raceName: "Mohawk Pace",
          distance: "1609m",
          condition: "Fast",
          weather: "Clear",
          raceClass: "PACE",
          abandoned: false,
          startTime: soon,
          timezone: "America/New_York",
          prizeMoney: "18000",
          purse: 18000,
          claimingPrice: null,
          numberOfRunners: 1,
          runners: [{ number: 1, name: "Mohawk Runner", jockey: "A. Driver", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One", form: "1-2-3", mlOdds: "5-2", scratched: false, badges: [] }],
        },
        predictions: null,
        results: null,
      },
    }),
  );
  await page.goto("/tv");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Woodbine Mohawk Park", exact: true })).toBeVisible();
  await expect(page.locator(".tvg-today").getByRole("link", { name: "Mohawk Runner, horse profile" })).toBeVisible();
});

test("switching live streams updates Today's card without a reload", async ({ page }) => {
  const day = today();
  const soon = new Date(Date.now() + 25 * 60_000).toISOString();
  const santa = "UCxRmRUB3kX-X-_9YsNFhq3g";
  const nyra = "UCnyraLive000000000001";
  await mockApp(page);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "live",
        title: "Santa Anita Live",
        startsAt: null,
        featured: false,
        live: [
          { channelId: santa, channelName: "Santa Anita", track: "Santa Anita", videoId: "SAlive00001", title: "Santa Anita Live", startedAt: "2026-12-28T18:00:00Z", viewers: 400 },
          { channelId: nyra, channelName: "NYRA", track: "Aqueduct · Belmont · Saratoga", videoId: "NYRAlive001", title: "Talking Horses", startedAt: "2026-12-28T17:00:00Z", viewers: 650 },
        ],
      },
    }),
  );
  await page.route("**/api/tv/playback**", (route) => {
    const channel = new URL(route.request().url()).searchParams.get("channel");
    const id = channel === nyra ? "NYRAlive001" : "SAlive00001";
    return route.fulfill({ json: { url: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, title: "Live", kind: "embed", embeddable: true } });
  });
  await page.route("**/api/stayblz-data/formfav/meetings**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return route.fulfill({
      json: {
        from: day,
        to: day,
        partial: false,
        meetings: [
          {
            date: day, raceCode: "gallops", timezone: "America/Los_Angeles", track: "Santa Anita", slug: "santa-anita", country: "us", abandoned: false,
            races: [
              { number: 1, name: "Santa Anita Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/Los_Angeles", runners: 2 },
              { number: 8, name: "Santa Anita Feature", distance: "1m", raceClass: "STAKES", abandoned: false, startTime: soon, timezone: "America/Los_Angeles", runners: 2 },
            ],
          },
          {
            date: day, raceCode: "gallops", timezone: "America/New_York", track: "Aqueduct", slug: "aqueduct", country: "us", abandoned: false,
            races: [{ number: 1, name: "Aqueduct Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 }],
          },
          {
            date: day, raceCode: "gallops", timezone: "America/New_York", track: "Belmont Park", slug: "belmont-park", country: "us", abandoned: false,
            races: [
              { number: 1, name: "Belmont Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
              { number: 2, name: "Belmont Allowance", distance: "1m", raceClass: "ALLOWANCE", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
              { number: 3, name: "Belmont Claiming", distance: "6f", raceClass: "CLAIMING", abandoned: false, startTime: soon, timezone: "America/New_York", runners: 2 },
            ],
          },
        ],
      },
    });
  });
  await page.route("**/api/stayblz-data/formfav/race**", (route) => {
    const url = new URL(route.request().url());
    const track = url.searchParams.get("track") ?? "";
    const race = url.searchParams.get("race") ?? "1";
    const name = track.includes("belmont") ? "Belmont Runner" : track.includes("aqueduct") ? "Aqueduct Runner" : "Santa Anita Runner";
    return route.fulfill({
      json: {
        form: {
          date: day, track, raceNumber: Number(race), raceName: `Race ${race}`, distance: "1207m", condition: "Fast", weather: "Clear",
          raceClass: "MAIDEN", abandoned: false, startTime: soon, timezone: "America/New_York", prizeMoney: "18000", purse: 18000,
          claimingPrice: null, numberOfRunners: 1,
          runners: [{ number: 1, name, jockey: "A. Rider", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One", form: "1-2-3", mlOdds: "5-2", scratched: false, badges: [] }],
        },
        predictions: null, results: null,
      },
    });
  });

  await page.goto(`/tv?live=${santa}&stream=${santa}&track=${encodeURIComponent("Santa Anita")}`);
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("heading", { name: "Santa Anita", exact: true })).toBeVisible({ timeout: 15_000 });
  await card.getByRole("tab", { name: "R8" }).click();
  await expect(card.getByRole("tab", { name: "R8" })).toHaveAttribute("aria-selected", "true");

  const liveNow = page.getByRole("list", { name: "Tracks live now" });
  await liveNow.getByRole("button", { name: /NYRA/ }).click();
  await expect(page).toHaveURL(new RegExp(`live=${nyra}`));
  await expect(card.getByRole("heading", { name: "Belmont Park", exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(card.getByRole("tab", { name: "R8" })).toHaveCount(0);
  await expect(card.getByRole("tab", { name: "R3" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Belmont Runner, horse profile" })).toBeVisible();

  await liveNow.getByRole("button", { name: /Santa Anita/ }).click();
  await expect(page).toHaveURL(new RegExp(`live=${santa}`));
  await expect(card.getByRole("heading", { name: "Santa Anita", exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(card.getByRole("tab", { name: "R8" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Santa Anita Runner, horse profile" })).toBeVisible();
});

test("Today's card stays off when the live track has no meeting", async ({ page }) => {
  await mockApp(page);
  await page.route("**/api/stayblz-data/formfav/meetings**", (route) =>
    route.fulfill({ json: { from: today(), to: today(), partial: false, meetings: [] } }),
  );
  await page.goto(`/tv?track=${encodeURIComponent("Los Alamitos Race Course")}`);
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  await expect(page.locator(".tvg-today")).toHaveCount(0);
});

test("live TV surfaces fit phone, tablet, and desktop in light and dark", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await mockApp(page, theme);
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("/dashboard");
      await expect(page.getByRole("link", { name: "Live on Stayblz TV: Woodbine" }).first()).toBeVisible();
      await noOverflow(page);
      await page.goto("/stayblz-data");
      const liveCard = page.locator(".sd-ff-meeting").filter({ hasText: "Los Alamitos" });
      const livePill = liveCard.getByRole("link", { name: /Live on Stayblz TV/ });
      const postTime = liveCard.locator(".sd-ff-head-side .sd-time");
      await expect(livePill).toBeVisible();
      await expect(postTime).toBeVisible();
      const pillBox = (await livePill.boundingBox())!;
      const timeBox = (await postTime.boundingBox())!;
      const separated =
        pillBox.x + pillBox.width <= timeBox.x + 0.5 ||
        timeBox.x + timeBox.width <= pillBox.x + 0.5 ||
        pillBox.y + pillBox.height <= timeBox.y + 0.5 ||
        timeBox.y + timeBox.height <= pillBox.y + 0.5;
      expect(separated, `Live TV pill overlaps post time at ${width}px ${theme}`).toBeTruthy();
      await noOverflow(page);
      await page.goto("/tv?track=Los%20Alamitos");
      await expect(page.locator(".tvg-today")).toBeVisible();
      await expect(page.getByRole("tab", { name: "R8" })).toBeVisible();
      const playerBox = (await page.locator(".tvg-screen").boundingBox())!;
      const todayBox = (await page.locator(".tvg-today").boundingBox())!;
      const sideBox = (await page.locator(".tvg-side").boundingBox())!;
      if (width === 390 || width === 768) {
        expect(playerBox.width, `player fills the page column at ${width}px`).toBeGreaterThanOrEqual(width - 28);
        expect(Math.abs(playerBox.x - (width - (playerBox.x + playerBox.width))), `player side margins match at ${width}px`).toBeLessThanOrEqual(2);
      }
      const r8 = (await page.getByRole("tab", { name: "R8" }).boundingBox())!;
      expect(todayBox.y, `Today's card sits under the player at ${width}px`).toBeGreaterThanOrEqual(playerBox.y + playerBox.height - 1);
      expect(r8.x + r8.width, `R8 stays inside Today's card at ${width}px`).toBeLessThanOrEqual(todayBox.x + todayBox.width + 0.5);
      if (width >= 1280) {
        expect(todayBox.x).toBeLessThan(sideBox.x);
        expect(Math.abs(todayBox.x - playerBox.x)).toBeLessThan(2);
        expect(sideBox.y).toBeLessThan(playerBox.y + playerBox.height);
        expect(todayBox.width, `Today's card spans the stage at ${width}px`).toBeGreaterThan(playerBox.width + 40);
        expect(Math.abs(sideBox.height - playerBox.height), `side panel matches the player at ${width}px`).toBeLessThan(8);
      }
      if (width === 768) {
        expect(todayBox.y).toBeGreaterThanOrEqual(sideBox.y + sideBox.height - 1);
      }
      await expect(page.locator(".tvg-today-live")).toHaveCount(0);
      await expect(page.locator(".tvg-side .tvg-now")).toHaveCount(0);
      const liveBadge = page.locator(".tvg-screen-bar .tvg-onscreen.is-live");
      const badgeFill = await liveBadge.evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(badgeFill, `LIVE badge is frosted at ${width}px ${theme}`).not.toMatch(/rgba?\(\s*15,\s*159,\s*120/);
      await noOverflow(page);
      const taps = await page.locator(".live-tv-pill, .tvg-today-races button, .tvg-today-actions .tvg-btn").evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().height),
      );
      expect(taps.every((height) => Math.round(height) >= 44)).toBeTruthy();
      if (width === 390 || width === 1280 || width === 1440) {
        const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
        await expect(ask).toBeVisible();
        const askBox = (await ask.boundingBox())!;
        expect(askBox.height).toBeGreaterThanOrEqual(44);
        const cards = await page.locator(".tvg-today-runners li").evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return { right: box.right, name: node.textContent?.slice(0, 40) ?? "" };
          }),
        );
        for (const card of cards) {
          if (width === 390) {
            expect(card.right, `runner card ${card.name} stays on screen at ${width}px ${theme}`).toBeLessThanOrEqual(width + 0.5);
          } else {
            expect(card.right, `runner card ${card.name} ends before Ask Stayblz AI at ${width}px ${theme}`).toBeLessThanOrEqual(askBox.x - 4);
          }
        }
        await page.locator(".tvg-today-runners li").last().scrollIntoViewIfNeeded();
        const last = (await page.locator(".tvg-today-runners li").last().boundingBox())!;
        const askAfter = (await ask.boundingBox())!;
        const overlap =
          askAfter.x < last.x + last.width &&
          askAfter.x + askAfter.width > last.x &&
          askAfter.y < last.y + last.height &&
          askAfter.y + askAfter.height > last.y;
        expect(overlap, `Ask Stayblz AI overlaps the last runner at ${width}px ${theme}`).toBeFalsy();
        await expect(page.locator("#page-note-slot")).toHaveCount(1);
        await expect(page.locator("#install-note-slot")).toHaveCount(1);
      }
      if (width === 390) {
        const tabs = page.locator(".tvg-tabs");
        await expect(page.getByRole("tab", { name: "Live" })).toBeVisible();
        expect(await tabs.evaluate((node) => node.scrollLeft), "tab row starts at Live").toBeLessThanOrEqual(1);
        const title = page.locator(".tvg-bar-title");
        await expect(title).toContainText("Los Alamitos");
        expect(await title.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), "player title stays fully readable at 390px").toBeTruthy();
        const titleBox = (await title.boundingBox())!;
        expect(titleBox.width, "player title is wider than a couple of letters").toBeGreaterThan(120);
        for (const name of ["Live", "Replays", "Workouts", "Sales", "Shows"] as const) {
          const tab = page.getByRole("tab", { name });
          await tab.scrollIntoViewIfNeeded();
          const box = (await tab.boundingBox())!;
          expect(box.x, `${name} starts fully visible at 390px`).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, `${name} stays fully on screen at 390px`).toBeLessThanOrEqual(width + 0.5);
          expect(await tab.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), `${name} is not clipped mid-letter`).toBeTruthy();
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
        await page.locator(".tvg-tabs-wrap").evaluate((node) => node.scrollIntoView({ block: "center" }));
        const shows = page.getByRole("tab", { name: "Shows" });
        const showsBox = (await shows.boundingBox())!;
        const tabbar = (await page.locator(".gx-tabbar").boundingBox())!;
        expect(showsBox.y + showsBox.height, "Shows stays above the bottom bar at 390px").toBeLessThanOrEqual(tabbar.y + 0.5);
      }
      if (width === 390 || width === 768) {
        const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
        if (await ask.count()) {
          const askBox = (await ask.boundingBox())!;
          const targets = [
            page.locator(".tvg-tabs"),
            page.getByRole("tab", { name: "Sales" }),
            page.getByRole("region", { name: "Live now" }),
            page.locator(".tvg-soon-card"),
            page.getByRole("region", { name: "Replays" }),
            page.locator(".tvg-toolbar"),
          ];
          for (const target of targets) {
            if (!(await target.count())) continue;
            await target.first().evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest" }));
            const box = (await target.first().boundingBox())!;
            const visibleRight = Math.min(box.x + box.width, width);
            expect(box.x, `${await target.first().evaluate((node) => node.className || node.tagName)} starts on screen at ${width}px`).toBeGreaterThanOrEqual(-0.5);
            expect(visibleRight, `${await target.first().evaluate((node) => node.className || node.tagName)} stays on screen at ${width}px`).toBeLessThanOrEqual(width + 0.5);
          }
          expect(askBox.height).toBeGreaterThanOrEqual(44);
        }
      }
      if (width === 768) {
        await page.locator(".gx-footer").scrollIntoViewIfNeeded();
        const footer = (await page.locator(".gx-footer").boundingBox())!;
        const tabbar = (await page.locator(".gx-tabbar").boundingBox())!;
        expect(footer.y + footer.height, "768 footer clears the bottom bar").toBeLessThanOrEqual(tabbar.y + 1);
      }
      const posters = page.getByRole("region", { name: "Live now" }).locator(".tvg-brand-poster");
      await expect(posters.first()).toContainText("STAYBLZ.");
      await expect(posters.filter({ hasText: "Los Alamitos" })).toHaveCount(1);
    }
  }
});
