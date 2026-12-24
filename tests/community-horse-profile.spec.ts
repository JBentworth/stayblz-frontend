import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ARTIFACTS = "/opt/cursor/artifacts";

function ffId(payload: Record<string, unknown>) {
  return `ff_${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
}

const CLASSIC = ffId({
  code: "gallops",
  name: "Classic Legacy (KY)",
  breed: "Thoroughbred",
  trainer: "Cipriano Contreras",
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  starts: 4,
  wins: 1,
  places: 1,
  log: 4,
});
const HARNESS = ffId({
  code: "harness",
  name: "Night Line",
  breed: "Harness",
  trainer: "A Driver",
  sire: " muscle Hill",
  dam: "Pace Maker",
  starts: 8,
  wins: 2,
  places: 2,
  log: 8,
});
const UPCOMING = ffId({
  code: "gallops",
  name: "First Ask",
  breed: "Thoroughbred",
  trainer: "New Barn",
  sire: "Curlin",
  dam: "Open Gate",
  starts: 0,
  wins: 0,
  places: 0,
  log: 0,
});
const HISTORIC = ffId({
  code: "gallops",
  name: "Old Record",
  breed: "Thoroughbred",
  trainer: "Past Barn",
  sire: "Tapit",
  dam: "Last Dance",
  starts: 12,
  wins: 3,
  places: 2,
  log: 12,
});
const THOROUGHBRED = ffId({
  code: "gallops",
  name: "Plain Gallop",
  breed: "Thoroughbred",
  trainer: "Lane Farm",
  sire: "Gun Runner",
  dam: "Fast Lane",
  starts: 6,
  wins: 2,
  places: 1,
  log: 6,
});

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "rita",
  displayName: "Rita Fan",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "rita@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Rita", lastName: "Fan", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const racingId = "h0000001-0000-4000-8000-000000000099";

type HorseKind = "classic" | "thoroughbred" | "harness" | "upcoming" | "historic";

function shareFor(kind: HorseKind) {
  if (kind === "classic") {
    return { id: CLASSIC, name: "Classic Legacy (KY)", source: "race_data", breed: "Thoroughbred", trainer: "Cipriano Contreras", sire: "Into Mischief", dam: "Distorted Legacy", sex: "Gelding", age: "5 yrs", color: "Bay", starts: 4, wins: 1, code: "gallops", careerStats: { starts: 4, wins: 1, earningsUsd: 48200 } };
  }
  if (kind === "harness") {
    return { id: HARNESS, name: "Night Line", source: "race_data", breed: "Harness", trainer: "A Driver", sire: "Muscle Hill", dam: "Pace Maker", sex: "Gelding", age: "6 yrs", starts: 8, wins: 2, code: "harness", careerStats: { starts: 8, wins: 2, earningsUsd: 91000 } };
  }
  if (kind === "upcoming") {
    return { id: UPCOMING, name: "First Ask", source: "race_data", breed: "Thoroughbred", trainer: "New Barn", sire: "Curlin", dam: "Open Gate", starts: 0, wins: 0, code: "gallops" };
  }
  if (kind === "historic") {
    return { id: HISTORIC, name: "Old Record", source: "race_data", breed: "Thoroughbred", trainer: "Past Barn", sire: "Tapit", dam: "Last Dance", sex: "Mare", age: "9 yrs", starts: 12, wins: 3, code: "gallops", careerStats: { starts: 12, wins: 3, earningsUsd: 210000 } };
  }
  return { id: THOROUGHBRED, name: "Plain Gallop", source: "race_data", breed: "Thoroughbred", trainer: "Lane Farm", sire: "Gun Runner", dam: "Fast Lane", sex: "Colt", age: "3 yrs", starts: 6, wins: 2, code: "gallops", careerStats: { starts: 6, wins: 2, earningsUsd: 64000 } };
}

function historyFor(kind: HorseKind) {
  if (kind === "upcoming") {
    return {
      statsWindow: "none",
      upcoming: { status: "entered", date: "2026-12-26", track: "Oaklawn Park", raceNumber: 7, distance: "6 furlongs", surface: "dirt", postTime: "4:15 PM", jockey: "J Rider", raceClass: "Maiden", purse: 80000, fieldSize: 9, morningLine: "5-2" },
      races: [],
    };
  }
  if (kind === "classic") {
    return {
      statsWindow: "career",
      careerStats: { starts: 4, wins: 1, earningsUsd: 48200 },
      upcoming: { status: "entered", date: "2026-12-26", track: "Oaklawn Park", raceNumber: 7, distance: "6 furlongs", surface: "dirt", postTime: "3:40 PM", jockey: "J Rider", trainer: "Cipriano Contreras", raceClass: "Allowance", purse: 120000, claimingPrice: null, fieldSize: 8, weight: "122", morningLine: "6-1" },
      races: [
        { date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 1, fieldSize: 8, distance: "6.5f", surface: "dirt", raceClass: "Allowance", purse: 90000, earningsUsd: 54000, chartUrl: "https://example.test/chart" },
        { date: "2026-10-11", track: "Keeneland", raceNumber: 7, finish: 2, fieldSize: 9, distance: "6f", surface: "dirt", raceClass: "Allowance", purse: 80000 },
        { date: "2026-09-01", track: "Ellis Park", raceNumber: 3, finish: 3, fieldSize: 7, distance: "6f", surface: "dirt", raceClass: "Claiming", purse: 40000 },
        { date: "2026-08-01", track: "Ellis Park", raceNumber: 8, finish: 5, fieldSize: 8, distance: "1 mile", surface: "dirt", raceClass: "Allowance", purse: 30000 },
      ],
    };
  }
  if (kind === "harness") {
    return {
      statsWindow: "career",
      careerStats: { starts: 8, wins: 2, earningsUsd: 91000 },
      races: [
        { date: "2026-11-20", track: "Meadowlands", raceNumber: 5, finish: 1, fieldSize: 8, distance: "1 mile", surface: "synthetic", raceClass: "Open Pace", purse: 50000, earningsUsd: 25000 },
        { date: "2026-10-02", track: "Yonkers", raceNumber: 3, finish: 2, fieldSize: 7, distance: "1 mile", surface: "synthetic", raceClass: "Claiming Pace", purse: 20000 },
      ],
    };
  }
  if (kind === "historic") {
    return {
      statsWindow: "career",
      careerStats: { starts: 12, wins: 3, earningsUsd: 210000 },
      races: [{ date: "2019-10-05", track: "Santa Anita", raceNumber: 8, finish: 3, fieldSize: 10, distance: "6.5f", surface: "dirt", raceClass: "L.A. Woman Stakes (Gr. 3)", purse: 100000, earningsUsd: 12000 }],
    };
  }
  return {
    statsWindow: "career",
    careerStats: { starts: 6, wins: 2, earningsUsd: 64000 },
    races: [
      { date: "2026-11-08", track: "Aqueduct", raceNumber: 2, finish: 1, fieldSize: 7, distance: "6f", surface: "dirt", raceClass: "Maiden", purse: 70000, earningsUsd: 38500 },
      { date: "2026-10-01", track: "Belmont Park", raceNumber: 4, finish: 4, fieldSize: 8, distance: "6f", surface: "turf", raceClass: "Maiden", purse: 70000 },
    ],
  };
}

async function mockSignedIn(page: Page, opts: { flag?: unknown; kind?: HorseKind; profilePath?: string; guest?: boolean; theme?: "light" | "dark" } = {}) {
  const kind = opts.kind ?? "classic";
  const share = { ...shareFor(kind), profilePath: opts.profilePath };
  await page.addInitScript(({ theme, guest }) => {
    if (!guest) localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", theme);
  }, { theme: opts.theme ?? "light", guest: !!opts.guest });
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (opts.guest && (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")) return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") {
      const flags: Record<string, unknown> = { horsePageHistory1223: true };
      if (opts.flag !== undefined) flags.communityHorseProfile1223 = opts.flag;
      return route.fulfill({ json: flags });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) return route.fulfill({ json: share });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") return route.fulfill({ json: historyFor(kind) });
    if (path === "/api/public/racing-horses/share") return route.fulfill({ json: share });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/public/stallions/by-name") {
      return route.fulfill({ json: { name: url.searchParams.get("name") ?? "", listed: false, stallion: null, matches: [] } });
    }
    if (path === "/api/public/stallions") return route.fulfill({ json: { stallions: [], total: 0, page: 0, more: false } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path === `/api/public/racing/horses/${racingId}`) {
      return route.fulfill({
        json: {
          horse: { id: racingId, name: "Harbour Light", country: "IRE", foaled: 2019, sex: "mare", color: "Chestnut", sire: "Sea The Stars", dam: "Quiet Bay", damSire: "Galileo", breeder: "", breed: "thoroughbred" },
          stats: { starts: 2, wins: 1, places: 0, shows: 1, earnings: 12000, currency: "USD" },
          starts: [
            { runnerId: "r1", raceId: "race-1", dayId: "d1", date: "2026-10-05", track: "Santa Anita", trackCode: "SA", race: 5, raceName: "Allowance", type: "allowance", grade: null, status: "official", distance: "6.5f", surface: "dirt", horse: { id: racingId, name: "Harbour Light" }, jockey: null, trainer: { id: "t1", name: "Tess Trainer", kind: "trainer" }, owner: null, program: "3", scratched: false, finish: 1, lengths: null, odds: 4, earnings: 7200, field: 8 },
            { runnerId: "r2", raceId: "race-2", dayId: "d2", date: "2026-09-01", track: "Del Mar", trackCode: "DMR", race: 6, raceName: "", type: "claiming", grade: null, status: "official", distance: "6f", surface: "dirt", horse: { id: racingId, name: "Harbour Light" }, jockey: null, trainer: null, owner: null, program: "1", scratched: false, finish: 3, lengths: null, odds: 8, earnings: null, field: 7 },
          ],
          workouts: [{ id: "w1", date: "2026-10-01", horse: { id: racingId, name: "Harbour Light" }, track: { id: "t1", code: "SA", name: "Santa Anita", country: "US", region: "CA", breed: "thoroughbred" }, distance: "4f", distanceValue: 4, distanceUnit: "furlongs", surface: "dirt", time: "48.2", timeSeconds: 48.2, rank: 1, rankOf: 12, note: "Handily" }],
          history: [],
        },
      });
    }
    if (path === "/api/my-racing/follows/state") return route.fulfill({ json: { state: { horse: true, family: false, person: false, relatives: 0, total: 1 } } });
    if (path === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function noOverflow(page: Page) {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
  }
}

async function ownerToolsHidden(page: Page) {
  await expect(page.getByRole("link", { name: "Care" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edit horse/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Fill from public info/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Link to a racing horse/ })).toHaveCount(0);
  await expect(page.getByText("Share a horse update")).toHaveCount(0);
}

test("signed-in Classic Legacy uses the community profile when the flag is on", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockSignedIn(page, { flag: "on", kind: "classic" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  await expect(page.getByText("Unverified")).toBeVisible();
  await expect(page.getByText("Stayblz does not establish legal ownership.")).toBeVisible();
  await expect(page.locator(".cm-big-stats")).toContainText("Starts");
  await expect(page.locator(".cm-big-stats")).toContainText("4");
  await expect(page.locator(".cm-big-stats")).toContainText("1-1-1");
  await expect(page.locator(".cm-big-stats")).toContainText("25%");
  await expect(page.locator(".cm-big-stats")).toContainText("$48,200");
  await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Performance history" })).toBeVisible();
  await expect(page.locator(".cm-card-head").getByText("Last raced")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Race data" })).toBeVisible();
  await expect(page.getByText("Oaklawn Park")).toBeVisible();
  await expect(page.locator(".cm-table")).toContainText("$54,000");
  const earningsBox = await page.locator(".cm-table").getByText("$54,000").boundingBox();
  const tableBox = await page.locator(".cm-table").boundingBox();
  expect(earningsBox && tableBox && earningsBox.x + earningsBox.width <= tableBox.x + tableBox.width + 1).toBeTruthy();
  await expect(page.locator(".cm-table")).toContainText("—");
  await expect(page.locator(".cm-table")).not.toContainText("$80,000");
  await expect(page.getByRole("link", { name: "Chart" })).toBeVisible();
  await ownerToolsHidden(page);
  await expect(page.getByRole("heading", { name: "About Classic Legacy (KY)" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "About the sire" })).toBeVisible();
  await noOverflow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: `${ARTIFACTS}/community-horse-classic-desktop-light.png`, fullPage: true });
});

test("mobile dark Classic Legacy keeps the community profile", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockSignedIn(page, { flag: "on", kind: "classic", theme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  await ownerToolsHidden(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.locator(".cm-horse-page").evaluate((node) => { node.scrollTop = 0; });
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/community-horse-classic-mobile-dark.png` });
});

test("flag off and a boolean true flag keep the earlier signed-in preview", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockSignedIn(page, { kind: "classic" });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.locator(".ph-hero-card")).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toHaveCount(0);
  await page.screenshot({ path: `${ARTIFACTS}/community-horse-flag-off.png`, fullPage: true });

  await mockSignedIn(page, { flag: true, kind: "classic" });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.locator(".ph-hero-card")).toBeVisible();
  await expect(page.locator(".cm-big-stats")).toHaveCount(0);
});

test("signed-out visitors keep the public preview and join prompt", async ({ page }) => {
  await mockSignedIn(page, { flag: "on", kind: "classic", guest: true });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a free Stayblz account" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toHaveCount(0);
});

test("signed-in /h/ follows a community profilePath redirect", async ({ page }) => {
  await mockSignedIn(page, { flag: "on", kind: "classic", profilePath: "/community/horses/0e0c26eb-ead1-4e28-878e-c8bef6bc4c83" });
  await page.route("**/api/community/horses/**", (route) => route.fulfill({ status: 404, json: { error: "missing" } }));
  await page.goto(`/h/${CLASSIC}`);
  await expect(page).toHaveURL(/\/community\/horses\/0e0c26eb-ead1-4e28-878e-c8bef6bc4c83/);
});

for (const kind of ["thoroughbred", "harness", "upcoming", "historic"] as HorseKind[]) {
  test(`signed-in ${kind} horse shows the community profile`, async ({ page }) => {
    await mockSignedIn(page, { flag: "on", kind });
    const id = kind === "thoroughbred" ? THOROUGHBRED : kind === "harness" ? HARNESS : kind === "upcoming" ? UPCOMING : HISTORIC;
    const name = kind === "thoroughbred" ? "Plain Gallop" : kind === "harness" ? "Night Line" : kind === "upcoming" ? "First Ask" : "Old Record";
    await page.goto(`/h/${id}`);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page.locator(".cm-horse-hero")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Performance history" })).toBeVisible();
    await ownerToolsHidden(page);
    if (kind === "upcoming") {
      await expect(page.getByText("No finished races are on the public record")).toBeVisible();
      await expect(page.getByText("Oaklawn Park")).toBeVisible();
      await expect(page.locator(".cm-big-stats")).toContainText("—");
    }
    if (kind === "historic") await expect(page.locator(".cm-card-head").getByText("Last raced")).toBeVisible();
    if (kind === "harness") await expect(page.locator(".cm-horse-sub")).toContainText("Harness");
    await noOverflow(page);
  });
}

test("followed racing horse uses the community profile", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockSignedIn(page, { flag: "on" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/racing/horses/${racingId}`);
  await expect(page.getByRole("heading", { name: "Harbour Light (IRE)" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  const layoutCols = await page.locator(".ch-layout").evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(layoutCols.split(" ").length, layoutCols).toBe(1);
  await expect(page.locator(".cm-big-stats")).toContainText("$12,000");
  await expect(page.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await expect(page.locator(".cm-table")).toContainText("$7,200");
  await expect(page.locator(".cm-table")).toContainText("—");
  await ownerToolsHidden(page);
  await noOverflow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: `${ARTIFACTS}/community-horse-racing-desktop-light.png`, fullPage: true });
});

const LIVE_CLASSIC = ffId({
  code: "gallops",
  name: "Classic Legacy",
  breed: "",
  trainer: "",
  starts: null,
  wins: null,
  places: null,
  log: null,
});

async function mockLiveClassic(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((nextTheme) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", nextTheme);
  }, theme);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: "on" } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: LIVE_CLASSIC,
          name: "Classic Legacy",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          starts: 0,
          wins: 0,
          places: 0,
          shows: null,
          earnings: null,
          statsWindow: "none",
          code: "gallops",
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          statsWindow: "none",
          careerStats: null,
          races: [{ date: "2026-12-26", track: "Oaklawn Park", raceNumber: 7, status: "entered", trainer: "Cipriano Contreras" }],
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: { id: LIVE_CLASSIC, name: "Classic Legacy", source: "race_data", starts: 0, wins: 0, places: 0, statsWindow: "none", code: "gallops" },
      });
    }
    if (path === "/api/stayblz-data/formfav/horse") return route.fulfill({ status: 404, json: { error: "Not found." } });
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-26",
            track: "Oaklawn Park",
            raceNumber: 7,
            startTime: "2026-12-26T21:25:00.000Z",
            timezone: "America/Chicago",
            distance: "6 furlongs",
            surface: "dirt",
            runners: [{ name: "Classic Legacy", jockey: "J Rider", trainer: "Cipriano Contreras" }],
          },
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/public/stallions/by-name") {
      return route.fulfill({ json: { name: url.searchParams.get("name") ?? "", listed: false, stallion: null, matches: [] } });
    }
    if (path === "/api/public/stallions") return route.fulfill({ json: { stallions: [], total: 0, page: 0, more: false } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function shotLiveClassic(page: Page, name: string) {
  const horsePage = page.locator(".cm-horse-page");
  if (await horsePage.count()) {
    await horsePage.evaluate((node) => {
      node.scrollTop = 0;
    });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true });
  if (await horsePage.count()) {
    await page.locator(".cm-big-stats").scrollIntoViewIfNeeded();
    await horsePage.screenshot({ path: `${ARTIFACTS}/${name}-stats.png` });
    await page.locator(".ch-race-data").scrollIntoViewIfNeeded();
    await horsePage.screenshot({ path: `${ARTIFACTS}/${name}-race-data.png` });
    await horsePage.evaluate((node) => {
      node.scrollTop = 0;
    });
  }
}

async function assertLiveClassicFigures(page: Page) {
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  const stats = page.locator(".cm-big-stats");
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("—");
  await expect(stats.locator("div").filter({ hasText: "Record" }).locator("dd")).toHaveText("—");
  await expect(stats).not.toContainText("0----");
  await expect(stats).not.toContainText("0-—-—");
  await expect(page.getByText("In the money —")).toBeVisible();
  const raceData = page.locator(".ch-race-data");
  await expect(raceData.getByText("Post time")).toBeVisible();
  await expect(raceData).toContainText("3:25 PM CST");
  await expect(raceData).not.toContainText("2026-12-26T21:25:00.000Z");
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
}

test("live-like Classic Legacy formats post time and keeps missing career figures blank", async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir(ARTIFACTS, { recursive: true });
  await mockLiveClassic(page, "light");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/h/${LIVE_CLASSIC}`);
  await assertLiveClassicFigures(page);
  await noOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await shotLiveClassic(page, "classic-legacy-post-time-1280-light");

  await mockLiveClassic(page, "dark");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/h/${LIVE_CLASSIC}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await assertLiveClassicFigures(page);
  await shotLiveClassic(page, "classic-legacy-post-time-1280-dark");

  await mockLiveClassic(page, "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${LIVE_CLASSIC}`);
  await assertLiveClassicFigures(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shotLiveClassic(page, "classic-legacy-post-time-390-light");

  await mockLiveClassic(page, "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${LIVE_CLASSIC}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await assertLiveClassicFigures(page);
  await shotLiveClassic(page, "classic-legacy-post-time-390-dark");
});

const LIVE_CLASSIC_KY = ffId({
  code: "gallops",
  name: "Classic Legacy (KY)",
  breed: "",
  trainer: "Cipriano Contreras",
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  damSire: "",
  starts: null,
  wins: null,
  places: null,
  log: null,
});

const FORMFAV_CLASSIC = {
  name: "Classic Legacy",
  code: "gallops",
  countries: ["us"],
  starts: 0,
  wins: 0,
  places: 0,
  lastStart: null,
  nextEntry: {
    date: "2026-12-26",
    track: "Oaklawn Park",
    slug: "oaklawn-park",
    country: "us",
    code: "gallops",
    timezone: "America/Chicago",
    raceNumber: 7,
    startTime: "2026-12-26T21:26:00.000Z",
    claimingPrice: 35000,
    purse: "$60,000",
  },
  jockey: "Miguel Fernandez",
  trainer: "Cipriano Contreras",
  history: [
    {
      date: "2026-12-26",
      code: "gallops",
      timezone: "America/Chicago",
      track: "Oaklawn Park",
      slug: "oaklawn-park",
      country: "us",
      raceNumber: 7,
      raceName: null,
      distance: "1 1/16M",
      startTime: "2026-12-26T21:26:00.000Z",
      status: "pending",
      position: null,
      fieldSize: 13,
      scratched: false,
      jockey: "Miguel Fernandez",
      trainer: "Cipriano Contreras",
    },
  ],
};

async function mockEmptyHistoryClassic(
  page: Page,
  opts: { theme?: "light" | "dark"; formfav?: "entry" | "empty" | "missing"; requests?: string[] } = {},
) {
  const requests = opts.requests ?? [];
  await page.addInitScript((nextTheme) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", nextTheme);
  }, opts.theme ?? "light");
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    requests.push(`${path}${url.search}`);
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: "on" } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: LIVE_CLASSIC_KY,
          name: "Classic Legacy (KY)",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          starts: 0,
          wins: 0,
          places: 0,
          shows: null,
          earnings: null,
          statsWindow: "none",
          code: "gallops",
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({ json: { statsWindow: "none", careerStats: null, formfavCareer: null, races: [] } });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: { id: LIVE_CLASSIC_KY, name: "Classic Legacy (KY)", source: "race_data", starts: 0, wins: 0, places: 0, statsWindow: "none", code: "gallops" },
      });
    }
    if (path === "/api/stayblz-data/formfav/horse") {
      if (opts.formfav === "missing") return route.fulfill({ status: 404, json: { error: "Not found." } });
      if (opts.formfav === "empty") {
        return route.fulfill({ json: { name: "Classic Legacy", code: "gallops", starts: 0, wins: 0, places: 0, lastStart: null, nextEntry: null, history: [] } });
      }
      return route.fulfill({ json: FORMFAV_CLASSIC });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-26",
            track: "Oaklawn Park",
            raceNumber: 7,
            startTime: "2026-12-26T21:26:00.000Z",
            timezone: "America/Chicago",
            distance: "1 1/16 miles",
            surface: "dirt",
            runners: [{ name: "Classic Legacy", jockey: "Miguel Fernandez", trainer: "Cipriano Contreras" }],
          },
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/public/stallions/by-name") {
      return route.fulfill({ json: { name: url.searchParams.get("name") ?? "", listed: false, stallion: null, matches: [] } });
    }
    if (path === "/api/public/stallions") return route.fulfill({ json: { stallions: [], total: 0, page: 0, more: false } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  return requests;
}

async function assertBlankCareerStats(page: Page) {
  const stats = page.locator(".cm-big-stats");
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("—");
  await expect(stats.locator("div").filter({ hasText: "Record" }).locator("dd")).toHaveText("—");
  await expect(stats.locator("div").filter({ hasText: "Win rate" }).locator("dd")).toHaveText("—");
  await expect(stats.locator("div").filter({ hasText: "Earnings" }).locator("dd")).toHaveText("—");
  await expect(stats).not.toContainText("0----");
  await expect(stats).not.toContainText("0-—-—");
  await expect(page.getByText("In the money —")).toBeVisible();
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).not.toHaveText("0");
}

test("empty history still loads FormFav nextEntry for Classic Legacy (KY)", async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir(ARTIFACTS, { recursive: true });
  const requests: string[] = [];
  await mockEmptyHistoryClassic(page, { theme: "light", formfav: "entry", requests });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await assertBlankCareerStats(page);
  const raceData = page.locator(".ch-race-data");
  await expect(raceData.getByText("Oaklawn Park")).toBeVisible();
  await expect(raceData.getByText("Race 7")).toBeVisible();
  await expect(raceData.getByText("Post time")).toBeVisible();
  await expect(raceData).toContainText("3:26 PM CST");
  await expect(raceData).not.toContainText("2026-12-26T21:26:00.000Z");
  await expect(raceData).not.toContainText("No upcoming race entry is on file");
  expect(requests.some((row) => row.startsWith("/api/public/racing-horses/history?") && row.includes("Classic"))).toBe(true);
  expect(requests.some((row) => row.startsWith("/api/stayblz-data/formfav/horse?") && row.includes("Classic"))).toBe(true);
  await expect(page.locator(".cm-table")).toHaveCount(0);
  await expect(page.getByText("No finished races are on the public record")).toBeVisible();
  await noOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await shotLiveClassic(page, "classic-legacy-empty-history-1280-light");

  await mockEmptyHistoryClassic(page, { theme: "dark", formfav: "entry" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await assertBlankCareerStats(page);
  await expect(page.locator(".ch-race-data")).toContainText("3:26 PM CST");
  await shotLiveClassic(page, "classic-legacy-empty-history-1280-dark");

  await mockEmptyHistoryClassic(page, { theme: "light", formfav: "entry" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await assertBlankCareerStats(page);
  await expect(page.locator(".ch-race-data")).toContainText("3:26 PM CST");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shotLiveClassic(page, "classic-legacy-empty-history-390-light");

  await mockEmptyHistoryClassic(page, { theme: "dark", formfav: "entry" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await assertBlankCareerStats(page);
  await expect(page.locator(".ch-race-data")).toContainText("3:26 PM CST");
  await shotLiveClassic(page, "classic-legacy-empty-history-390-dark");

  await page.reload();
  await assertBlankCareerStats(page);
  await expect(page.locator(".ch-race-data")).toContainText("3:26 PM CST");
});

test("both history and FormFav empty keep the honest upcoming-entry miss", async ({ page }) => {
  await mockEmptyHistoryClassic(page, { formfav: "empty" });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await assertBlankCareerStats(page);
  await expect(page.getByText("No upcoming race entry is on file for Classic Legacy (KY).")).toBeVisible();
  await expect(page.locator(".ch-race-data").getByText("Post time")).toHaveCount(0);

  await mockEmptyHistoryClassic(page, { formfav: "missing" });
  await page.goto(`/h/${LIVE_CLASSIC_KY}`);
  await expect(page.getByText("No upcoming race entry is on file for Classic Legacy (KY).")).toBeVisible();
  await assertBlankCareerStats(page);
});

test("SPA search click keeps a slow FormFav race-card lookup alive through history refresh", async ({ page }) => {
  test.setTimeout(90_000);
  const aborted: string[] = [];
  const formfavHorse: string[] = [];
  page.on("requestfailed", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/stayblz-data/formfav/horse" || path === "/api/stayblz-data/formfav/race") aborted.push(`${path}${new URL(request.url()).search}`);
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/stayblz-data/formfav/horse") formfavHorse.push(url.search);
  });

  let historyCalls = 0;
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") {
      return route.fulfill({
        json: { horsePageHistory1223: true, communityHorseProfile1223: "on", searchUpcomingEntries1223: true },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/search/upcoming-entries") {
      return route.fulfill({
        json: {
          query: "classic legacy",
          total: 1,
          hasMore: false,
          results: [
            {
              horseName: "Classic Legacy (KY)",
              horseKey: "gallops|classic legacy",
              code: "gallops",
              sire: "Into Mischief",
              dam: "Distorted Legacy",
              trainer: "Cipriano Contreras",
              nextEntry: { track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, postPosition: 12 },
              when: "Entered",
              profilePath: "/h/gallops%7Cclassic%20legacy",
            },
          ],
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: LIVE_CLASSIC_KY,
          name: "Classic Legacy (KY)",
          source: "race_data",
          breed: "",
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          starts: null,
          wins: null,
          places: null,
          statsWindow: "none",
          code: "gallops",
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      historyCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 250));
      return route.fulfill({
        json: {
          statsWindow: "none",
          careerStats: null,
          formfavCareer: null,
          races: [],
          historyRefreshing: historyCalls < 3,
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: { id: LIVE_CLASSIC_KY, name: "Classic Legacy (KY)", source: "race_data", starts: 0, wins: 0, places: 0, statsWindow: "none", code: "gallops" },
      });
    }
    if (path === "/api/stayblz-data/formfav/horse") {
      await new Promise((resolve) => setTimeout(resolve, 6_000));
      if (url.searchParams.get("name") === "Classic Legacy (KY)") {
        return route.fulfill({ status: 404, json: { error: "Not found." } });
      }
      return route.fulfill({ json: FORMFAV_CLASSIC });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-26",
            track: "Oaklawn Park",
            raceNumber: 7,
            startTime: "2026-12-26T21:26:00.000Z",
            timezone: "America/Chicago",
            distance: "1 1/16 miles",
            surface: "dirt",
            purse: 60000,
            claimingPrice: 35000,
            runners: [
              {
                name: "Classic Legacy",
                jockey: "Miguel Fernandez",
                trainer: "Cipriano Contreras",
                sire: "Into Mischief",
                dam: "Distorted Legacy",
                damSire: "Distorted Humor",
              },
            ],
          },
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/public/stallions/by-name") {
      return route.fulfill({ json: { name: url.searchParams.get("name") ?? "", listed: false, stallion: null, matches: [] } });
    }
    if (path === "/api/public/stallions") return route.fulfill({ json: { stallions: [], total: 0, page: 0, more: false } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path.includes("/formfav/") || path.includes("/older")) {
      return route.fulfill({ json: { records: [], horses: [], total: 0, offset: 0, limit: 20, building: false } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("classic legacy");
  const row = page.getByRole("option", { name: /Classic Legacy \(KY\)/ });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(/\/h\/ff_/);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();

  const raceData = page.locator(".ch-race-data");
  await expect(raceData).toBeVisible();
  await expect(raceData.getByRole("status")).toHaveText("Loading race data…");
  await expect(raceData).not.toContainText("No upcoming race entry is on file");
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/classic-legacy-race-loading-1280-light.png`, fullPage: true });
  await expect.poll(() => historyCalls, { timeout: 10_000 }).toBeGreaterThan(1);
  await expect(raceData).not.toContainText("No upcoming race entry is on file");
  expect(aborted, aborted.join("\n")).toEqual([]);

  await expect(raceData.getByText("Oaklawn Park")).toBeVisible({ timeout: 15_000 });
  await expect(raceData.getByText("Race 7")).toBeVisible();
  await expect(raceData).toContainText("3:26 PM CST");
  await expect(page.locator(".cm-facts").getByText("Thoroughbred")).toBeVisible();
  await expect(page.locator(".cm-facts").getByText("Distorted Humor")).toBeVisible();
  await expect(raceData).not.toContainText("No upcoming race entry is on file");
  expect(aborted, aborted.join("\n")).toEqual([]);
  expect(formfavHorse.length).toBeGreaterThan(0);
  expect(historyCalls).toBeGreaterThan(1);
  await page.screenshot({ path: `${ARTIFACTS}/classic-legacy-race-loaded-1280-light.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await raceData.scrollIntoViewIfNeeded();
  await expect(raceData.getByText("Oaklawn Park")).toBeVisible();
  await raceData.screenshot({ path: `${ARTIFACTS}/classic-legacy-race-loaded-390-light.png` });
});
