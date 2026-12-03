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
const meetingRace = (date: string, number: number, name: string, hour: string, runners: number) => ({
  number,
  name,
  distance: "6f",
  raceClass: "MCL",
  abandoned: false,
  startTime: `${date}T${hour}:00:00Z`,
  timezone: "America/New_York",
  runners,
});
// Plays the server: every day in from…to, chosen codes and countries (zones only change which day a meeting is on).
function meetings(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const codes = (url.searchParams.get("race_codes") ?? "gallops,harness,greyhounds").split(",");
  const countries = (url.searchParams.get("countries") ?? "us,ca").split(",");
  const out = [];
  for (let date = from; date <= to; date = shift(date, 1)) {
    out.push(
      { date, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [meetingRace(date, 1, "Woodbine Maiden", "18", 10)] },
      {
        date,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Del Mar",
        slug: "del-mar",
        country: "us",
        abandoned: false,
        races: [meetingRace(date, 1, "Del Mar Allowance", "20", 3), meetingRace(date, 2, "Del Mar Claiming", "21", 9)],
      },
      { date, raceCode: "harness", timezone: "America/New_York", track: "Mohawk", slug: "mohawk", country: "ca", abandoned: false, races: [meetingRace(date, 1, "Mohawk Pace", "23", 8)] },
    );
  }
  return { from, to, partial: false, meetings: out.filter((m) => codes.includes(m.raceCode) && countries.includes(m.country)) };
}

const record = (starts: number, wins: number, winPercent: number, placePercent: number) => ({ starts, wins, places: wins + 1, winPercent, placePercent });
const race = (date: string, withResult: boolean) => ({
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
    numberOfRunners: 3,
    runners: [
      { number: 1, name: "Jewels Statement", jockey: "Ben Looker", trainer: "Samantha McGuren", weight: 59, claim: null, barrier: 7, age: 6, sex: "Mare", sire: null, dam: null, careerPrizeMoney: null, form: "617X3", last20Starts: null, scratched: false, stats: { overall: record(26, 5, 0.19, 0.5) }, speedMap: null, classProfile: null, badges: [{ label: "First-Up Specialist", sentiment: "+", detail: "40% first-up win rate" }] },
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

// A claiming race on a newer server (boss, 2026-12-03): price, who it's for, what runners last ran for, incomplete records.
const claimingRace = (date: string, priced: boolean) => {
  const base = race(date, false);
  const runner = (number: number, name: string, more: object) => ({ ...base.form.runners[1], number, name, age: 3, sex: "Filly", stats: null, badges: [], earnings: null, missingStarts: false, lastClaim: null, drop: { price: false, class: null }, ...more });
  const last = { min: 8000, max: 10000, kind: "claiming", date: "2026-11-18", track: "Del Mar" };
  return {
    ...base,
    breed: "quarter_horse",
    conditions: {
      type: "Maiden claiming",
      claiming: "all",
      claim: priced ? { min: 5000, max: 5000, kind: "claiming" } : null,
      priceFrom: priced ? "formfav" : null,
      purse: null,
      starterLimit: null,
      ages: { label: "3-year-olds entered", from: "entries" },
      sex: { label: "Fillies & mares", from: "entries" },
    },
    form: {
      ...base.form,
      raceName: "Maiden Claiming",
      raceClass: priced ? "MAIDEN CLAIMING $5,000" : "MAIDEN CLAIMING",
      distance: "274m",
      runners: [
        runner(1, "Xs Nme", { earnings: 709, missingStarts: true }),
        runner(2, "Dropper", { earnings: 24500, stats: { overall: { starts: 12, wins: 2, places: 6, seconds: 1, thirds: 3 } }, lastClaim: last, drop: { price: priced, class: null } }),
        runner(3, "Rated Higher", { stats: { overall: { starts: 4, wins: 1, places: 1, seconds: 0, thirds: 0 } }, drop: { price: false, class: { big: true, from: 55, to: 42 } } }),
        runner(4, "Scratched Drop", { scratched: true, drop: { price: false, class: { big: false, from: 50, to: 42 } } }),
      ],
    },
  };
};
// From a Canadian track's entry sheet: each horse's own price and the purse, in US dollars with the Canadian amount kept.
const cad = (usd: number, original: number) => ({ min: usd, max: usd, kind: "claiming", original: { min: original, max: original } });
const sheetRace = (date: string) => {
  const base = claimingRace(date, true);
  const [xs, dropper, rated] = base.form.runners;
  return {
    ...base,
    conditions: { ...base.conditions, type: "Claiming", claim: { min: 3161, max: 3513, kind: "claiming", original: { min: 4500, max: 5000 } }, priceFrom: "track", purse: { min: 14050, max: 14050, original: { min: 20000, max: 20000 } } },
    form: {
      ...base.form,
      runners: [
        { ...xs, claimPrice: cad(3513, 5000), claimWaived: false },
        { ...dropper, claimPrice: cad(3161, 4500), claimWaived: false, lastClaim: { ...cad(7025, 10000), date: "2026-11-18", track: "Woodbine" } },
        // No exchange rate that day: still Canadian dollars, and it says so.
        { ...rated, claimPrice: null, claimWaived: true, lastClaim: { min: 8000, max: 10000, kind: "optional", currency: "CAD", date: "2026-11-10", track: "Woodbine" } },
      ],
    },
  };
};
const XS_NME = {
  name: "Xs Nme", code: "gallops", breed: "quarter_horse", breedSure: true, countries: ["us"], starts: 1, wins: 1, places: 1,
  lastStart: { date: "2026-12-02", track: "Turf Paradise", slug: "turf-paradise", position: 1 }, nextEntry: null, jockey: "J. Rider", trainer: "T. Trainer", inWindow: true, archive: null,
  profile: { date: "2026-12-02", track: "Turf Paradise", sex: "Filly", age: 3, sire: "Apollitical Jess", dam: "Bh Inxs", earnings: 709, record: null, incomplete: true },
  history: [
    { date: "2026-12-02", code: "gallops", timezone: "America/New_York", track: "Turf Paradise", slug: "turf-paradise", country: "us", raceNumber: 1, raceName: null, raceType: "Maiden claiming", claim: null, distance: "274m", startTime: null, status: "final", position: 1, scratched: false, jockey: "J. Rider", trainer: "T. Trainer" },
    { date: "2026-11-18", code: "gallops", timezone: "America/New_York", track: "Turf Paradise", slug: "turf-paradise", country: "us", raceNumber: 2, raceName: null, raceType: "Maiden claiming", claim: { min: 8000, max: 10000, kind: "claiming" }, distance: "320m", startTime: null, status: "final", position: 4, scratched: false, jockey: "J. Rider", trainer: "T. Trainer" },
  ],
};

async function mockFormFav(page: Page, opts: { enabled?: boolean; meetingsStatus?: number; withResult?: boolean; partial?: boolean; claiming?: "priced" | "unpriced" | "sheet" } = {}) {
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
        : route.fulfill({ json: { ...meetings(url), partial: opts.partial ?? false } });
    if (path.endsWith("/race") && opts.claiming === "sheet") return route.fulfill({ json: sheetRace(date) });
    if (path.endsWith("/race") && opts.claiming) return route.fulfill({ json: claimingRace(date, opts.claiming === "priced") });
    if (path.endsWith("/race")) return route.fulfill({ json: race(date, opts.withResult ?? true) });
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
      if (name === "Xs Nme") return route.fulfill({ json: XS_NME });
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
  await expect(page.getByRole("status").filter({ hasText: "3 meetings" })).toBeVisible();
  // Default: today only, every code, both zones, both countries.
  expect(requests).toContain(`/api/stayblz-data/formfav/meetings?from=${today()}&to=${today()}&${ALL}`);
  for (const name of ["Thoroughbred & Quarter Horse", "Harness", "Greyhounds", "New York", "Los Angeles", "United States", "Canada"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Country" }).getByRole("button")).toHaveCount(2);
  await expect(page.getByRole("group", { name: "Day by" }).getByRole("button")).toHaveCount(2);

  // The track filter works on the loaded list without asking again.
  await page.getByLabel("Filter tracks").fill("moh");
  await expect(page.getByText("Woodbine", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Mohawk", { exact: true })).toBeVisible();
  await page.getByLabel("Filter tracks").fill("");

  // Canada off → United States only; the last country can't be switched off.
  await page.getByRole("button", { name: "Canada", exact: true }).click();
  await expect(page).toHaveURL(/country=us(&|$)/);
  await expect(page.getByRole("status").filter({ hasText: "1 meeting" })).toBeVisible();
  await page.getByRole("button", { name: "United States", exact: true }).click();
  await expect(page.getByRole("button", { name: "United States", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Canada", exact: true }).click();
  await expect(page).not.toHaveURL(/country=/);

  // Del Mar race 1.
  await page.getByRole("button", { name: /Del Mar/ }).click();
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
  await page.getByRole("button", { name: /Del Mar/ }).click();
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

const openRace = async (page: Page) => {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).click();
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  return page.getByRole("dialog");
};
const fact = (dialog: ReturnType<Page["getByRole"]>, name: string) => dialog.locator(".sd-ff-facts > div", { has: dialog.page().getByText(name, { exact: true }) }).locator("dd");

test("a claiming race: price, who it's for, breed, each runner's last price and who is dropping in class", async ({ page }) => {
  await mockFormFav(page, { claiming: "priced" });
  const dialog = await openRace(page);
  await expect(fact(dialog, "Race type")).toHaveText("Maiden claiming");
  await expect(fact(dialog, "Claiming price")).toHaveText("$5,000Any horse in the race can be claimed");
  await expect(fact(dialog, "Purse")).toHaveCount(0);
  await expect(dialog.getByRole("columnheader", { name: "Claim price", exact: true })).toHaveCount(0);
  await expect(fact(dialog, "Sex")).toContainText("Fillies & mares");
  await expect(fact(dialog, "Sex")).toContainText("Going by the horses entered");
  await expect(fact(dialog, "Ages")).toHaveText("3-year-olds entered");
  await expect(fact(dialog, "Distance")).toHaveText("300y");
  await expect(fact(dialog, "Breed")).toHaveText("Quarter Horse");

  const drops = dialog.getByRole("region", { name: "Dropping in class" }).getByRole("listitem");
  await expect(drops).toHaveText(["Dropper ran for $8,000–$10,000 on Nov 18, now $5,000", "Rated Higher FormFav class rating 55, this race 42"]);
  await expect(dialog).not.toContainText(/undervalued/i);

  await expect(dialog.getByRole("row", { name: /Dropper/ })).toContainText("$8,000–$10,000 Nov 18");
  await expect(dialog.getByRole("row", { name: /Dropper/ })).toContainText("12: 2-1-3");
  await expect(dialog.getByRole("row", { name: /Dropper/ })).toContainText("$24,500");
  await expect(dialog.getByRole("row", { name: /Xs Nme/ })).toContainText("Missing");
  await expect(dialog.getByText("FormFav doesn't have every US start", { exact: false })).toBeVisible();
});

test("a claiming race from the track's entry sheet: each horse's price, the purse, and Canadian prices in US dollars", async ({ page }) => {
  await mockFormFav(page, { claiming: "sheet" });
  const dialog = await openRace(page);
  const price = fact(dialog, "Claiming price");
  await expect(price).toContainText("$3,161–$3,513");
  await expect(price).toContainText("Converted from CA$4,500–CA$5,000");
  await expect(price).toContainText("Any horse in the race can be claimed, except where it says otherwise below");
  await expect(price.getByRole("link", { name: "From the track's entry sheet" })).toHaveAttribute("href", "https://www.dmtc.com/racing/entries");
  await expect(fact(dialog, "Purse")).toHaveText("$14,050Converted from CA$20,000");

  await expect(dialog.getByRole("columnheader", { name: "Claim price", exact: true })).toBeVisible();
  const cells = (name: RegExp) => dialog.getByRole("row", { name }).getByRole("cell");
  await expect(cells(/Xs Nme/).nth(2)).toHaveText("$3,513");
  await expect(cells(/Xs Nme/).nth(2).getByTitle("Converted from CA$5,000")).toBeVisible();
  await expect(cells(/Dropper/).nth(3)).toHaveText("$7,025 Nov 18");
  await expect(cells(/Rated Higher/).nth(2)).toHaveText("Can't be claimed");
  await expect(cells(/Rated Higher/).nth(3)).toHaveText("CA$8,000–CA$10,000 (optional) Nov 10");
  // The horse's own price, not the race's range.
  await expect(dialog.getByRole("region", { name: "Dropping in class" }).getByRole("listitem").first()).toHaveText("Dropper ran for $7,025 on Nov 18, now $3,161");
});

test("a claiming race without a listed price says so; a runner's profile shows its breed, prices and incomplete record", async ({ page }) => {
  await mockFormFav(page, { claiming: "unpriced" });
  let dialog = await openRace(page);
  await expect(fact(dialog, "Claiming price")).toContainText("Not listed");
  const track = fact(dialog, "Claiming price").getByRole("link", { name: "See the track's entries" });
  await expect(track).toHaveAttribute("href", "https://www.dmtc.com/racing/entries");
  await expect(track).toHaveAttribute("target", "_blank");
  // Without a price today only FormFav's class rating can tell; what a horse last ran for still shows.
  await expect(dialog.getByRole("region", { name: "Dropping in class" }).getByRole("listitem")).toHaveText([/^Rated Higher/]);
  await expect(dialog.getByRole("row", { name: /Dropper/ })).toContainText("$8,000–$10,000 Nov 18");

  await dialog.getByRole("button", { name: "Xs Nme", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Xs Nme", level: 2 })).toBeVisible();
  await expect(dialog.getByText("United States · Quarter Horse", { exact: true })).toBeVisible();
  await expect(dialog.getByText("3 years old · Filly · Apollitical Jess – Bh Inxs · $709 earned before Dec 2")).toBeVisible();
  await expect(dialog.getByRole("note")).toHaveText("Record incomplete. FormFav is missing earlier starts for Xs Nme: it had already earned $709 before Dec 2.");
  await expect(dialog.getByRole("row").nth(1)).toContainText("Maiden claiming");
  await expect(dialog.getByRole("row").nth(1)).toContainText("300y");
  await expect(dialog.getByRole("row").nth(2)).toContainText("$8,000–$10,000");
  await expect(dialog.getByText("FormFav has no US or Canada record under this name.")).toBeVisible();
  await expect(dialog).not.toContainText("Thoroughbred");
});

test("FormFav codes and time zones: one, two or all", async ({ page }) => {
  const requests = await mockFormFav(page);
  await page.goto("/stayblz-data");
  await expect(page.getByRole("status").filter({ hasText: "3 meetings" })).toBeVisible();
  await page.getByRole("button", { name: "Greyhounds", exact: true }).click();
  await expect(page).toHaveURL(/codes=gallops%2Charness|codes=gallops,harness/);
  await expect.poll(() => requests.at(-1)).toContain("race_codes=gallops%2Charness&");
  await page.getByRole("button", { name: "Thoroughbred & Quarter Horse", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 meeting" })).toBeVisible();
  await expect(page.getByText("Mohawk", { exact: true })).toBeVisible();
  await expect(page.getByText("1 race · Harness")).toBeVisible();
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
  await expect(page.getByRole("status").filter({ hasText: "3 meetings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Single day" })).toHaveCount(0);
  await expect.poll(() => requests.at(-1)).toBe(`/api/stayblz-data/formfav/meetings?from=${from}&to=${from}&${ALL}`);

  // A range longer than 7 days from the address falls back to a single day.
  await page.goto(`/stayblz-data?from=${shift(today(), -20)}&to=${today()}`);
  await expect.poll(() => requests.at(-1)).toBe(`/api/stayblz-data/formfav/meetings?from=${shift(today(), -20)}&to=${shift(today(), -20)}&${ALL}`);
});

test("FormFav race without a result yet says so; track bias opens", async ({ page }) => {
  await mockFormFav(page, { withResult: false });
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).click();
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
  await expect(page.getByRole("status").filter({ hasText: "3 meetings" })).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockFormFav(page, { enabled: false });
  await page.reload();
  await expect(page.getByText("FormFav data isn't available right now")).toBeVisible();
});

test("FormFav tab fits a phone screen", async ({ page }) => {
  await mockFormFav(page, { claiming: "sheet" });
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Del Mar/ }).click();
  await expect(page.getByRole("button", { name: /R1 Del Mar Allowance/ })).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0)
    console.log(await page.evaluate(() => [...document.querySelectorAll(".sd *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 8).map((e) => e.className + " " + Math.round(e.getBoundingClientRect().right))));
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: /R1 Del Mar Allowance/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Dropper" }).first()).toBeVisible();
  expect(await page.locator(".sd-modal-body").evaluate((e) => e.scrollWidth - e.clientWidth), "only the tables scroll sideways").toBeLessThanOrEqual(0);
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
