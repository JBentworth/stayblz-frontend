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
    { channelId: CH_LA, channelName: "Los Alamitos Race Course", track: "Los Alamitos", videoId: "LIVEvideo01", title: "Race 4", startedAt: new Date().toISOString(), viewers: 500 },
    { channelId: CH_WB, channelName: "Woodbine", track: "Woodbine", videoId: "WBlive00001", title: "Autumn Mile", startedAt: new Date().toISOString(), viewers: 80 },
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
      { number: 1, name: "First Runner", jockey: "A. Rider", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One", age: 2, sex: "Gelding", barrier: 1, form: "1-2-3", mlOdds: "5-2", scratched: false, badges: [{ label: "Blinkers", sentiment: null, detail: null }] },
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
    if (path === "/api/auth/me")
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
  await expect(page.locator(".tvg-side-time")).toContainText("Los Alamitos");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Los Alamitos", exact: true })).toHaveCount(0);
  await expect(page.locator(".tvg-today #tvg-today-title")).toContainText("2026");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Today's entries" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Race 1" })).toBeVisible();
  const cardPanel = page.locator(".tvg-today");
  await expect(cardPanel.getByRole("button", { name: "First Runner" })).toBeVisible();
  await expect(cardPanel).toContainText("Sire One × Dam One");
  await expect(cardPanel).toContainText("2G");
  await expect(cardPanel).toContainText("PP 1");
  await cardPanel.getByRole("tab", { name: "Race 2" }).click();
  await expect(cardPanel.locator(".tvg-today-race")).toContainText("Allowance");
});

test("Today's card runner opens a horse profile, even when the horse index misses", async ({ page }) => {
  await mockApp(page);
  await page.route("**/api/stayblz-data/formfav/horse**", (route) =>
    route.fulfill({ status: 404, json: { error: "Not found." } }),
  );
  await page.route("**/api/stayblz-data/formfav/search**", (route) =>
    route.fulfill({ json: { results: [] } }),
  );
  await page.goto("/tv?track=Los%20Alamitos");
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("button", { name: "Race detail" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Entries & Results", exact: true })).toHaveCount(0);
  await card.getByRole("button", { name: "First Runner" }).click();
  const dialog = page.getByRole("dialog", { name: "First Runner" });
  await expect(dialog.getByRole("heading", { name: "First Runner", level: 2 })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Pedigree" })).toBeVisible();
  await expect(dialog.getByText("Sire One", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Dam One", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Sire One × Dam One")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "Connections" })).toBeVisible();
  await expect(dialog.getByText("A. Rider", { exact: true })).toBeVisible();
  await expect(dialog.getByText("B. Trainer", { exact: true })).toBeVisible();
  await expect(dialog).toContainText("Form 1-2-3");
  await expect(dialog.getByText("Pedigree: Not on file")).toHaveCount(0);
  await expect(dialog.getByText("Jockey Not on file")).toHaveCount(0);
  await expect(dialog.getByText("Career figures: Not on file")).toHaveCount(0);
  await expect(dialog.getByText("No past races on file yet.")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Pedigree" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Race history" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open horse page" })).toHaveAttribute("href", /\/h\/ff_/);
  await expect(dialog.getByText("Not found.")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("an unmatched live track still shows an entries section", async ({ page }) => {
  await mockApp(page);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        ...LIVE,
        live: [{ channelId: CH_LA, channelName: "Unknown Downs", track: "Unknown Downs", videoId: "LIVEvideo01", title: "Race 4", startedAt: new Date().toISOString(), viewers: 12 }],
      },
    }),
  );
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  const entries = page.locator(".tvg-today");
  await expect(entries.getByRole("heading", { name: "Today's meetings" })).toBeVisible();
  await expect(entries.getByRole("button", { name: "Race detail" })).toBeVisible();
  await expect(entries.getByRole("option", { name: /Los Alamitos/ })).toBeVisible();
  await entries.getByRole("option", { name: /Los Alamitos/ }).click();
  await expect(entries.getByRole("heading", { name: "Los Alamitos" })).toBeVisible();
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
      await expect(page.getByRole("tab", { name: "Race 8" })).toBeVisible();
      const playerBox = (await page.locator(".tvg-screen").boundingBox())!;
      const todayBox = (await page.locator(".tvg-today").boundingBox())!;
      const sideBox = (await page.locator(".tvg-side").boundingBox())!;
      const r8 = page.getByRole("tab", { name: "Race 8" });
      await r8.scrollIntoViewIfNeeded();
      const r8box = (await r8.boundingBox())!;
      expect(todayBox.y, `Today's card sits under the player at ${width}px`).toBeGreaterThanOrEqual(playerBox.y + playerBox.height - 1);
      expect(r8box.x + r8box.width, `R8 stays inside Today's card at ${width}px`).toBeLessThanOrEqual(todayBox.x + todayBox.width + 0.5);
      if (width >= 1280) {
        expect(todayBox.x).toBeLessThan(sideBox.x);
        expect(Math.abs(todayBox.x - playerBox.x)).toBeLessThan(2);
        expect(sideBox.y).toBeLessThan(playerBox.y + playerBox.height);
        expect(todayBox.width, `Today's card spans the stage at ${width}px`).toBeGreaterThan(playerBox.width + 40);
        expect(Math.abs(sideBox.height - playerBox.height), `side panel matches the player at ${width}px`).toBeLessThan(8);
        await page.evaluate(() => window.scrollTo(0, 480));
        const headerTop = (await page.locator(".gx-header").boundingBox())!;
        expect(headerTop.y, `desktop header keeps its top inset at ${width}px ${theme}`).toBeGreaterThan(8);
        const gapHit = await page.evaluate(() => {
          const hit = document.elementFromPoint(Math.round(window.innerWidth / 2), 2);
          return { tag: hit?.tagName ?? "", cls: hit?.className?.toString?.() ?? "" };
        });
        expect(gapHit.tag, `scrolled content stays out of the desktop header gap at ${width}px ${theme}`).not.toBe("IFRAME");
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      if (width === 390 || width === 768) {
        const phoneHeader = (await page.locator(".gx-header").boundingBox())!;
        expect(phoneHeader.y, `phone header stays near the top at ${width}px ${theme}`).toBeLessThan(16);
      }
      if (width === 768) {
        expect(todayBox.y).toBeGreaterThanOrEqual(sideBox.y + sideBox.height - 1);
      }
      await expect(page.locator(".tvg-today")).not.toContainText("Race 4");
      await expect(page.locator(".tvg-side .tvg-now")).toHaveCount(0);
      await expect(page.locator(".tvg-side-time")).toContainText("Los Alamitos");
      await expect(page.locator(".tvg-today").getByRole("heading", { name: "Los Alamitos", exact: true })).toHaveCount(0);
      await expect(page.locator(".tvg-today #tvg-today-title")).toContainText("2026");
      const liveBadge = page.locator(".tvg-screen-bar .tvg-onscreen.is-live");
      const badgeFill = await liveBadge.evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(badgeFill, `LIVE badge is frosted at ${width}px ${theme}`).not.toMatch(/rgba?\(\s*15,\s*159,\s*120/);
      await noOverflow(page);
      const taps = await page.locator(".live-tv-pill, .tvg-today-races button, .tvg-today-chips button, .tvg-today-actions .tvg-btn").evaluateAll((nodes) =>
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
          expect(card.right, `runner card ${card.name} ends before Ask Stayblz AI at ${width}px ${theme}`).toBeLessThanOrEqual(askBox.x - 4);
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
            const askNow = (await ask.boundingBox())!;
            const visibleRight = Math.min(box.x + box.width, width);
            expect(visibleRight, `${await target.first().evaluate((node) => node.className || node.tagName)} ends before Ask at ${width}px`).toBeLessThanOrEqual(askNow.x - 2);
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
      if (width >= 1280) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const liveCard = await page.evaluate(() => {
          const header = document.querySelector(".gx-header")!.getBoundingClientRect();
          const cards = [...document.querySelectorAll(".tvg-live-now .tvg-card")].map((node) => node.getBoundingClientRect().top);
          const title = document.querySelector("#tvg-live-title")?.getBoundingClientRect();
          const section = document.querySelector(".tvg-live-now")?.getBoundingClientRect();
          return { headerBottom: header.bottom, cardTop: cards.length ? Math.min(...cards) : null, titleTop: title?.top ?? null, sectionTop: section?.top ?? null };
        });
        expect(liveCard.sectionTop, `Live now panel stays below the header at ${width}px ${theme}`).toBeGreaterThanOrEqual(liveCard.headerBottom - 0.5);
        expect(liveCard.titleTop, `Live now heading stays below the header at ${width}px ${theme}`).toBeGreaterThanOrEqual(liveCard.headerBottom - 0.5);
        expect(liveCard.cardTop, `Live now card stays below the header at ${width}px ${theme}`).toBeGreaterThanOrEqual(liveCard.headerBottom - 0.5);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      const posters = page.getByRole("region", { name: "Live now" }).locator(".tvg-brand-poster");
      await expect(posters.first()).toContainText("STAYBLZ.");
      await expect(posters.filter({ hasText: "Los Alamitos" })).toHaveCount(1);
    }
  }
});

const CH_NYRA = "UCnyraLive000000000001";
const NYRA_TRACK = "Aqueduct · Belmont · Saratoga";

function belmontMeeting(startTime: string) {
  const day = today();
  return {
    date: day,
    raceCode: "gallops",
    timezone: "America/New_York",
    track: "Belmont Park",
    slug: "belmont-park",
    country: "us",
    abandoned: false,
    races: [
      { number: 1, name: "Belmont Maiden", distance: "6f", raceClass: "MAIDEN", abandoned: false, startTime, timezone: "America/New_York", runners: 2, purse: 80000 },
      { number: 2, name: "Belmont Allowance", distance: "1m", raceClass: "ALLOWANCE", abandoned: false, startTime: new Date(Date.parse(startTime) + 30 * 60_000).toISOString(), timezone: "America/New_York", runners: 2, purse: 90000 },
    ],
  };
}

function oaklawnMeeting(startTime: string) {
  const day = today();
  return {
    date: day,
    raceCode: "gallops",
    timezone: "America/Chicago",
    track: "Oaklawn Park",
    slug: "oaklawn-park",
    country: "us",
    abandoned: false,
    races: [{ number: 8, name: "Oaklawn Claiming", distance: "6f", raceClass: "CLAIMING", abandoned: false, startTime, timezone: "America/Chicago", runners: 1, purse: 12500 }],
  };
}

function aqueductMeeting(startTime: string) {
  const day = today();
  return {
    date: day,
    raceCode: "gallops",
    timezone: "America/New_York",
    track: "Aqueduct",
    slug: "aqueduct",
    country: "us",
    abandoned: false,
    races: [{ number: 1, name: "Aqueduct Claiming", distance: "6f", raceClass: "CLAIMING", abandoned: false, startTime, timezone: "America/New_York", runners: 2, purse: 40000 }],
  };
}

async function mockNyra(page: Page, meetings: unknown[], runners: string[] = ["Belmont Runner"]) {
  await mockApp(page);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "live",
        title: "Race 1",
        startsAt: null,
        featured: false,
        runners,
        live: [
          {
            channelId: CH_NYRA,
            channelName: "America's Day at the Races",
            track: NYRA_TRACK,
            videoId: "NYRAlive001",
            title: "America's Day at the Races",
            startedAt: new Date().toISOString(),
            viewers: 1200,
          },
        ],
      },
    }),
  );
  await page.route("**/api/tv/playback**", (route) =>
    route.fulfill({ json: { url: "https://www.youtube-nocookie.com/embed/NYRAlive001?autoplay=1", title: "Live", kind: "embed", embeddable: true } }),
  );
  await page.route("**/api/stayblz-data/formfav/meetings**", (route) =>
    route.fulfill({ json: { from: today(), to: today(), partial: false, meetings } }),
  );
  await page.route("**/api/stayblz-data/formfav/race**", (route) => {
    const url = new URL(route.request().url());
    const track = url.searchParams.get("track") ?? "";
    const belmont = track.includes("belmont");
    const oaklawn = track.includes("oaklawn");
    return route.fulfill({
      json: {
        form: {
          date: today(),
          track: oaklawn ? "Oaklawn Park" : belmont ? "Belmont Park" : "Aqueduct",
          raceNumber: Number(url.searchParams.get("race") ?? "1"),
          raceName: oaklawn ? "Oaklawn Claiming" : belmont ? "Belmont Maiden" : "Aqueduct Claiming",
          distance: "1207m",
          condition: "Fast",
          weather: "Clear",
          raceClass: belmont ? "MAIDEN" : "CLAIMING",
          abandoned: false,
          startTime: new Date(Date.now() - 5 * 60_000).toISOString(),
          timezone: "America/New_York",
          purse: belmont ? 80000 : 40000,
          numberOfRunners: 1,
          runners: [
            {
              number: 1,
              name: oaklawn ? "Oaklawn Runner" : belmont ? "Belmont Runner" : "Aqueduct Runner",
              jockey: "A. Rider",
              trainer: "B. Trainer",
              sire: "Sire One",
              dam: "Dam One",
              form: "1-2-3",
              mlOdds: "5-2",
              scratched: false,
              badges: [],
            },
          ],
        },
        predictions: null,
        results: null,
      },
    });
  });
  await page.route("**/api/stayblz-data/formfav/horse**", (route) => route.fulfill({ status: 404, json: { error: "Not found." } }));
  await page.route("**/api/stayblz-data/formfav/search**", (route) => route.fulfill({ json: { results: [] } }));
}

test("NYRA multi-track label shows Belmont Park and opens a runner", async ({ page }) => {
  const racing = new Date(Date.now() - 5 * 60_000).toISOString();
  await mockNyra(page, [belmontMeeting(racing), oaklawnMeeting(racing), meetings().meetings[0]]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tv");
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("searchbox", { name: "Find a track or horse" })).toBeVisible();
  await expect(card.getByRole("option", { name: /Belmont Park/ })).toBeVisible();
  await expect(card.getByRole("option", { name: /Oaklawn Park/ })).toBeVisible();
  await card.getByRole("searchbox", { name: "Find a track or horse" }).fill("Oaklawn");
  await expect(card.getByRole("option", { name: /Oaklawn Park/ })).toBeVisible();
  await expect(card.getByRole("option", { name: /Belmont Park/ })).toHaveCount(0);
  await card.getByRole("option", { name: /Oaklawn Park/ }).click();
  await expect(card.getByRole("heading", { name: "Oaklawn Park", exact: true })).toBeVisible();
  await card.getByRole("searchbox", { name: "Find a track or horse" }).fill("");
  await card.getByRole("option", { name: /Belmont Park/ }).click();
  await expect(card.getByRole("heading", { name: "Belmont Park", exact: true })).toBeVisible();
  await expect(card.getByRole("tab", { name: "Race 1" })).toBeVisible();
  await expect(card.getByRole("tab", { name: "Race 2" })).toBeVisible();
  await expect(card.getByText("On screen now")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Race detail" })).toHaveCount(1);
  await expect(card.getByRole("link", { name: "Entries & Results", exact: true })).toHaveCount(0);
  await expect(card.getByText("The broadcast does not name every track")).toHaveCount(0);
  await expect(card.getByText("No racing at Aqueduct")).toHaveCount(0);
  await card.getByRole("option", { name: /Aqueduct/ }).click();
  await expect(card.getByText("No racing at Aqueduct")).toBeVisible();
  await card.getByRole("option", { name: /Saratoga/ }).click();
  await expect(card.getByText("No racing at Saratoga")).toBeVisible();
  await card.getByRole("option", { name: /Belmont Park/ }).click();
  await card.getByRole("searchbox", { name: "Find a track or horse" }).fill("Oaklawn Runner");
  await expect(card.getByRole("button", { name: "Oaklawn Runner" })).toBeVisible();
  await card.getByRole("searchbox", { name: "Find a track or horse" }).fill("");
  const box = await card.locator(".tvg-today-date").first().boundingBox();
  expect(box, "race date is on the phone screen").toBeTruthy();
  expect(box!.y).toBeLessThan(844);
  await card.getByRole("button", { name: "Belmont Runner" }).click();
  const dialog = page.getByRole("dialog", { name: "Belmont Runner" });
  await expect(dialog.getByRole("heading", { name: "Belmont Runner", level: 2 })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator(".tvg-runners").getByRole("button", { name: "Belmont Runner" }).click();
  await expect(page.getByRole("dialog", { name: "Belmont Runner" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator("form.tvg-search").getByRole("searchbox").fill("Belmont Runner");
  await page.locator("form.tvg-search").getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("region", { name: "Horse finder" }).getByRole("button", { name: "Belmont Runner" }).click();
  await expect(page.getByRole("dialog", { name: "Belmont Runner" })).toBeVisible();
});

test("two NYRA meetings show a track switch and keep the racing card first", async ({ page }) => {
  const racing = new Date(Date.now() - 5 * 60_000).toISOString();
  const later = new Date(Date.now() + 90 * 60_000).toISOString();
  await mockNyra(page, [aqueductMeeting(later), belmontMeeting(racing)]);
  await page.goto("/tv");
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("option", { name: /Belmont Park/ })).toBeVisible();
  await expect(card.getByRole("option", { name: /Aqueduct/ })).toBeVisible();
  await expect(card.getByRole("button", { name: "Belmont Runner" })).toBeVisible();
  await card.getByRole("option", { name: /Aqueduct/ }).click();
  await expect(card.getByRole("heading", { name: "Aqueduct", exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Aqueduct Runner" })).toBeVisible();
});

test("featured live player still shows the live track entries", async ({ page }) => {
  const racing = new Date(Date.now() - 5 * 60_000).toISOString();
  await mockNyra(page, [belmontMeeting(racing)]);
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "live",
        title: "Stayblz TV live",
        featured: true,
        runners: ["Belmont Runner"],
        live: [
          {
            channelId: CH_NYRA,
            channelName: "America's Day at the Races",
            track: NYRA_TRACK,
            videoId: "NYRAlive001",
            title: "America's Day at the Races",
            startedAt: new Date().toISOString(),
            viewers: 1200,
          },
        ],
      },
    }),
  );
  await page.goto("/tv?live=featured");
  await expect(page.locator(".tvg-today").getByRole("heading", { name: "Belmont Park", exact: true })).toBeVisible();
});

test("after the NYRA broadcast ends, Belmont entries and results stay under the video", async ({ page }) => {
  const racing = new Date(Date.now() - 5 * 60_000).toISOString();
  await mockNyra(page, [belmontMeeting(racing), oaklawnMeeting(racing)]);
  await page.route("**/api/tv/youtube", (route) =>
    route.fulfill({
      json: {
        channels: [{ id: CH_NYRA, name: "NYRA", track: NYRA_TRACK, breed: "Thoroughbred", streamsCards: true }],
        videos: [],
      },
    }),
  );
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({
      json: {
        state: "off_air",
        title: null,
        featured: false,
        live: [],
        latest: {
          channelId: CH_NYRA,
          channelName: "America's Day at the Races",
          videoId: "NYRAreply01",
          title: "America's Day at the Races - Sunday December 20, 2026",
          endedAt: new Date().toISOString(),
        },
      },
    }),
  );
  await page.route("**/api/stayblz-data/formfav/race**", (route) =>
    route.fulfill({
      json: {
        form: {
          date: today(),
          track: "Belmont Park",
          raceNumber: 1,
          raceName: "Belmont Maiden",
          distance: "1207m",
          raceClass: "MAIDEN",
          startTime: racing,
          runners: [{ number: 1, name: "Belmont Runner", jockey: "A. Rider", trainer: "B. Trainer", sire: "Sire One", dam: "Dam One" }],
        },
        predictions: null,
        results: { status: "official", placings: [{ number: 1, name: "Belmont Runner", position: 1 }] },
      },
    }),
  );
  await page.goto("/tv");
  const card = page.locator(".tvg-today");
  await expect(card.getByRole("heading", { name: "Today's meetings" })).toBeVisible();
  await expect(card.getByRole("option", { name: /Belmont Park/ })).toBeVisible();
  await expect(card.getByRole("option", { name: /Oaklawn Park/ })).toBeVisible();
  await card.getByRole("option", { name: /Belmont Park/ }).click();
  await expect(card.getByRole("heading", { name: "Belmont Park", exact: true })).toBeVisible();
  await expect(card.getByText("Results", { exact: true })).toBeVisible();
  await expect(card.getByText("Finished 1st")).toBeVisible();
  const raceDay = await card.locator(".tvg-today-date").first().innerText();
  await expect(page.locator(".tvg-side-time")).toContainText(raceDay);
});

test("phone and tablet entries keep one track and date, and the last runner clears the bottom bar", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await mockApp(page, theme);
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("/tv?track=Los%20Alamitos");
      const card = page.locator(".tvg-today");
      await expect(page.locator(".tvg-side-time")).toContainText("Los Alamitos");
      await expect(card.getByRole("heading", { name: "Los Alamitos", exact: true })).toHaveCount(0);
      await expect(card.locator("#tvg-today-title")).toContainText("2026");
      await expect(card.getByRole("heading", { name: "Today's entries" })).toHaveCount(0);
      await expect(card.getByRole("button", { name: "First Runner" })).toBeVisible();
      await expect(card).toContainText("2G");
      await expect(card).toContainText("PP 1");
      const sideTime = page.locator(".tvg-side-time");
      await expect(sideTime).toContainText("Los Alamitos");
      await expect(sideTime).toContainText("watching");
      await expect(page.locator(".tvg-side-head .tvg-label")).toHaveCount(0);
      const timeBox = (await sideTime.boundingBox())!;
      expect(timeBox.height, `viewer count stays on one line at ${width}px ${theme}`).toBeLessThan(32);
      if (width === 390) {
        const player = (await page.locator(".tvg-player").boundingBox())!;
        expect(player.width, `live picture spans the phone width in ${theme}`).toBeGreaterThanOrEqual(width - 1);
        expect(Math.abs(player.height - (player.width * 9) / 16), `live picture stays 16:9 in ${theme}`).toBeLessThan(2);
        const raceButtons = await card.locator(".tvg-today-races button").evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return { label: node.textContent, left: box.left, right: box.right };
          }),
        );
        expect(raceButtons.length).toBeGreaterThan(1);
        for (const button of raceButtons) {
          expect(button.left, `race ${button.label} starts on screen at 390`).toBeGreaterThanOrEqual(0);
          expect(button.right, `race ${button.label} stays fully visible at 390`).toBeLessThanOrEqual(390);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        if ((await page.locator(".tvg-live-list").count()) === 0) {
          const initial = (await card.locator(".tvg-today-runners li").first().boundingBox())!;
          const tabTop = (await page.locator(".gx-tabbar").boundingBox())!;
          expect(initial.y + initial.height, `first runner clears the bottom bar at the top of the page in ${theme}`).toBeLessThanOrEqual(tabTop.y + 0.5);
        }
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const bottomChip = await page.evaluate(() => {
        const header = document.querySelector(".gx-header")!.getBoundingClientRect();
        const chips = [...document.querySelectorAll(".tvg-seg button")].map((node) => node.getBoundingClientRect());
        const sliced = chips.filter((box) => box.top < header.bottom - 0.5 && box.bottom > header.bottom + 0.5);
        return { headerBottom: header.bottom, sliced: sliced.length };
      });
      expect(bottomChip.sliced, `filter chips are not sliced under the header at ${width}px ${theme}`).toBe(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      const firstRunner = card.locator(".tvg-today-runners li").first();
      await firstRunner.scrollIntoViewIfNeeded();
      const firstBox = (await firstRunner.boundingBox())!;
      const firstTab = (await page.locator(".gx-tabbar").boundingBox())!;
      const firstAsk = page.getByRole("button", { name: "Ask Stayblz AI" });
      expect(firstBox.y + firstBox.height, `first runner clears the bottom bar at ${width}px ${theme}`).toBeLessThanOrEqual(firstTab.y + 0.5);
      if (await firstAsk.count()) {
        const askBox = (await firstAsk.boundingBox())!;
        const askOverlap =
          askBox.x < firstBox.x + firstBox.width &&
          askBox.x + askBox.width > firstBox.x &&
          askBox.y < firstBox.y + firstBox.height &&
          askBox.y + askBox.height > firstBox.y;
        expect(askOverlap, `Ask Stayblz AI overlaps the first runner at ${width}px ${theme}`).toBeFalsy();
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      const raceName = card.locator(".tvg-today-race strong");
      await raceName.scrollIntoViewIfNeeded();
      const header = (await page.locator(".gx-header").boundingBox())!;
      const raceBox = (await raceName.boundingBox())!;
      expect(raceBox.y, `race heading stays below the sticky header at ${width}px ${theme}`).toBeGreaterThanOrEqual(header.y + header.height - 0.5);
      await card.locator(".tvg-today-actions").scrollIntoViewIfNeeded();
      const last = card.locator(".tvg-today-runners li").last();
      const lastBox = (await last.boundingBox())!;
      const actions = (await card.locator(".tvg-today-actions").boundingBox())!;
      const tabbar = (await page.locator(".gx-tabbar").boundingBox())!;
      const headerAfter = (await page.locator(".gx-header").boundingBox())!;
      expect(lastBox.y + lastBox.height, `last runner clears the bottom bar at ${width}px ${theme}`).toBeLessThanOrEqual(tabbar.y + 0.5);
      expect(actions.y + actions.height, `Race detail clears the bottom bar at ${width}px ${theme}`).toBeLessThanOrEqual(tabbar.y + 0.5);
      expect(lastBox.y, `last runner stays below the sticky header at ${width}px ${theme}`).toBeGreaterThanOrEqual(headerAfter.y + headerAfter.height - 0.5);
    }
  }
  await page.route("**/api/tv/status", (route) =>
    route.fulfill({ json: { ...LIVE, live: [LIVE.live[0]] } }),
  );
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/tv?track=Los%20Alamitos");
    const card = page.locator(".tvg-today");
    await expect(card.getByRole("button", { name: "First Runner" })).toBeVisible();
    await expect(page.locator(".tvg-live-list")).toHaveCount(0);
    const runner = (await card.locator(".tvg-today-runners li").first().boundingBox())!;
    const tabbar = (await page.locator(".gx-tabbar").boundingBox())!;
    const ask = (await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox())!;
    expect(runner.y + runner.height, `single-track first runner clears the bottom bar in ${theme}`).toBeLessThanOrEqual(tabbar.y + 0.5);
    expect(runner.x + runner.width, `single-track first runner ends before Ask in ${theme}`).toBeLessThanOrEqual(ask.x - 4);
  }
});
