import { expect, test, type Page } from "@playwright/test";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const aheadRace = {
  number: 1,
  name: "Santa Anita Allowance",
  distance: "6f",
  raceClass: "Allowance",
  conditions: "Open | 3 Year Olds And Up",
  wagers: "Daily Double / Pick 3 / Exacta / 50 cent Trifecta / Pick 4 / 10 cent Superfecta",
  abandoned: false,
  startTime: "2026-12-26T20:00:00Z",
  timezone: "America/Los_Angeles",
  runners: 3,
  surface: "Dirt",
  purse: 18000,
};

function meetings(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const out = [];
  for (let date = from; date <= to; date = shift(date, 1)) {
    const far = date === shift(today(), 20);
    out.push({
      date,
      raceCode: "gallops",
      timezone: "America/Los_Angeles",
      track: far ? "Santa Anita" : "Del Mar",
      slug: far ? "santa-anita" : "del-mar",
      country: "us",
      abandoned: false,
      races: [{ ...aheadRace, startTime: `${date}T20:00:00Z`, name: far ? "Santa Anita Allowance" : "Del Mar Allowance" }],
    });
    if (!far) {
      out.push({
        date,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Parx Racing",
        slug: "parx-racing",
        country: "us",
        abandoned: false,
        races: [{ ...aheadRace, startTime: `${date}T18:00:00Z`, name: "Parx Claiming", timezone: "America/New_York" }],
      });
    }
  }
  return { from, to, partial: false, meetings: out };
}

const hrnCard = {
  form: {
    date: shift(today(), 20),
    track: "Santa Anita",
    raceNumber: 1,
    raceName: "Santa Anita Allowance",
    distance: "6f",
    surface: "Dirt",
    condition: null,
    weather: null,
    raceClass: "Allowance",
    conditions: "Open | 3 Year Olds And Up",
    wagers: "Daily Double / Pick 3 / Exacta / 50 cent Trifecta / Pick 4 / 10 cent Superfecta",
    abandoned: false,
    startTime: `${shift(today(), 20)}T20:00:00Z`,
    timezone: "America/Los_Angeles",
    prizeMoney: "18000",
    purse: 18000,
    numberOfRunners: 3,
    runners: [
      {
        number: 1,
        name: "Jackson Road",
        jockey: "Sebastian Orellana",
        trainer: "Miguel Penaloza",
        weight: "115 lb",
        claimingPrice: 5000,
        barrier: 1,
        age: 4,
        sex: "Gelding",
        sire: "Good Magic",
        dam: "Dark Before Dawn",
        damSire: "Ghostzapper",
        medication: "L",
        equipment: "Blk-O",
        jockeyStats: { starts: 229, winPct: 9, itmPct: 27 },
        trainerStats: { starts: 208, winPct: 19, itmPct: 53 },
        morningLine: "4/1",
        scratched: false,
        badges: [],
      },
      {
        number: 2,
        name: "Also Ready",
        jockey: "Flavien Prat",
        trainer: "Bob Baffert",
        weight: "118",
        barrier: 2,
        age: 5,
        sex: "Horse",
        sire: "Into Mischief",
        dam: "Quiet Night",
        medication: "L1",
        morningLine: "5-2",
        scratched: false,
        badges: [{ label: "Also eligible", sentiment: null, detail: null }],
      },
      {
        number: 3,
        name: "Turf Only",
        jockey: "Juan Hernandez",
        trainer: "Phil D'Amato",
        barrier: 3,
        scratched: true,
        badges: [{ label: "Main track only", sentiment: null, detail: null }],
      },
    ],
  },
  predictions: null,
  results: null,
};

async function mock(page: Page, entriesAhead: boolean) {
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { entriesAhead } });
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          subscribed: true,
          complimentary: true,
          hasConsent: true,
          hasPaymentMethod: true,
          consentVersion: "2026-12-18",
          usage: { used: 1, included: 100, remaining: 99, overage: 0, cycle: "Dec 2026", byFeature: [] },
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      requests.push(path + url.search);
      return route.fulfill({ json: meetings(url) });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      requests.push(path + url.search);
      const track = url.searchParams.get("track");
      if (track === "santa-anita") return route.fulfill({ json: hrnCard });
      return route.fulfill({
        json: {
          form: {
            ...hrnCard.form,
            track: track === "parx-racing" ? "Parx Racing" : "Del Mar",
            raceName: track === "parx-racing" ? "Parx Claiming" : "Del Mar Allowance",
            runners: [{ number: 1, name: "Jewels Statement", jockey: "Ben Looker", trainer: "Samantha McGuren", scratched: false, badges: [] }],
          },
          predictions: null,
          results: null,
        },
      });
    }
    if (path.startsWith("/api/stayblz-data/formfav/horse")) {
      return route.fulfill({ json: { name: url.searchParams.get("name"), code: "gallops", countries: ["us"], starts: 1, wins: 0, places: 0, lastStart: null, nextEntry: null, jockey: null, trainer: null, history: [] } });
    }
    return route.fulfill({ json: {} });
  });
  return requests;
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("entriesAhead opens a 28-day meetings window and day pills", async ({ page }) => {
  const requests = await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  const end = shift(today(), 28);
  await expect.poll(() => requests.some((row) => row.includes(`from=${today()}`) && row.includes(`to=${end}`))).toBe(true);
  const pills = page.getByRole("list", { name: "Upcoming race days" });
  await expect(pills.getByRole("button", { name: "Today · 2" })).toBeVisible();
  await expect(pills.getByRole("button", { name: /· 1$/ })).toBeVisible();
  await pills.getByRole("button", { name: /· 1$/ }).click();
  await expect(page.getByText("Santa Anita", { exact: true })).toBeVisible();
  await expect(page.getByText("Del Mar", { exact: true })).toHaveCount(0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  const askClear = await page.evaluate(() => {
    const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
    const card = document.querySelector(".sd-ff-meeting")?.getBoundingClientRect();
    if (!ask || ask.width < 2) return true;
    if (!card) return false;
    return ask.left >= card.right - 1 || ask.right <= card.left + 1 || ask.top >= card.bottom - 1 || ask.bottom <= card.top + 1;
  });
  expect(askClear).toBe(true);
  await page.setViewportSize({ width: 768, height: 900 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("cold Entries waits for features before the first meetings request", async ({ page }) => {
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return route.fulfill({ json: { entriesAhead: true } });
    }
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      requests.push(path + url.search);
      return route.fulfill({ json: meetings(url) });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/stayblz-data");
  const end = shift(today(), 28);
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
  assertMeetingsWindow(requests, end);
});

function assertMeetingsWindow(requests: string[], end: string) {
  expect(requests.length).toBe(1);
  expect(requests[0]).toContain(`from=${today()}`);
  expect(requests[0]).toContain(`to=${end}`);
}

test("without entriesAhead the meetings window stays at the current week", async ({ page }) => {
  const requests = await mock(page, false);
  await page.goto("/stayblz-data");
  const end = [shift(today(), 7), shift(today(), 6)].sort()[0];
  await expect.poll(() => requests.some((row) => row.includes(`from=${today()}`) && row.includes(`to=${end}`))).toBe(true);
  expect(requests.some((row) => row.includes(`to=${shift(today(), 28)}`))).toBe(false);
});

test("search finds a horse, jockey, or trainer and an HRN card shows the full runner line", async ({ page }) => {
  const requests = await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await expect(page.getByPlaceholder("Search tracks, horses, jockeys, trainers...")).toBeVisible();
  const raceRequests = () => requests.filter((row) => row.includes("/formfav/race"));
  await page.getByLabel("Search tracks, horses, jockeys, trainers...").fill("Santa");
  await expect(page.getByText("Santa Anita", { exact: true })).toBeVisible();
  await expect(page.getByText("Del Mar", { exact: true })).toHaveCount(0);
  expect(raceRequests()).toEqual([]);
  await expect(page.getByText("Searching race cards…")).toHaveCount(0);
  await page.getByRole("button", { name: /R1 Santa Anita Allowance/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Open | 3 Year Olds And Up")).toBeVisible();
  // SB-115: wager-pool pills are no longer shown in the Race Detail modal header.
  await expect(dialog.getByLabel("Wager menu")).toHaveCount(0);
  await expect(dialog.locator(".sd-detail-head .sd-ff-wager")).toHaveCount(0);
  const runner = dialog.getByRole("row", { name: /Jackson Road/ });
  await expect(runner).toContainText("Good Magic — Dark Before Dawn (Ghostzapper)");
  await expect(runner).toContainText("115 lb");
  await expect(runner).toContainText("L Lasix");
  await expect(runner).toContainText("Blk-O");
  await expect(runner).toContainText("229 starts / 9% win / 27% ITM");
  await expect(runner).toContainText("208 starts / 19% win / 53% ITM");
  await expect(runner).toContainText("4/1");
  const opened = raceRequests().length;
  expect(opened).toBeGreaterThan(0);
  expect(raceRequests().every((row) => row.includes("track=santa-anita") && row.includes("race=1"))).toBe(true);
  await expect(dialog.getByRole("row", { name: /Also Ready/ })).toContainText("AE");
  await expect(dialog.getByRole("row", { name: /Also Ready/ })).toContainText("L1 Lasix");
  await expect(dialog.getByRole("row", { name: /Turf Only/ })).toContainText("Scratched");
  await expect(dialog.getByRole("row", { name: /Turf Only/ })).toContainText("MTO");
  await dialog.getByRole("button", { name: "Jackson Road" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /R1 Santa Anita Allowance/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sebastian Orellana" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /R1 Santa Anita Allowance/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "AI Race Briefing" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Predictions" }).click();
  await expect(page.getByRole("dialog").getByText("No model predictions for this race")).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await page.keyboard.press("Escape");
  await page.getByLabel("Search tracks, horses, jockeys, trainers...").fill("Jackson Road");
  await expect(page.getByText("Santa Anita", { exact: true })).toBeVisible();
  await expect(page.getByText("Del Mar", { exact: true })).toHaveCount(0);
  await page.getByLabel("Search tracks, horses, jockeys, trainers...").fill("Orellana");
  await expect(page.getByText("Santa Anita", { exact: true })).toBeVisible();
  await page.getByLabel("Search tracks, horses, jockeys, trainers...").fill("Penaloza");
  await expect(page.getByText("Santa Anita", { exact: true })).toBeVisible();
  expect(raceRequests()).toHaveLength(opened);
  await expect(page.getByText("Searching race cards…")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});
