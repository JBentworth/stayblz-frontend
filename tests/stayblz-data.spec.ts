import { test, expect, type Page } from "@playwright/test";

// Stayblz Data = FormFav (Meeting / Stats); the Equibase Races / Horses tabs are hidden.
// Every API is mocked: these tests prove the page flow, not the real backend or FormFav itself.
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const shift = (iso: string, days: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const meetingRace = (
  date: string,
  number: number,
  name: string,
  hour: string,
  runners: number,
  extra: Record<string, unknown> = {},
) => ({
  number,
  name,
  distance: "6f",
  raceClass: "MCL",
  abandoned: false,
  startTime: `${date}T${hour}:00:00Z`,
  timezone: "America/New_York",
  runners,
  ...extra,
});
// Plays the server: every day in from…to, chosen codes and countries (zones only change which day a meeting is on).
function meetings(url: URL, meetingDays?: number) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const codes = (url.searchParams.get("race_codes") ?? "gallops,harness,greyhounds").split(",");
  const countries = (url.searchParams.get("countries") ?? "us,ca").split(",");
  const out = [];
  let counted = 0;
  for (let date = from; date <= to; date = shift(date, 1)) {
    if (meetingDays !== undefined && counted >= meetingDays) break;
    counted += 1;
    out.push(
      { date, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [meetingRace(date, 1, "Woodbine Maiden", "18", 10, { raceClass: "MAIDEN SPECIAL WEIGHT", purse: 0, claimingPrice: 40000 })] },
      {
        date,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Del Mar",
        slug: "del-mar",
        country: "us",
        abandoned: false,
        races: [
          meetingRace(date, 1, "Del Mar Allowance", "20", 3),
          meetingRace(date, 2, "Del Mar Claiming", "21", 9, { raceClass: "CLAIMING", purse_usd: 36000, claiming_price_min: 20000, claiming_price_max: 25000 }),
        ],
      },
      { date, raceCode: "harness", timezone: "America/New_York", track: "Mohawk", slug: "mohawk", country: "ca", abandoned: false, races: [meetingRace(date, 1, "Mohawk Pace", "23", 8)] },
    );
  }
  return { from, to, partial: false, meetings: out.filter((m) => codes.includes(m.raceCode) && countries.includes(m.country)) };
}

const record = (starts: number, wins: number, winPercent: number, placePercent: number) => ({ starts, wins, places: wins + 1, winPercent, placePercent });
const claimingCard = (date: string, withResult: boolean) => ({
  form: {
    date,
    track: "Del Mar",
    raceNumber: 2,
    raceName: "Del Mar Claiming",
    distance: "1207m",
    condition: "Fast",
    weather: "Clear",
    raceClass: "CLAIMING",
    abandoned: false,
    startTime: `${date}T21:00:00Z`,
    timezone: "America/Los_Angeles",
    prizeMoney: "36000",
    purse_usd: 36000,
    claiming_price_min: 20000,
    claiming_price_max: 25000,
    numberOfRunners: 3,
    runners: [
      { number: 1, name: "Low Claim", jockey: "Paco Lopez", trainer: "Bob Baffert", weight: 122, claim: 7, claiming_price: 20000, barrier: 1, age: 4, sex: "Gelding", sire: null, dam: null, careerPrizeMoney: null, form: "321", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
      { number: 2, name: "High Claim", jockey: "Irad Ortiz", trainer: "Chad Brown", weight: 124, claim: null, claimingPrice: 25000, barrier: 2, age: 5, sex: "Horse", sire: null, dam: null, careerPrizeMoney: null, form: "112", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
      { number: 3, name: "No Tag", jockey: null, trainer: null, weight: 120, claim: 5, barrier: 3, age: 3, sex: "Filly", sire: null, dam: null, careerPrizeMoney: null, form: null, last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
    ],
  },
  predictions: null,
  results: withResult
    ? {
        status: "final",
        updatedAt: `${date}T23:00:00Z`,
        revised: false,
        placings: [
          { number: 2, name: "High Claim", jockey: "Irad Ortiz", trainer: null, barrier: 2, position: 1, margin: "0.0", scratched: false, startingPrice: 3.4 },
          { number: 1, name: "Low Claim", jockey: "Paco Lopez", trainer: null, barrier: 1, position: 2, margin: "1.5", scratched: false, startingPrice: 5 },
          { number: 3, name: "No Tag", jockey: null, trainer: null, barrier: 3, position: 3, margin: "3", scratched: false, startingPrice: 8 },
        ],
      }
    : null,
});

const race = (date: string, withResult: boolean, number = "1") =>
  number === "2"
    ? claimingCard(date, withResult)
    : ({
  form: {
    date,
    track: "Del Mar",
    raceNumber: 1,
    raceName: "Del Mar Allowance",
    distance: "1260m",
    condition: "Good 4",
    weather: "Fine",
    raceClass: "BM66",
    abandoned: false,
    startTime: `${date}T20:00:00Z`,
    timezone: "America/Los_Angeles",
    prizeMoney: "30000",
    claimingPrice: 16000,
    numberOfRunners: 3,
    runners: [
      { number: 1, name: "Jewels Statement", jockey: "Ben Looker", trainer: "Samantha McGuren", weight: 59, claim: 5, claimingPrice: 12500, barrier: 7, age: 6, sex: "Mare", sire: null, dam: null, careerPrizeMoney: null, form: "617X3", last20Starts: null, scratched: false, stats: { overall: record(26, 5, 0.19, 0.5) }, speedMap: null, classProfile: null, badges: [{ label: "First-Up Specialist", sentiment: "+", detail: "40% first-up win rate" }] },
      { number: 3, name: "Bellarata", jockey: "Jett Newman", trainer: "Matthew Dunn", weight: 56, claim: null, barrier: 1, age: 5, sex: "Mare", sire: null, dam: null, careerPrizeMoney: null, form: "2131", last20Starts: null, scratched: false, stats: { overall: record(10, 3, 0.3, 0.7) }, speedMap: null, classProfile: null, badges: [] },
      { number: 2, name: "Gone Missing", jockey: null, trainer: null, weight: null, claim: null, barrier: null, age: null, sex: null, sire: null, dam: null, careerPrizeMoney: null, form: null, last20Starts: null, scratched: true, stats: null, speedMap: null, classProfile: null, badges: [] },
    ],
  },
  predictions: {
    confidence: "medium",
    modelVersion: "2026-11-21",
    predictedAt: `${date}T00:00:00Z`,
    runners: [
      { number: 1, name: "Jewels Statement", winProb: 0.16, placeProb: 0.33, rank: 2 },
      { number: 3, name: "Bellarata", winProb: 0.34, placeProb: 0.61, rank: 1 },
    ],
  },
  results: withResult
    ? {
        status: "final",
        updatedAt: `${date}T04:09:00Z`,
        revised: false,
        placings: [
          { number: 2, name: "Gone Missing", jockey: null, trainer: null, barrier: null, position: null, margin: null, scratched: true, startingPrice: null },
          { number: 1, name: "Jewels Statement", jockey: "Ben Looker", trainer: null, barrier: 7, position: 2, margin: "1.7", scratched: false, startingPrice: 6.5 },
          { number: 3, name: "Bellarata", jockey: "Jett Newman", trainer: null, barrier: 1, position: 1, margin: "0.0", scratched: false, startingPrice: 2.6 },
        ],
      }
    : null,
});

const RACE_RUNNERS = ["Jewels Statement", "Bellarata", "Gone Missing"];
// A–Z lists (the server sorts; the fixtures are shuffled on purpose).
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const HORSES = [
  ...Array.from({ length: 42 }, (_, i) => `Runner ${String.fromCharCode(90 - (i % 26))}${i}`),
  "Zephyr",
  "apple Pie",
  "Bold Ruler",
].map((name, i) => ({
  name,
  code: i % 9 === 0 ? "harness" : "gallops",
  countries: [i % 4 === 0 ? "ca" : "us"],
  starts: 3,
  wins: name === "Zephyr" ? 2 : 0,
  places: 1,
  lastStart: { date: shift(today(), -2), track: "Del Mar", slug: "del-mar", position: 2 },
  nextEntry: name === "Zephyr" ? { date: today(), track: "Del Mar", slug: "del-mar", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 1, startTime: `${today()}T20:00:00Z` } : null,
  jockey: "Joel Rosario",
  trainer: "Bob Baffert",
}));
const SURNAMES = ["Velazquez", "Rosario", "Prat", "Ortiz", "Castellano", "Saez", "Gaffalione", "Geroux", "Hernandez", "Smith", "Alvarado", "Franco", "Lanerie", "Leparoux", "Lezcano", "Rispoli", "Rocco", "Santana", "Torres", "Zayas", "Baird", "Cohen", "Davis", "Elliott", "Fresu"];
const JOCKEY_ROWS = SURNAMES.map((s, i) => ({ kind: "jockey", name: `${String.fromCharCode(65 + (25 - i))}. ${s}`, rides: 10 + i, wins: i, places: i + 2, winRate: i / (10 + i), upcoming: i % 3, tracks: 2, lastRide: shift(today(), -1) }));
const bySurname = (a: { name: string }, b: { name: string }) => collator.compare(a.name.split(" ").at(-1)!, b.name.split(" ").at(-1)!);
const listMeta = { building: false, updatedAt: new Date().toISOString(), coverage: { from: shift(today(), -29), to: shift(today(), 2) } };

async function mockFormFav(page: Page, opts: { enabled?: boolean; meetingsStatus?: number; withResult?: boolean; partial?: boolean; meetingDays?: number; overview?: boolean } = {}) {
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (!path.startsWith("/api/stayblz-data/formfav")) {
      if (path.startsWith("/api/stayblz-data")) requests.push("EQUIBASE " + path);
      return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    }
    requests.push(path + url.search);
    const date = url.searchParams.get("date") ?? today();
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: opts.enabled ?? true } });
    if (path.endsWith("/meetings"))
      return opts.meetingsStatus
        ? route.fulfill({ status: opts.meetingsStatus, json: { error: "FormFav data isn't available right now." } })
        : route.fulfill({ json: { ...meetings(url, opts.meetingDays), partial: opts.partial ?? false } });
    if (path.endsWith("/race")) return route.fulfill({ json: race(date, opts.withResult ?? true, url.searchParams.get("race") ?? "1") });
    if (path.endsWith("/overview")) {
      const day = shift(today(), -1);
      const overviewResults = opts.overview
        ? [
            {
              date: day,
              code: "gallops",
              timezone: "America/New_York",
              track: "Del Mar",
              slug: "del-mar",
              country: "us",
              raceNumber: 1,
              raceName: "Del Mar Allowance",
              raceClass: "BM66",
              distance: "6f",
              startTime: `${day}T20:00:00Z`,
              runners: 3,
              stakes: false,
              placings: [{ position: 1, name: "Bellarata", jockey: "Jett Newman", trainer: "Matthew Dunn" }],
            },
            {
              date: day,
              code: "gallops",
              timezone: "America/New_York",
              track: "Woodbine",
              slug: "woodbine",
              // Overview can spell the country differently from the meeting list.
              country: "CAN",
              raceNumber: 1,
              raceName: "Woodbine Maiden",
              raceClass: "MAIDEN SPECIAL WEIGHT",
              distance: "6f",
              startTime: `${day}T18:00:00Z`,
              runners: 10,
              stakes: false,
              placings: [{ position: 1, name: "Northern Dancer", jockey: "Avelino Gomez", trainer: null }],
            },
          ]
        : [];
      return route.fulfill({
        json: {
          ...listMeta,
          today: today(),
          tracks: [],
          counts: { meetingsToday: 0, racesToday: 0, resultsToday: overviewResults.length, stakesAhead: 0 },
          upcoming: [],
          results: overviewResults,
          stakes: { upcoming: [], results: [] },
          leaders: { horses: [], jockeys: [], trainers: [] },
          inForm: [],
        },
      });
    }
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 20);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const codes = (url.searchParams.get("codes") ?? "gallops,harness").split(",");
    const countries = (url.searchParams.get("countries") ?? "us,ca").split(",");
    const pageOf = <T,>(rows: T[]) => ({ ...listMeta, records: rows.slice(offset, offset + limit), nextOffset: offset + limit < rows.length ? offset + limit : null, total: rows.length });
    if (path.endsWith("/horses"))
      return route.fulfill({
        json: pageOf(
          HORSES.filter((h) => codes.includes(h.code) && h.countries.some((c) => countries.includes(c)) && h.name.toLowerCase().includes(q)).sort((a, b) =>
            collator.compare(a.name, b.name),
          ),
        ),
      });
    if (path.endsWith("/horse")) {
      const name = url.searchParams.get("name");
      // Runners of the Del Mar race are horses too (not in the A–Z fixture, so its counts stay the same).
      const h =
        HORSES.find((x) => x.name === name) ??
        (name && RACE_RUNNERS.includes(name) ? { ...HORSES.find((x) => x.name === "Zephyr")!, name, wins: 1, nextEntry: null } : undefined);
      if (!h) return route.fulfill({ status: 404, json: { error: "Not found." } });
      const start = (date: string, status: string, position: number | null) => ({ date, code: "gallops", timezone: "America/New_York", track: "Del Mar", slug: "del-mar", country: "us", raceNumber: 1, raceName: "Del Mar Allowance", startTime: `${date}T20:00:00Z`, status, position, scratched: false, jockey: "Joel Rosario", trainer: "Bob Baffert" });
      return route.fulfill({ json: { ...h, history: [start(today(), "pending", null), start(shift(today(), -2), "final", 1), { ...start(shift(today(), -9), "final", null), scratched: true }] } });
    }
    if (path.endsWith("/people")) {
      const kind = url.searchParams.get("kind");
      const rows = kind === "trainer" ? [{ ...JOCKEY_ROWS[0], kind: "trainer", name: "Bob Baffert" }] : JOCKEY_ROWS.filter((p) => p.name.toLowerCase().includes(q)).sort(bySurname);
      return route.fulfill({ json: pageOf(rows) });
    }
    if (path.endsWith("/search")) {
      const sq = url.searchParams.get("q") ?? "";
      if (url.searchParams.get("kind") === "runner")
        return route.fulfill({ json: { query: sq, results: sq === "Zephyr" ? [{ id: 77, name: "Zephyr", country: "USA", totalStarts: 12, lastRaceDate: shift(today(), -2), sire: "Into Mischief", dam: "Breeze" }] : [] } });
      return route.fulfill({ json: { query: sq, results: [] } });
    }
    if (path.endsWith("/runner/77"))
      return route.fulfill({
        json: { runner: { name: "Zephyr", country: "USA", age: 4, sex: "gelding", sire: "Into Mischief", dam: "Breeze" }, career: { totalStarts: 12, wins: 4, seconds: 2, thirds: 1, winRate: 0.33, placeRate: 0.58 }, distances: [], conditions: [], venues: [], spells: [], jockeys: [], classProfile: null, runningStyle: null, formTrend: null, trialForm: null, sire: null },
      });
    if (path.endsWith("/jockey/James%20McDonald") || path.endsWith("/jockey/Ben%20Looker") || /\/jockey\/[A-Z]\.%20/.test(path))
      return route.fulfill({
        json: {
          kind: "jockey",
          name: decodeURIComponent(path.split("/").pop()!),
          raceCode: "R",
          totalStarts: 2645,
          totalWins: 645,
          winRate: 0.2439,
          placeRate: 0.52,
          ambiguous: false,
          bestCondition: "Heavy",
          worstCondition: "Good",
          tracks: [{ venue: "Randwick", totalStarts: 428, wins: 111, winRate: 0.259, placeRate: 0.544 }],
          conditions: [],
        },
      });
    if (path.endsWith("/track-bias/del-mar"))
      return route.fulfill({
        json: {
          venue: "Del Mar",
          raceCode: "R",
          totalRaces: 385,
          expectedWinRate: 0.1223,
          strongestBarrier: 6,
          weakestBarrier: 9,
          biasStrength: "none",
          barriers: [{ barrierNumber: 1, totalStarts: 341, wins: 52, winRate: 0.1525, placeRate: 0.4223, advantage: 0.0302 }],
          // FormFav's category labels can carry metres.
          distances: [
            { category: "1000-1200m", minDistance: 1000, maxDistance: 1200, totalRaces: 120, strongestBarrier: 2, weakestBarrier: 8, biasStrength: "mild" },
            { category: "Mile", minDistance: 1600, maxDistance: 1700, totalRaces: 80, strongestBarrier: 4, weakestBarrier: 10, biasStrength: "none" },
          ],
        },
      });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
  return requests;
}

const ALL = "race_codes=gallops%2Charness%2Cgreyhounds&timezones=America%2FNew_York%2CAmerica%2FLos_Angeles&countries=us%2Cca";
/** Furthest day the meetings search will ask for from today (MAX_DAYS and MAX_SPAN - 1). */
const horizon = () => [shift(today(), 7), shift(today(), 6)].sort()[0];

test("FormFav tab lists US and Canada meetings, filters them and opens a race with form, predictions and result", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Entries & Results" }).first().click();
  await expect(page).toHaveURL(/\/stayblz-data$/);
  await expect(page.getByText("Racing in the United States and Canada")).toBeVisible();
  // Meeting is the first tab; the Equibase Races / Horses tabs are gone and never asked for.
  const tabs = page.getByRole("navigation", { name: "Entries & Results sections" }).getByRole("button");
  await expect(tabs).toHaveText(["Meeting", "Horses", "Stats"]);
  await expect(page.getByRole("button", { name: "Meeting", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").filter({ hasText: "21 meetings" })).toBeVisible();
  // Default: today through the furthest upcoming day, every code, both zones, both countries.
  expect(requests).toContain(`/api/stayblz-data/formfav/meetings?from=${today()}&to=${horizon()}&${ALL}`);
  await expect(page.getByRole("button", { name: "All available" })).toHaveCount(0);
  for (const name of ["Thoroughbreds", "Harness", "Greyhounds", "New York", "Los Angeles", "United States", "Canada"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Country" }).getByRole("button")).toHaveCount(2);
  await expect(page.getByRole("group", { name: "Day by" }).getByRole("button")).toHaveCount(2);

  // The track filter works on the loaded list without asking again.
  await page.getByLabel("Filter tracks").fill("moh");
  await expect(page.getByText("Woodbine", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Mohawk", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Filter tracks").fill("");

  // Canada off → United States only; the last country can't be switched off.
  await page.getByRole("button", { name: "Canada", exact: true }).click();
  await expect(page).toHaveURL(/country=us(&|$)/);
  await expect(page.getByRole("status").filter({ hasText: "7 meetings" })).toBeVisible();
  await page.getByRole("button", { name: "United States", exact: true }).click();
  await expect(page.getByRole("button", { name: "United States", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Canada", exact: true }).click();
  await expect(page).not.toHaveURL(/country=/);

  // Del Mar race 1.
  await page.getByRole("button", { name: /Del Mar/ }).first().click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Del Mar Allowance" })).toBeVisible();
  expect(
    requests.some(
      (r) => r.startsWith("/api/stayblz-data/formfav/race?") && r.includes("track=del-mar") && r.includes("race=1") && r.includes("country=us") && r.includes("timezone=America%2FNew_York"),
    ),
  ).toBe(true);
  await expect(dialog.getByText("Jewels Statement")).toBeVisible();
  await expect(dialog.getByText("First-Up Specialist")).toBeVisible();
  await expect(dialog.getByRole("row", { name: /Gone Missing/ })).toHaveClass(/is-scratched/);

  await dialog.getByRole("button", { name: "Predictions" }).click();
  await expect(dialog.getByText("Medium confidence", { exact: false })).toBeVisible();
  await expect(dialog.getByRole("row").nth(1)).toContainText("Bellarata");
  await expect(dialog.getByRole("row").nth(1)).toContainText("34%");

  await dialog.getByRole("button", { name: "Result" }).click();
  await expect(dialog.getByText("Final result")).toBeVisible();
  await expect(dialog.getByRole("row").nth(1)).toContainText("Bellarata");
  await expect(dialog.getByRole("row").nth(1)).toContainText("$2.60");
  await expect(dialog.getByRole("row").last()).toContainText("SCR");

  expect(requests.filter((r) => r.startsWith("EQUIBASE"))).toEqual([]);

  // A jockey's name opens their stats.
  await dialog.getByRole("button", { name: "Ben Looker" }).click();
  await expect(page.getByRole("dialog").getByText("2,645 starts", { exact: false })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// User, 2026-12-01: a horse in a race's details opens that horse, like the Horses tab does.
test("a runner in a race's details opens the horse; the horse's race opens the race again", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).first().click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Del Mar Allowance" })).toBeVisible();

  // Form: the runner's name is a link to the horse.
  await dialog.getByRole("button", { name: "Bellarata", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Bellarata", level: 2 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1); // the race card closed
  expect(requests).toContain("/api/stayblz-data/formfav/horse?name=Bellarata&code=gallops");
  await expect(dialog.getByText("Last 30 days in the US & Canada", { exact: false })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Track in Virtual Stayblz" })).toBeVisible();

  // Its race opens the race card again; the Result view's runners open horses too (scratched ones included).
  await dialog.getByRole("row").nth(2).getByRole("button").click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Del Mar Allowance" })).toBeVisible();
  await dialog.getByRole("button", { name: "Result" }).click();
  await dialog.getByRole("row").last().getByRole("button", { name: "Gone Missing" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Gone Missing", level: 2 })).toBeVisible();

  // Predictions too.
  await page.getByRole("dialog").getByRole("row").nth(2).getByRole("button").click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Predictions" }).click();
  await dialog.getByRole("button", { name: "Jewels Statement" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Jewels Statement", level: 2 })).toBeVisible();
});

test("FormFav codes and time zones: one, two or all", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data");
  await expect(page.getByRole("status").filter({ hasText: "21 meetings" })).toBeVisible();
  await page.getByRole("button", { name: "Greyhounds", exact: true }).click();
  await expect(page).toHaveURL(/codes=gallops%2Charness|codes=gallops,harness/);
  await expect.poll(() => requests.at(-1)).toContain("race_codes=gallops%2Charness&");
  await page.getByRole("button", { name: "Thoroughbreds", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "7 meetings" })).toBeVisible();
  await expect(page.getByText("Mohawk", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("1 race · Harness").first()).toBeVisible();
  // Harness is the only one left: it stays on.
  await page.getByRole("button", { name: "Harness", exact: true }).click();
  await expect(page.getByRole("button", { name: "Harness", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Los Angeles", exact: true }).click();
  await expect(page).toHaveURL(/tz=ny/);
  await expect.poll(() => requests.at(-1)).toContain("timezones=America%2FNew_York&");
  await page.getByRole("button", { name: "New York", exact: true }).click();
  await expect(page.getByRole("button", { name: "New York", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Los Angeles", exact: true }).click();
  await expect(page).not.toHaveURL(/tz=/);
});

test("FormFav day range: several days or a single day", async ({ page }) => {
  const requests = await mockFormFav(page);
  const from = shift(today(), -2);
  await page.goto(`/stayblz-data?from=${from}&to=${today()}`);
  await expect(page.getByRole("status").filter({ hasText: "9 meetings" })).toBeVisible();
  expect(requests).toContain(`/api/stayblz-data/formfav/meetings?from=${from}&to=${today()}&${ALL}`);
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveAttribute("min", from);
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveAttribute("max", [shift(today(), 7), shift(from, 6)].sort()[0]);

  await page.getByRole("button", { name: "Single day" }).click();
  await expect.poll(() => requests.at(-1)).toBe(`/api/stayblz-data/formfav/meetings?from=${from}&to=${from}&${ALL}`);
  await expect(page.locator(".sd-ff-day")).toHaveCount(1);
  await expect(page.locator(".sd-ff-day-count")).toHaveText("3 meetings");
  await expect(page.locator(".sd-count")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Single day" })).toHaveCount(0);

  // A range longer than 7 days from the address falls back to a single day.
  await page.goto(`/stayblz-data?from=${shift(today(), -20)}&to=${today()}`);
  await expect.poll(() => requests.at(-1)).toBe(`/api/stayblz-data/formfav/meetings?from=${shift(today(), -20)}&to=${shift(today(), -20)}&${ALL}`);
});

test("FormFav race without a result yet says so; track bias opens", async ({ page }) => {
  await mockFormFav(page, { withResult: false });
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).first().click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Result" }).click();
  await expect(dialog.getByText("No result yet.")).toBeVisible();
  await dialog.getByRole("button", { name: "Track bias" }).click();
  await expect(page.getByRole("dialog").getByText("Strongest barrier 6", { exact: false })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("+3.0 pts")).toBeVisible();
  // Distances in yards and furlongs, never metres (user, 2026-12-01).
  await expect(page.getByRole("dialog").getByRole("cell", { name: "5f–6f", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("cell", { name: "Mile (1m–1 1/16m)", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText(/\d{3,}\s*m\b/);
});

test("Horses and Stats tabs, and older links", async ({ page }) => {
  await mockFormFav(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: "Horses", exact: true }).click();
  await expect(page).toHaveURL(/tab=horses/);
  await expect(page.getByRole("status").filter({ hasText: "Showing 20 of 45 horses" })).toBeVisible();
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(page).toHaveURL(/tab=stats/);
  await expect(page.getByRole("status").filter({ hasText: "Showing 20 of 25 jockeys" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Horses", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Links from before: the Equibase races tab and the old FormFav tab land on Meeting; ff=stats on Stats.
  for (const old of ["?tab=races", "?tab=formfav"]) {
    await page.goto("/stayblz-data" + old);
    await expect(page.getByRole("button", { name: "Meeting", exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  await page.goto("/stayblz-data?tab=formfav&ff=stats");
  await expect(page.getByRole("button", { name: "Stats", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("Horses: every horse A–Z, 20 per scroll, with search and filters", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data?tab=horses");
  await expect(page.getByRole("status").filter({ hasText: "Showing 20 of 45 horses" })).toBeVisible();
  expect(requests).toContain("/api/stayblz-data/formfav/horses?offset=0&limit=20&codes=gallops%2Charness&countries=us%2Cca");
  await expect(page.getByText(/Horses from US and Canada race cards/)).toBeVisible();
  const names = await page.locator(".sd-ff-row .sd-title").allTextContents();
  expect(names).toEqual([...HORSES.map((h) => h.name)].sort(collator.compare).slice(0, 20));
  expect(names[0]).toBe("apple Pie");
  // Only the first page until the end of the list comes near.
  expect(requests.some((r) => r.includes("/horses?offset=20"))).toBe(false);
  await page.getByRole("button", { name: "Load more horses" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("status").filter({ hasText: "Showing 40 of 45 horses" })).toBeVisible();
  await page.getByRole("button", { name: "Load more horses" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("status").filter({ hasText: "Showing 45 of 45 horses" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Load more/ })).toHaveCount(0);

  await page.getByLabel("Search horses").fill("zeph");
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 1 horses" })).toBeVisible();
  await expect(page.getByText("Entered: Del Mar R1", { exact: false })).toBeVisible();
  await page.getByLabel("Search horses").fill("");
  await page.getByRole("button", { name: "Harness", exact: true }).click();
  await expect(page).toHaveURL(/hcodes=gallops/);
  await expect.poll(() => requests.at(-1)).toContain("codes=gallops&countries=us%2Cca");
  await page.getByRole("button", { name: "United States", exact: true }).click();
  await expect.poll(() => requests.at(-1)).toContain("codes=gallops&countries=ca");
});

test("A horse: starts, entries and FormFav career; its race opens", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data?tab=horses");
  await page.getByLabel("Search horses").fill("zephyr");
  await page.getByRole("button", { name: /Zephyr/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Zephyr", level: 2 }).first()).toBeVisible();
  expect(requests).toContain("/api/stayblz-data/formfav/horse?name=Zephyr&code=gallops");
  await expect(dialog.getByRole("row").nth(1)).toContainText("Entered");
  await expect(dialog.getByRole("row").nth(2)).toContainText("1st");
  await expect(dialog.getByRole("row").nth(3)).toHaveClass(/is-scratched/);
  // Career from FormFav, found by name.
  await expect(dialog.getByText("12 starts", { exact: false })).toBeVisible();
  expect(requests.some((r) => r.startsWith("/api/stayblz-data/formfav/search?kind=runner&q=Zephyr"))).toBe(true);
  // A race from the list opens the race.
  await dialog.getByRole("row").nth(2).getByRole("button").click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Del Mar Allowance" })).toBeVisible();
});

test("Stats: jockeys A–Z by surname, 20 per scroll; trainers; a jockey opens", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data?tab=stats");
  await expect(page.getByRole("status").filter({ hasText: "Showing 20 of 25 jockeys" })).toBeVisible();
  const names = await page.locator(".sd-ff-row .sd-title").allTextContents();
  expect(names).toEqual([...JOCKEY_ROWS].sort(bySurname).slice(0, 20).map((p) => p.name));
  expect(names[0]).toMatch(/Alvarado$/);
  expect(requests).toContain("/api/stayblz-data/formfav/people?kind=jockey&offset=0&limit=20&codes=gallops%2Charness&countries=us%2Cca");
  await page.getByRole("button", { name: "Load more jockeys" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("status").filter({ hasText: "Showing 25 of 25 jockeys" })).toBeVisible();

  await page.getByLabel("Search jockeys").fill("rosario");
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 1 jockeys" })).toBeVisible();
  await page.getByRole("button", { name: /Rosario/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("US & Canada, last 30 days")).toBeVisible();
  await expect(dialog.getByText("2,645 starts", { exact: false })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Trainers", exact: true }).click();
  await expect(page).toHaveURL(/kind=trainer/);
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 1 trainers" })).toBeVisible();
  await expect(page.getByText("Bob Baffert")).toBeVisible();
});

test("FormFav errors and a missing key show friendly messages", async ({ page }) => {
  await mockFormFav(page, { meetingsStatus: 503 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("alert")).toContainText("Try again");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockFormFav(page, { partial: true });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("may be incomplete");
  await expect(page.getByRole("status").filter({ hasText: "21 meetings" })).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockFormFav(page, { enabled: false });
  await page.reload();
  await expect(page.getByText("Live Stayblz Racing Data isn't available")).toBeVisible();
});

test("FormFav tab fits a phone screen", async ({ page, browser, baseURL }) => {
  // From and To stack in one full-width column on phones up to 560px wide, so each date stays readable next to its
  // calendar button. A touch screen, as on a real phone (fields there use 16px text). The browser's own calendar
  // popup is drawn by the browser or phone and isn't checked here.
  for (const width of [320, 360, 390, 430, 560]) {
    const phone = await browser.newContext({ baseURL, viewport: { width, height: 760 }, isMobile: true, hasTouch: true, timezoneId: "America/Denver" });
    const tab = await phone.newPage();
    const requests = await mockFormFav(tab);
    await tab.goto("/stayblz-data");
    const from = tab.getByRole("textbox", { name: "From", exact: true });
    const to = tab.getByRole("textbox", { name: "To", exact: true });
    await expect(tab.getByRole("button", { name: /Del Mar/ }).first()).toBeVisible();
    const clientWidth = await tab.evaluate(() => document.documentElement.clientWidth);
    // The field boxes (label and date together), and the date inputs inside them.
    const a = (await tab.locator(".sd-ff-days .cm-select").filter({ has: from }).boundingBox())!;
    const b = (await tab.locator(".sd-ff-days .cm-select").filter({ has: to }).boundingBox())!;
    for (const box of [a, b, (await from.boundingBox())!, (await to.boundingBox())!]) {
      expect(box.x, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(clientWidth);
    }
    for (const input of [from, to]) expect((await input.boundingBox())!.width, `${width}px`).toBeGreaterThanOrEqual(180);
    expect(Math.abs(a.x - b.x), `${width}px: From and To line up`).toBeLessThanOrEqual(1);
    expect(b.y, `${width}px: To sits under From`).toBeGreaterThanOrEqual(a.y + a.height);
    expect(await tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}px`).toBeLessThanOrEqual(0);
    // The meetings still follow the toolbar.
    const toolbar = (await tab.locator(".sd-ff-toolbar").first().boundingBox())!;
    const meeting = tab.getByRole("button", { name: /Del Mar/ }).first();
    await meeting.scrollIntoViewIfNeeded();
    await expect(meeting).toBeInViewport();
    const scrolled = await tab.evaluate(() => window.scrollY);
    expect((await meeting.boundingBox())!.y + scrolled, `${width}px`).toBeGreaterThan(toolbar.y + toolbar.height);
    // Choosing a day and Single day still work.
    await tab.getByRole("button", { name: "Single day" }).click();
    await expect(tab.getByRole("button", { name: "Single day" })).toHaveCount(0);
    await expect(tab.locator(".sd-ff-day")).toHaveCount(1);
    await expect(tab.locator(".sd-ff-day-count")).toHaveText("3 meetings");
    const day = shift(today(), 1);
    await from.fill(day);
    await expect.poll(() => requests.at(-1), `${width}px`).toBe(`/api/stayblz-data/formfav/meetings?from=${day}&to=${day}&${ALL}`);
    await expect(to).toHaveValue(day);
    await phone.close();
  }

  await mockFormFav(page);
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).first().click();
  await expect(page.getByRole("button", { name: /R1 Del Mar Allowance/ })).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0)
    console.log(await page.evaluate(() => [...document.querySelectorAll(".sd *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 8).map((e) => e.className + " " + Math.round(e.getBoundingClientRect().right))));
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  await expect(page.getByRole("dialog").getByText("Jewels Statement")).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const tab of ["horses", "stats"]) {
    await page.goto("/stayblz-data?tab=" + tab);
    await expect(page.getByRole("status").filter({ hasText: "Showing 20" })).toBeVisible();
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, tab).toBeLessThanOrEqual(0);
  }
});

// Boss, 2026-11-29: "one search … it should pull up where the horse is in the data". The header search shows members'
// horses, your Virtual Stayblz list and US & Canada race horses, each labelled; a race horse opens in Entries & Results.
test("header search finds a horse wherever it is and opens a race horse in Entries & Results", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.route("**/api/community/search**", (route) =>
    route.fulfill({ json: { people: [], horses: [{ id: "c1", name: "Zephyr Dream", breed: "Thoroughbred", status: "racing", coverImageId: null, owner: { id: "o1", name: "Sam Seller" }, mine: false }] } }),
  );
  await page.route("**/api/my-racing/virtual", (route) =>
    route.fulfill({ json: { horses: [{ id: "v1", name: "Zephyr", breed: "Thoroughbred", formfav: { name: "Zephyr", code: "gallops" } }], limit: 100 } }),
  );
  await page.goto("/stayblz-data");
  const search = page.getByRole("combobox", { name: "Search members, horses and racing records" });

  // Two letters: members and your list only (race data waits for 3, to spare its lookup allowance).
  await search.fill("Ze");
  await expect(page.getByRole("group", { name: "Your Virtual Stayblz" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Race horses, US and Canada" })).toHaveCount(0);
  expect(requests.some((r) => r.includes("/horses?offset=0&limit=4"))).toBe(false);

  await search.fill("Zeph");
  const race = page.getByRole("group", { name: "Race horses, US and Canada" });
  await expect(race.getByRole("option", { name: /Zephyr/ })).toContainText("In Entries & Results");
  await expect(page.getByRole("group", { name: "Horses on Stayblz" }).getByRole("option")).toContainText("Owned by Sam Seller");
  await expect(page.getByRole("group", { name: "Your Virtual Stayblz" }).getByRole("option")).toContainText("In your Virtual Stayblz list");
  expect(requests).toContain("/api/stayblz-data/formfav/horses?offset=0&limit=4&q=Zeph&codes=gallops%2Charness&countries=us%2Cca");

  await race.getByRole("option", { name: /Zephyr/ }).click();
  await expect(page).toHaveURL(/tab=horses&q=Zephyr&horse=Zephyr&hcode=gallops/);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Zephyr", level: 2 }).first()).toBeVisible();
  await expect(page.getByLabel("Search horses")).toHaveValue("Zephyr");
  // Closing the horse takes it out of the address (Back or a reload won't reopen it).
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).not.toHaveURL(/horse=/);
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 1 horses" })).toBeVisible();
});

test("purse and claiming price show on race rows and the race card", async ({ page }) => {
  await mockFormFav(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/stayblz-data");
    await page.getByRole("button", { name: /Del Mar/ }).first().click();
    const claiming = page.getByRole("button", { name: /R2 Del Mar Claiming/ });
    await expect(claiming).toContainText("Purse");
    await expect(claiming).toContainText("$36,000");
    await expect(claiming).toContainText("$20,000–$25,000");
    const allowance = page.getByRole("button", { name: /R1 Del Mar Allowance/ });
    await expect(allowance).not.toContainText("Purse");
    await expect(allowance).not.toContainText("Claim");
    await page.getByRole("button", { name: /Woodbine/ }).first().click();
    const special = page.getByRole("button", { name: /Woodbine Maiden/ });
    await expect(special).toContainText("MAIDEN SPECIAL WEIGHT");
    await expect(special).not.toContainText("Purse");
    await expect(special).not.toContainText("Claim");
    await expect(special).not.toContainText("$0");
    expect(await overflow(), `list ${width}`).toBeLessThanOrEqual(0);

    await claiming.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Del Mar Claiming" })).toBeVisible();
    await expect(dialog.locator(".sd-facts")).toContainText("6f");
    await expect(dialog.locator(".sd-facts")).toContainText("CLAIMING");
    await expect(dialog.locator(".sd-detail-head")).toContainText("Purse");
    await expect(dialog.locator(".sd-detail-head")).toContainText("$36,000");
    await expect(dialog.locator(".sd-detail-head")).toContainText("$20,000–$25,000");
    await expect(dialog.locator(".sd-facts")).not.toContainText("prize money");
    const low = dialog.getByRole("row", { name: /Low Claim/ });
    await expect(low).toContainText("$20,000");
    await expect(low).not.toContainText("$7");
    await expect(dialog.getByRole("row", { name: /No Tag/ })).not.toContainText("Claim");
    await dialog.getByRole("button", { name: "Result" }).click();
    await expect(dialog.getByRole("row", { name: /High Claim/ })).toContainText("$25,000");
    await expect(dialog.getByRole("row", { name: /No Tag/ })).not.toContainText("Claim");
    expect(await overflow(), `dialog ${width}`).toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
  }
});

test("Entries & Results opens on every upcoming day and groups them by date", async ({ page }) => {
  const requests = await mockFormFav(page, { meetingDays: 4 });
  const end = horizon();
  const shownEnd = shift(today(), 3);
  await page.goto("/stayblz-data");
  await expect(page.getByRole("status").filter({ hasText: "12 meetings" })).toBeVisible();
  expect(requests).toContain(`/api/stayblz-data/formfav/meetings?from=${today()}&to=${end}&${ALL}`);
  await expect(page).not.toHaveURL(/[?&]from=/);
  await expect(page.getByRole("button", { name: "All available" })).toHaveCount(0);
  await expect(page.locator(".sd-ff-day")).toHaveCount(4);
  await expect(page.locator(".sd-ff-day-head").first()).toContainText("3 meetings");
  await expect(page.getByRole("textbox", { name: "From", exact: true })).toHaveValue(today());
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toHaveValue(shownEnd);

  await page.getByRole("button", { name: "Single day" }).click();
  await expect(page.getByRole("button", { name: "All available" })).toBeVisible();
  await expect.poll(() => requests.at(-1)).toBe(`/api/stayblz-data/formfav/meetings?from=${today()}&to=${today()}&${ALL}`);
  await page.getByRole("button", { name: "All available" }).click();
  await expect(page).not.toHaveURL(/[?&]from=/);
  await expect(page.locator(".sd-ff-day")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "All available" })).toHaveCount(0);

  await page.getByLabel("Filter tracks").fill("zzzz");
  await expect(page.getByRole("heading", { name: "No tracks match" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.getByLabel("Filter tracks").fill("");

  const green = /rgb\(13,\s*159,\s*116\)|rgb\(95,\s*227,\s*169\)/;
  const paint = () =>
    page.evaluate(() => {
      const style = (sel: string) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const s = getComputedStyle(el);
        return { color: s.color, backgroundColor: s.backgroundColor, backgroundImage: s.backgroundImage };
      };
      return {
        kicker: style(".sd .cm-kicker"),
        dot: style(".sd .cm-pulse"),
        period: style(".sd .cm-hero h1 span"),
        track: style(".sd .sd-ff-meeting .sd-ff-kicker"),
      };
    });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"] as const) {
      if (theme === "dark") await page.getByRole("switch", { name: "Dark mode" }).click();
      await expect(page.locator(".gx-shell")).toHaveAttribute("data-theme", theme);
      const colors = await paint();
      expect(colors.kicker?.color, `${width} ${theme} explore`).not.toMatch(green);
      expect(colors.track?.color, `${width} ${theme} track`).not.toMatch(green);
      expect(colors.period?.backgroundImage, `${width} ${theme} period`).toContain("linear-gradient");
      expect(colors.period?.color, `${width} ${theme} period`).toMatch(/rgba?\(0,\s*0,\s*0,\s*0\)|transparent/);
      expect(colors.dot?.backgroundImage, `${width} ${theme} dot`).toContain("linear-gradient");
      expect(colors.dot?.backgroundColor ?? "", `${width} ${theme} dot`).not.toMatch(green);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${width} ${theme}`).toBeLessThanOrEqual(0);
      if (theme === "dark") await page.getByRole("switch", { name: "Dark mode" }).click();
    }
  }
});

test("a custom range with no meetings names the days", async ({ page }) => {
  await mockFormFav(page, { meetingDays: 0 });
  const from = shift(today(), -4);
  const to = shift(today(), -2);
  await page.goto(`/stayblz-data?from=${from}&to=${to}`);
  await expect(page.getByRole("heading", { name: "No meetings on these days" })).toBeVisible();
  await expect(page.getByText(/Nothing is listed from/)).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "All available" }).first()).toBeVisible();
  await page.getByRole("button", { name: "All available" }).first().click();
  await expect(page).not.toHaveURL(/[?&]from=/);
  await expect(page.getByRole("heading", { name: "No meetings listed yet" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
});

const longDay = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

test("Ask Stayblz AI stays clear of Entries and Results cards at tablet widths", async ({ page }) => {
  await mockFormFav(page, { overview: true });
  await page.route("**/api/ai/status", (route) => route.fulfill({ json: { available: true, complimentary: true } }));
  const hits = async () =>
    page.evaluate(() => {
      const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
      const clip = document.querySelector(".gx-main")?.getBoundingClientRect();
      if (!ask || !clip) return ["missing Ask Stayblz AI"];
      return [...document.querySelectorAll(".sd-card, .cm.sd button, .cm.sd a, .cm.sd input, .sd-ff-day-head, .gx-footer a")].flatMap((node) => {
        const rect = node.getBoundingClientRect();
        const vis = {
          left: Math.max(rect.left, clip.left),
          right: Math.min(rect.right, clip.right),
          top: Math.max(rect.top, clip.top),
          bottom: Math.min(rect.bottom, clip.bottom),
        };
        if (vis.right - vis.left < 1 || vis.bottom - vis.top < 1) return [];
        const overlap = ask.left < vis.right - 0.5 && ask.right > vis.left + 0.5 && ask.top < vis.bottom - 0.5 && ask.bottom > vis.top + 0.5;
        return overlap ? [node.className || node.textContent?.trim().slice(0, 40) || node.tagName] : [];
      });
    });
  for (const width of [768, 820]) {
    await page.setViewportSize({ width, height: 900 });
    for (const mode of ["Entries", "Results"] as const) {
      await page.goto("/stayblz-data");
      await page.getByRole("button", { name: mode, exact: true }).click();
      await expect(page.locator(".sd-ff-meeting").first()).toBeVisible();
      await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).toBeVisible();
      const main = page.locator(".gx-main");
      const scrollHeight = await main.evaluate((el) => el.scrollHeight);
      for (let y = 0; y <= scrollHeight; y += 120) {
        await main.evaluate((el, top) => {
          el.scrollTop = top;
        }, y);
        expect(await hits(), `${mode} ${width} at ${y}`).toEqual([]);
      }
      const cardRight = await page.locator(".sd-ff-meeting").evaluateAll((cards) => Math.max(0, ...cards.map((card) => card.getBoundingClientRect().right)));
      expect(cardRight, `${mode} cards stay full width at ${width}`).toBeGreaterThan(width - 28);
    }
  }
});

test("Results lists the recent week, shows the winner, and opens that race on its result", async ({ page }) => {
  const requests = await mockFormFav(page, { overview: true });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: "Entries", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Results", exact: true })).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(page).toHaveURL(/mode=results/);
  await expect(page.locator(".sd-ff-day-head").last()).toContainText(longDay(shift(today(), -6)));
  // Today has meetings in the mock, but no official result, so it is not offered as a results day.
  await expect(page.locator(".sd-ff-day-head").first()).toContainText(longDay(shift(today(), -1)));
  await expect(page.getByRole("button", { name: longDay(today()), exact: true })).toHaveCount(0);
  expect(requests.some((r) => r.includes("/meetings?") && r.includes(`from=${shift(today(), -6)}`) && r.includes(`to=${today()}`))).toBe(true);
  await expect(page.getByText("No results")).toHaveCount(0);

  for (const width of [390, 440, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await overflow(), `results ${width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 768, height: 900 });
  const cardRight = () =>
    page.locator(".sd-ff-meeting").evaluateAll((cards) => Math.max(0, ...cards.map((card) => card.getBoundingClientRect().right)));
  expect(await cardRight(), "results cards stay full width at 768").toBeGreaterThan(740);
  await page.getByRole("button", { name: "Entries", exact: true }).click();
  await expect(page.locator(".sd-ff-meeting").first()).toBeVisible();
  expect(await cardRight(), "entries cards stay full width at 768").toBeGreaterThan(740);
  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(page.locator(".sd-ff-meeting").first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(page.locator(".gx-shell")).toHaveAttribute("data-theme", "dark");
  expect(await overflow(), "results 390 dark").toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await overflow(), "results 1440 dark").toBeLessThanOrEqual(0);
  await page.getByRole("switch", { name: "Dark mode" }).click();

  const yesterday = shift(today(), -1);
  await page.getByRole("button", { name: longDay(yesterday), exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`day=${yesterday}`));
  await expect(page.locator(".sd-ff-day")).toHaveCount(1);
  await expect(page.locator(".sd-ff-day-head")).toContainText(longDay(yesterday));
  await expect(page.locator(".sd-count")).toHaveCount(0);
  const delMar = page.locator(".sd-ff-meeting").filter({ hasText: "Del Mar" });
  await expect(delMar).toContainText("Won by Bellarata");
  await expect(page.locator(".sd-ff-meeting").filter({ hasText: "Woodbine" })).toContainText("Won by Northern Dancer");
  await delMar.locator(".sd-ff-meeting-toggle").click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Result", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText("Final result")).toBeVisible();
  await expect(dialog.getByRole("row").nth(1)).toContainText("Bellarata");
  await expect(dialog.getByText("First-Up Specialist")).toHaveCount(0);
  for (const width of [390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const card = dialog.locator(".sd-result-cards li").filter({ hasText: "Bellarata" });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Jockey");
    await expect(card).toContainText("Jett Newman");
    await expect(card).toContainText("Margin");
    await expect(card).toContainText("0.0");
    await expect(card).toContainText("SP");
    await expect(card).toContainText("$2.60");
    const box = await card.boundingBox();
    const sheet = await dialog.boundingBox();
    expect(box && sheet && box.x >= sheet.x - 1 && box.x + box.width <= sheet.x + sheet.width + 1, `result fits ${width}`).toBe(true);
    const lines = (await card.locator(".sd-result-detail").innerText()).split("\n").map((line) => line.trim());
    expect(lines.every((line) => !line.endsWith("·")), `result line ends cleanly at ${width}`).toBe(true);
    expect(lines.some((line) => line.includes("SP $2.60")), `SP stays with the price at ${width}`).toBe(true);
    if (width === 430) expect(lines, "result stays on one line at 430").toHaveLength(1);
  }
  await page.keyboard.press("Escape");

  await page.locator(".sd-ff-meeting").filter({ hasText: "Mohawk" }).locator(".sd-ff-meeting-toggle").click();
  const mohawk = page.getByRole("button", { name: /Mohawk Pace/ });
  await expect(mohawk).toContainText("Won by Bellarata");
  await mohawk.click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Result", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Entries", exact: true }).click();
  await expect(page).not.toHaveURL(/mode=results/);
  await expect(page.locator(".sd-ff-day-head").first()).toContainText(longDay(today()));
  await page.getByRole("button", { name: /Del Mar/ }).first().click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  await expect(page.getByRole("dialog").getByText("First-Up Specialist")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Form", exact: true })).toHaveAttribute("aria-pressed", "true");
});
