import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ARTIFACTS = "/opt/cursor/artifacts";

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

const runner = (
  finish: number,
  name: string,
  extra: Record<string, unknown> = {},
) => ({
  finish,
  name,
  post: finish,
  program: String(finish),
  margin: finish === 1 ? "by ¾" : `${finish - 1}.0`,
  running: null,
  odds: finish === 1 ? "1.03" : "6.40",
  jockey: finish === 1 ? "Antonio Fresu" : "Irad Ortiz",
  trainer: finish === 1 ? "Mark Hennig" : "Chad Brown",
  owner: finish === 1 ? "Reddam Racing" : null,
  weight: "122 lb",
  sire: null,
  time: null,
  ...extra,
});

function chart(raceNumber: number, winner: string, payout: string, extra: Record<string, unknown> = {}) {
  return {
    raceNumber,
    distance: raceNumber === 1 ? "1 1/16m" : "6f",
    surface: "synthetic",
    trackCondition: "Fast",
    raceClass: raceNumber === 1 ? "Allowance" : "Claiming",
    purse: "$80,000",
    offTime: "1:01",
    finalTime: raceNumber === 1 ? "1:48.00" : "1:10.22",
    starters: 8,
    winner,
    winPayout: payout,
    fractionalSplits: [":24.00", ":49.39", "1:15.95"],
    finishingOrder: [
      runner(1, winner),
      runner(2, "Place Horse"),
      runner(3, "Show Horse"),
      runner(4, "Fourth Horse"),
    ],
    wpsPayouts: [
      { horse: winner, program: "1", win: payout, place: "$2.40", show: "$2.10" },
      { horse: "Place Horse", program: "2", win: null, place: "$3.20", show: "$2.40" },
      { horse: "Show Horse", program: "3", win: null, place: null, show: "$2.80" },
    ],
    exoticPayouts: [
      { betType: "Exacta", base: "$2", combo: "1-2", payout: "$10.18", pool: null },
      { betType: "Trifecta", base: "$2", combo: "1-2-3", payout: "$42.60", pool: null },
      { betType: "Superfecta", base: "$0.10", combo: "1-2-3-4", payout: "$188.40", pool: null },
      { betType: "Double", base: "$2", combo: "1-4", payout: "$16.20", pool: null },
      { betType: "Pick 3", base: "$0.50", combo: "1-4-2", payout: "$74.10", pool: null },
    ],
    scratches: ["All Star Leigh"],
    tripNote: "Winner rated kindly, then drew off.",
    chartUrl: null,
    ...extra,
  };
}

function track(
  name: string,
  slug: string,
  races: ReturnType<typeof chart>[],
  extra: Record<string, unknown> = {},
) {
  return {
    track: name,
    slug,
    code: null,
    country: extra.country ?? "us",
    breed: extra.breed ?? "thoroughbred",
    raceCode: extra.raceCode ?? "gallops",
    raceCount: races.length,
    winners: races.map((race) => ({
      race: race.raceNumber,
      horse: race.winner,
      payout: race.winPayout,
      label: `R${race.raceNumber} ${race.winner} ${race.winPayout}`,
    })),
    races,
    ...extra,
  };
}

function archiveDays() {
  const day = today();
  const yesterday = shift(day, -1);
  const earlier = shift(day, -2);
  return {
    from: shift(day, -6),
    to: day,
    days: [
      {
        date: day,
        trackCount: 2,
        raceCount: 3,
        tracks: [
          track("Belmont Park", "belmont-park", [
            chart(1, "Bourbon Madness", "$4.06"),
            chart(2, "Red State", "$9.46", {
              tripNote: "StartGood inside, then ButROCKTHESTARS.",
              finishingOrder: [
                runner(1, "Red State by ¾"),
                runner(2, "Place Horse"),
                runner(3, "Show Horse"),
                runner(4, "Fourth Horse"),
              ],
            }),
          ]),
          track("Gulfstream Park", "gulfstream-park", [chart(1, "Kalik", "$5.80")]),
        ],
      },
      {
        date: yesterday,
        trackCount: 2,
        raceCount: 2,
        tracks: [
          track("Meadowlands", "meadowlands", [chart(1, "Lazarus Star", "$8.80", { distance: "1m", surface: null })], {
            breed: "standardbred",
            raceCode: "harness",
          }),
          track("Los Alamitos", "los-alamitos", [chart(1, "Jess Good Candy", "$6.20", { distance: "350y" })], {
            breed: "quarter horse",
          }),
        ],
      },
      {
        date: `${yesterday}T00:00:00.000Z`,
        trackCount: 2,
        raceCount: 2,
        tracks: [
          track("Meadowlands", "meadowlands", [chart(1, "Lazarus Star", "$8.80", { distance: "1m", surface: null })], {
            breed: "standardbred",
            raceCode: "harness",
          }),
        ],
      },
      {
        date: earlier,
        trackCount: 2,
        raceCount: 2,
        tracks: [
          track("Parx Racing", "parx-racing", [chart(1, "Night Ops", "$7.10")]),
          track("Woodbine", "woodbine", [chart(1, "Moira", "$3.80")], { country: "ca" }),
        ],
      },
    ],
  };
}

async function mock(page: Page, opts: { archive?: boolean; featuresStatus?: number } = {}) {
  const archive = opts.archive ?? true;
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") {
      if (opts.featuresStatus) return route.fulfill({ status: opts.featuresStatus, json: { error: "unavailable" } });
      return route.fulfill({ json: { resultsArchive: archive, entriesAhead: true } });
    }
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      requests.push(path + url.search);
      const from = url.searchParams.get("from") ?? today();
      const to = url.searchParams.get("to") ?? from;
      const meetings = [];
      for (let date = from; date <= to; date = shift(date, 1)) {
        meetings.push({
          date,
          raceCode: "gallops",
          timezone: "America/New_York",
          track: "Del Mar",
          slug: "del-mar",
          country: "us",
          abandoned: false,
          races: [{ number: 1, name: "Del Mar Allowance", distance: "6f", raceClass: "Allowance", abandoned: false, startTime: `${date}T20:00:00Z`, timezone: "America/Los_Angeles", runners: 8 }],
        });
      }
      return route.fulfill({ json: { from, to, partial: false, meetings } });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: url.searchParams.get("date"),
            track: "Del Mar",
            raceNumber: 1,
            raceName: "Del Mar Allowance",
            distance: "6f",
            condition: "Fast",
            weather: "Clear",
            raceClass: "Allowance",
            abandoned: false,
            startTime: `${today()}T20:00:00Z`,
            timezone: "America/Los_Angeles",
            prizeMoney: "36000",
            numberOfRunners: 1,
            runners: [{ number: 1, name: "High Claim", jockey: "Irad Ortiz", trainer: "Chad Brown", weight: 124, claim: null, barrier: 1, age: 5, sex: "Horse", sire: null, dam: null, careerPrizeMoney: null, form: "112", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] }],
          },
          predictions: null,
          results: {
            status: "final",
            updatedAt: `${today()}T23:00:00Z`,
            revised: false,
            placings: [{ number: 1, name: "High Claim", jockey: "Irad Ortiz", trainer: "Chad Brown", barrier: 1, position: 1, margin: "0.0", scratched: false, startingPrice: 3.4 }],
          },
        },
      });
    }
    if (path === "/api/stayblz-data/results/search") {
      requests.push(path + url.search);
      if (!archive) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const hit = q.includes("bourbon")
        ? [{ date: today(), track: "Belmont Park", slug: "belmont-park", raceNumber: 1, match: "horse", horse: "Bourbon Madness", jockey: null, trainer: null, winner: { race: 1, horse: "Bourbon Madness", payout: "$4.06", label: "R1 Bourbon Madness $4.06" } }]
        : [];
      return route.fulfill({ json: { query: url.searchParams.get("q"), results: hit } });
    }
    const trackMatch = path.match(/^\/api\/stayblz-data\/results\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)$/);
    if (trackMatch) {
      requests.push(path);
      if (!archive) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      const day = archiveDays().days.find((row) => row.date === trackMatch[1]);
      const found = day?.tracks.find((row) => row.slug === trackMatch[2]);
      if (!found) return route.fulfill({ status: 404, json: { error: "Not found." } });
      return route.fulfill({ json: { date: trackMatch[1], ...found } });
    }
    if (path === "/api/stayblz-data/results") {
      requests.push(path + url.search);
      if (!archive) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      return route.fulfill({ json: archiveDays() });
    }
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
  return requests;
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("Entries stays the default and Results lists every track without a date pick", async ({ page }) => {
  const requests = await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await expect(page).toHaveURL(/\/stayblz-data\/entries/);
  await expect(page.getByRole("button", { name: "Entries", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Day by" })).toBeVisible();
  await expect(page.getByText("Del Mar").first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/entries-390.png` });

  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(page).toHaveURL(/\/stayblz-data\/results/);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Yesterday" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Result days" }).getByRole("button", { name: "Yesterday", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Belmont Park/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Gulfstream Park/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Los Alamitos/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Meadowlands/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Woodbine/ })).toHaveCount(0);
  await expect(page.getByText("R1 Bourbon Madness $4.06")).toBeVisible();
  await expect(page.getByRole("button", { name: /Belmont Park/ })).toContainText("2 races");
  await expect(page.getByRole("group", { name: "Day by" })).toHaveCount(0);
  expect(requests.some((row) => row.startsWith("/api/stayblz-data/results?"))).toBe(true);
  await noOverflow(page);

  const pills = await page.getByRole("list", { name: "Result days" }).boundingBox();
  const firstCard = await page.getByRole("button", { name: /Belmont Park/ }).boundingBox();
  expect(pills && pills.height <= 52).toBeTruthy();
  expect(firstCard && firstCard.y < 780).toBeTruthy();
});

test("day pills, search, and track drill-down show full charts", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data/results");
  await page.getByRole("button", { name: "Yesterday", exact: true }).click();
  await expect(page.getByRole("button", { name: /Meadowlands/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Belmont Park/ })).toHaveCount(0);
  await page.getByRole("button", { name: "All days", exact: true }).click();

  await page.getByLabel("Search results").fill("Bourbon");
  await expect(page.getByRole("button", { name: /Belmont Park · R1/ })).toBeVisible();
  await page.getByRole("button", { name: /Belmont Park · R1/ }).click();
  await expect(page.getByRole("heading", { name: "Belmont Park" })).toBeVisible();
  await expect(page.getByText("1 1/16m")).toBeVisible();
  await expect(page.getByText("Win $4.06")).toBeVisible();
  await expect(page.getByText("Exacta").first()).toBeVisible();
  await expect(page.getByText("Final 1:48.00").first()).toBeVisible();
  await expect(page.getByText("Scratched: All Star Leigh").first()).toBeVisible();
  await expect(page.getByText("Antonio Fresu").first()).toBeVisible();
  await expect(page.getByText("Mark Hennig").first()).toBeVisible();
  await expect(page.getByText("Start Good inside, then But ROCKTHESTARS.")).toBeVisible();
  await expect(page.getByText("StartGood")).toHaveCount(0);
  await expect(page.getByText("ButROCKTHESTARS")).toHaveCount(0);
  const red = page.locator(".sd-results-order-list li", { hasText: "Red State" });
  await expect(red.locator("strong")).toHaveText("Red State");
  await expect(red.locator("strong")).not.toContainText("by ¾");
  await expect(red.locator("small")).toContainText("by ¾");
  await expect(page.locator(".sd-results-podium li", { hasText: "Red State" })).not.toContainText("by ¾");
  await expect(page.getByText("2 races")).toBeVisible();
  await page.getByRole("button", { name: "Back to results", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("Results falls back to FormFav meetings when the archive flag is off", async ({ page }) => {
  const requests = await mock(page, { archive: false });
  await page.goto("/stayblz-data/results");
  await expect(page.getByText("Full stored charts appear when the results archive is on.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Del Mar/ }).first()).toBeVisible();
  expect(requests.some((row) => row.startsWith("/api/stayblz-data/results"))).toBe(false);
  await page.getByRole("button", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("group", { name: "Day by" })).toBeVisible();
});

test("Results first page and race charts fit 390, 768, and 1440", async ({ page }) => {
  mkdirSync(ARTIFACTS, { recursive: true });
  await mock(page);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/stayblz-data/results");
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Belmont Park/ })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `${ARTIFACTS}/results-list-${width}.png` });
    await page.screenshot({ path: `${ARTIFACTS}/results-list-${width}-full.png`, fullPage: true });
    await page.getByRole("button", { name: /Belmont Park/ }).click();
    await expect(page.getByText("Exacta").first()).toBeVisible();
    await expect(page.getByText("Final 1:48.00").first()).toBeVisible();
    await expect(page.getByText("Start Good inside, then But ROCKTHESTARS.")).toBeVisible();
    if (width >= 768) {
      const row = page.locator(".sd-results-order tbody tr", { hasText: "Red State" }).first();
      await expect(row.locator("strong")).toHaveText("Red State");
      await expect(row.locator("td").nth(2)).toHaveText("by ¾");
      await expect(row.locator("td").nth(1)).not.toContainText("by ¾");
    }
    await page.locator(".sd-results-exotics").first().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 120));
    await noOverflow(page);
    await page.screenshot({ path: `${ARTIFACTS}/results-chart-${width}.png` });
    await page.screenshot({ path: `${ARTIFACTS}/results-chart-${width}-full.png`, fullPage: true });
  }
});
