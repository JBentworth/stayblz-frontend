import { test, expect, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const ENTERED = "22222222-2222-4222-8222-222222222222";
const IDLE = "33333333-3333-4333-8333-333333333333";
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const TODAY = day(0);
const POST = `${TODAY}T20:00:00Z`;

const horse = (id: string, name: string) => ({
  id,
  source: "formfav",
  communityHorseId: null,
  racingHorseId: null,
  name,
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2021,
  color: "Bay",
  sire: "Into Mischief",
  dam: "Starry Night",
  trainer: "Bob Baffert",
  ownerName: "",
  location: "",
  notes: "",
  addedBy: ME,
  canRemove: true,
  formfav: { name, code: "gallops", runnerId: 9, linkedAt: "2026-12-01T12:00:00Z", syncedAt: "2026-12-20T12:00:00Z" },
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
});

const nextEntry = {
  date: TODAY,
  track: "Del Mar",
  slug: "del-mar",
  country: "us",
  code: "gallops",
  timezone: "America/Los_Angeles",
  raceNumber: 1,
  startTime: POST,
};

const raceHorse = (name: string, entered: boolean) => ({
  name,
  code: "gallops",
  countries: ["us"],
  starts: 3,
  wins: 1,
  places: 2,
  lastStart: { date: day(-5), track: "Del Mar", slug: "del-mar", position: 2 },
  nextEntry: entered ? nextEntry : null,
  jockey: "Joel Rosario",
  trainer: "Bob Baffert",
  history: entered
    ? [{ date: TODAY, code: "gallops", timezone: "America/Los_Angeles", track: "Del Mar", slug: "del-mar", country: "us", raceNumber: 1, raceName: "Del Mar Allowance", startTime: POST, status: "pending", position: null, fieldSize: 3, scratched: false, jockey: "Joel Rosario", trainer: "Bob Baffert" }]
    : [],
});

const raceDetail = {
  form: {
    date: TODAY,
    track: "Del Mar",
    raceNumber: 1,
    raceName: "Del Mar Allowance",
    distance: "1207m",
    condition: "Good 4",
    weather: "Fine",
    raceClass: "Allowance",
    abandoned: false,
    startTime: POST,
    timezone: "America/Los_Angeles",
    prizeMoney: "30000",
    purse: 30000,
    numberOfRunners: 3,
    runners: [
      {
        number: 1,
        name: "Lucky Star",
        jockey: "Joel Rosario",
        trainer: "Bob Baffert",
        weight: 122,
        claim: null,
        barrier: 4,
        age: 5,
        sex: "Mare",
        sire: "Into Mischief",
        dam: "Starry Night",
        careerPrizeMoney: "125000",
        form: "1-2-3",
        last20Starts: null,
        mlOdds: "5-2",
        scratched: false,
        stats: { overall: { starts: 12, wins: 3, places: 7 } },
        speedMap: null,
        classProfile: null,
        badges: [
          { label: "Class Edge", sentiment: "+", detail: null },
          { label: "Consistent Winner", sentiment: "+", detail: null },
        ],
      },
      {
        number: 2,
        name: "Rival Queen",
        jockey: "Irad Ortiz",
        trainer: "Chad Brown",
        weight: 120,
        claim: null,
        barrier: 2,
        age: 4,
        sex: "Filly",
        sire: null,
        dam: null,
        careerPrizeMoney: null,
        form: "4-5-1",
        last20Starts: null,
        scratched: false,
        stats: null,
        speedMap: null,
        classProfile: null,
        badges: [],
      },
      {
        number: 3,
        name: "Quiet Type",
        jockey: null,
        trainer: null,
        weight: null,
        claim: null,
        barrier: null,
        age: null,
        sex: null,
        sire: null,
        dam: null,
        careerPrizeMoney: null,
        form: null,
        last20Starts: null,
        scratched: true,
        stats: null,
        speedMap: null,
        classProfile: null,
        badges: [],
      },
    ],
  },
  predictions: {
    confidence: "medium",
    modelVersion: "2026-12-20",
    predictedAt: `${TODAY}T00:00:00Z`,
    runners: [
      { number: 1, name: "Lucky Star", winProb: 0.34, placeProb: 0.61, rank: 1 },
      { number: 2, name: "Rival Queen", winProb: 0.16, placeProb: 0.33, rank: 2 },
    ],
  },
  results: null,
};

async function mockApp(page: Page) {
  const raceCalls: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: ME, username: "rita", displayName: "Rita Racer", role: "member" } } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: true, hasConsent: true, consented: true } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({
        json: {
          from: TODAY,
          to: TODAY,
          partial: false,
          meetings: [{ date: TODAY, raceCode: "gallops", timezone: "America/Los_Angeles", track: "Del Mar", slug: "del-mar", country: "us", abandoned: false, races: [{ number: 1, name: "Del Mar Allowance", distance: "1207m", raceClass: "Allowance", abandoned: false, startTime: POST, timezone: "America/Los_Angeles", runners: 3 }] }],
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      raceCalls.push(url.search);
      return route.fulfill({ json: raceDetail });
    }
    if (path === "/api/stayblz-data/formfav/horse") {
      const name = url.searchParams.get("name") ?? "";
      return route.fulfill({ json: { ...raceHorse(name, name === "Lucky Star"), history: raceHorse(name, name === "Lucky Star").history } });
    }
    const detail = /^\/api\/my-racing\/virtual\/([^/]+)$/.exec(path);
    if (detail) {
      const entered = detail[1] === ENTERED;
      const row = horse(detail[1], entered ? "Lucky Star" : "Idle Mare");
      return route.fulfill({
        json: {
          horse: row,
          entries: [],
          live: null,
          liveUnavailable: false,
          raceData: {
            ...row.formfav,
            building: false,
            updatedAt: new Date().toISOString(),
            coverage: { from: day(-29), to: day(2) },
            available: true,
            followers: 4,
            alertsOn: true,
            horse: raceHorse(row.name, entered),
          },
        },
      });
    }
    if (path === "/api/my-racing/virtual") {
      return route.fulfill({
        json: {
          horses: [
            { ...horse(ENTERED, "Lucky Star"), counts: { workouts: 0, races: 0, sales: 0, notes: 0 }, lastEntry: null, live: null, race: { starts: 3, wins: 1, places: 2, lastStart: null, nextEntry, trainer: "Bob Baffert" } },
            { ...horse(IDLE, "Idle Mare"), counts: { workouts: 0, races: 0, sales: 0, notes: 0 }, lastEntry: null, live: null, race: { starts: 1, wins: 0, places: 0, lastStart: null, nextEntry: null, trainer: "Bob Baffert" } },
          ],
          limit: 300,
        },
      });
    }
    return route.fulfill({ status: 403, json: { error: "Not part of this test" } });
  });
  return { raceCalls };
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("entry notification lands on the Entered next dossier", async ({ page }) => {
  const { raceCalls } = await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/my-racing?tab=virtual&horse=${ENTERED}`);
  const card = page.getByRole("region", { name: /Del Mar/ });
  await expect(page.getByText("Entered next")).toBeVisible();
  await expect(card.getByRole("heading", { name: /Del Mar · Race 1/ })).toBeVisible();
  await expect(card).toContainText("Del Mar Allowance");
  await expect(card).toContainText("6f");
  await expect(card).toContainText("Surface not on file");
  await expect(card).toContainText("$30,000");
  await expect(card).toContainText("Joel Rosario");
  await expect(card).toContainText("5/2");
  await expect(card).toContainText("Into Mischief x Starry Night");
  await expect(card).toContainText("12-3-7");
  await expect(card).toContainText("$125,000");
  await expect(card).toContainText("1-2-3");
  await expect(card).toContainText("Rank 1");
  await expect(card).toContainText("Class Edge");
  await expect(card).toContainText("Consistent Winner");
  await expect(card.getByText("This horse")).toBeVisible();
  await expect(card.getByRole("button", { name: "Rival Queen" })).toBeVisible();
  await expect(card).toContainText("Not on file");
  expect(raceCalls.some((q) => q.includes("track=del-mar") && q.includes("race=1") && q.includes("country=us"))).toBeTruthy();

  const raceBtn = card.getByRole("button", { name: "Full Race Card" });
  const briefBtn = card.getByRole("link", { name: "AI Race Briefing" });
  await expect(raceBtn).toBeVisible();
  await expect(briefBtn).toBeVisible();
  expect((await raceBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect((await briefBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await raceBtn.click();
  await expect(page.getByRole("dialog", { name: /Del Mar race 1/i })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await briefBtn.click();
  await expect(page).toHaveURL(/\/stayblz-data/);
  await expect(page.getByRole("dialog", { name: /Del Mar race 1/i }).getByRole("button", { name: "Briefing" })).toHaveAttribute("aria-pressed", "true");
});

test("a horse with no upcoming entry keeps the detail view without an empty card", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/my-racing?tab=virtual&horse=${IDLE}`);
  await expect(page.getByRole("heading", { name: "Idle Mare" })).toBeVisible();
  await expect(page.getByText("Entered next")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Performance" })).toBeVisible();
});

for (const width of [390, 768, 1280, 1440]) {
  test(`Entered next dossier fits ${width}px with no sideways overflow`, async ({ page }) => {
    await mockApp(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/my-racing?tab=virtual&horse=${ENTERED}`);
    await expect(page.getByText("Entered next")).toBeVisible();
    await expect(page.getByRole("button", { name: "Full Race Card" })).toBeVisible();
    await noOverflow(page);
  });
}
