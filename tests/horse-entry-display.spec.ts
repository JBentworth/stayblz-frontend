import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const CLASSIC =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDbGFzc2ljIExlZ2FjeSIsInRyYWluZXIiOiJDaXByaWFubyBDb250cmVyYXMifQ";
const HARNESS =
  "ff_eyJjb2RlIjoiaGFybmVzcyIsIm5hbWUiOiJOaWdodCBIYXJuZXNzIiwiYnJlZWQiOiJIYXJuZXNzIn0";
const DB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const classicHistory = {
  code: "gallops",
  name: "Classic Legacy",
  sex: null,
  foalYear: null,
  upcoming: {
    status: "Entered",
    date: "2026-12-26",
    track: "Oaklawn Park",
    raceNumber: 7,
    distance: null,
    surface: null,
    jockey: null,
    trainer: "Cipriano Contreras",
  },
  races: [
    {
      date: "2026-12-26",
      track: "Oaklawn Park",
      raceNumber: 7,
      status: "entered",
      distance: null,
      surface: null,
      raceClass: null,
      purse: null,
      claimingPrice: null,
      fieldSize: null,
      jockey: null,
      odds: null,
      morningLine: null,
      weight: null,
      trainer: "Cipriano Contreras",
    },
  ],
};

const classicCard = {
  form: {
    date: "2026-12-26",
    track: "Oaklawn Park",
    raceNumber: 7,
    distance: "6 furlongs",
    surface: "dirt",
    raceClass: "Maiden",
    startTime: "2026-12-26T21:00:00Z",
    prizeMoney: "$100,000",
    numberOfRunners: 8,
    claimingPrice: 50000,
    runners: [
      {
        name: "Classic Legacy",
        jockey: "R Rafael",
        trainer: "Cipriano Contreras",
        sire: "Into Mischief",
        dam: "Distorted Legacy",
        damSire: "Distorted Humor",
        sex: "colt",
        age: 3,
        foalYear: 2023,
        mlOdds: "5-2",
        weight: 122,
      },
    ],
  },
};

async function mockHorse(
  page: Page,
  opts: {
    id: string;
    name: string;
    code: "gallops" | "harness";
    history: unknown;
    card: unknown;
    signedIn?: boolean;
    followDelayMs?: number;
    following?: boolean;
  },
) {
  if (opts.signedIn) await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      if (!opts.signedIn) return route.fulfill({ status: 401, json: { error: "Sign in" } });
      return route.fulfill({
        json: {
          user: {
            id: "member",
            displayName: "Racing Member",
            role: "member",
            passwordSetupRequired: false,
          },
        },
      });
    }
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, searchUpcomingEntries1223: true } });
    if (path === `/api/public/horses/${opts.id}/share` || path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: {
          id: opts.id,
          name: opts.name,
          source: "race_data",
          trainer: opts.name === "Classic Legacy" ? "Cipriano Contreras" : "",
          sire: opts.name === "Classic Legacy" ? "Into Mischief" : "",
          dam: opts.name === "Classic Legacy" ? "Distorted Legacy" : "",
          code: opts.code,
          raceData: true,
        },
      });
    }
    if (path === "/api/public/racing-horses/history") return route.fulfill({ json: opts.history });
    if (path === "/api/stayblz-data/formfav/race") return route.fulfill({ json: opts.card });
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/search/catalog") return route.fulfill({ json: { results: [] } });
    if (path === "/api/my-racing/virtual/state") {
      if (opts.followDelayMs) await new Promise((resolve) => setTimeout(resolve, opts.followDelayMs));
      return route.fulfill({ json: { added: !!opts.following, id: opts.following ? "vh1" : null } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function noOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
}

async function shot(page: Page, name: string) {
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}`, fullPage: true });
}

test("Classic Legacy entered row fills blank history fields from the race card", async ({ page }) => {
  await mockHorse(page, { id: CLASSIC, name: "Classic Legacy", code: "gallops", history: classicHistory, card: classicCard });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("Colt").first()).toBeVisible();
  await expect(page.getByText("Dam sire Distorted Humor")).toBeVisible();
  await expect(page.getByText("Entered", { exact: true })).toBeVisible();
  await expect(page.getByText("Distance 6 furlongs")).toBeVisible();
  await expect(page.getByText("Dirt")).toBeVisible();
  await expect(page.getByText("Maiden")).toBeVisible();
  await expect(page.getByText("Jockey R Rafael")).toBeVisible();
  await expect(page.getByText("Purse $100,000")).toBeVisible();
  await expect(page.getByText("Claim $50,000")).toBeVisible();
  await expect(page.getByText("Field 8")).toBeVisible();
  await expect(page.getByText("ML 5-2")).toBeVisible();
  await expect(page.getByText("Weight 122")).toBeVisible();
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    for (const width of [390, 768, 1280, 1440]) {
      await noOverflow(page, width);
    }
    if (theme === "light") await shot(page, "classic-legacy-horse-1280.png");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, `classic-legacy-horse-390-${theme}.png`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await shot(page, `classic-legacy-horse-1280-${theme}.png`);
  }
});

test("a harness horse and a race-data database id use the same entered-row merge", async ({ page }) => {
  await mockHorse(page, {
    id: HARNESS,
    name: "Night Harness",
    code: "harness",
    history: {
      code: "harness",
      name: "Night Harness",
      races: [{ date: "2026-12-27", track: "Meadowlands", raceNumber: 4, status: "entered", distance: null, jockey: null, surface: null }],
    },
    card: {
      form: {
        date: "2026-12-27",
        track: "Meadowlands",
        raceNumber: 4,
        distance: "1 mile",
        surface: "dirt",
        raceClass: " conditioned",
        prizeMoney: "$40,000",
        numberOfRunners: 7,
        runners: [{ name: "Night Harness", jockey: "Y Gingras", mlOdds: "3-1", sex: "gelding", age: 5, damSire: "Somebeachsomewhere" }],
      },
    },
  });
  await page.goto(`/h/${HARNESS}`);
  await expect(page.getByRole("heading", { name: "Night Harness" })).toBeVisible();
  await expect(page.getByText("Jockey Y Gingras")).toBeVisible();
  await expect(page.getByText("Distance 1 mile")).toBeVisible();
  await expect(page.getByText("Dam sire Somebeachsomewhere")).toBeVisible();

  await mockHorse(page, {
    id: DB_ID,
    name: "Classic Legacy",
    code: "gallops",
    history: classicHistory,
    card: classicCard,
  });
  await page.goto(`/h/${DB_ID}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("Jockey R Rafael")).toBeVisible();
  await expect(page.getByText("Distance 6 furlongs")).toBeVisible();
});

test("hero Follow stays pending until the follow check settles", async ({ page }) => {
  await mockHorse(page, {
    id: CLASSIC,
    name: "Classic Legacy",
    code: "gallops",
    history: classicHistory,
    card: classicCard,
    signedIn: true,
    followDelayMs: 800,
    following: true,
  });
  await page.goto(`/h/${CLASSIC}`);
  const pending = page.locator(".ph-actions").getByRole("button", { name: "Checking follow status" });
  await expect(pending).toBeVisible();
  await expect(pending).toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  const box = await pending.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Following", exact: true })).toBeVisible();
});

async function mockSearch(page: Page, delayEntries = 0, delayFollow = 0) {
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return route.fulfill({ json: { searchUpcomingEntries1223: true, horsePageHistory1223: true } });
    }
    if (path === "/api/search/upcoming-entries") {
      if (delayEntries) await new Promise((resolve) => setTimeout(resolve, delayEntries));
      return route.fulfill({
        json: {
          results: [
            {
              horseName: "Classic Legacy",
              code: "gallops",
              sire: "Into Mischief",
              dam: "Distorted Legacy",
              trainer: "Cipriano Contreras",
              nextEntry: { track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, postPosition: 7 },
              when: "Entered",
            },
          ],
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") {
      if (delayFollow) await new Promise((resolve) => setTimeout(resolve, delayFollow));
      return route.fulfill({ json: { added: true, id: "vh1" } });
    }
    if (path.includes("/formfav/") || path.includes("/older") || path.includes("/horses")) {
      return route.fulfill({ json: { records: [], horses: [], total: 0, offset: 0, limit: 20, building: false, coverage: { from: "2026-11-24", to: "2026-12-25" } } });
    }
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("horses tab does not flash a false no-match while search is in flight", async ({ page }) => {
  await mockSearch(page, 800, 0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?tab=horses&q=Classic%20Legacy");
  await expect(page.getByText("No horses match")).toHaveCount(0);
  await expect(page.getByText("No older US or Canada horse called")).toHaveCount(0);
  await expect(page.getByText("Searching race entries…")).toBeVisible();
  await expect(page.getByText("No horses match")).toHaveCount(0);
  await expect(page.getByRole("article").filter({ hasText: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("No horses match")).toHaveCount(0);
  await expect(page.getByText('No older US or Canada horse called "Classic Legacy".')).toHaveCount(0);
});

test("search and horses-tab Follow pills stay pending until follow state settles", async ({ page }) => {
  await mockSearch(page, 0, 800);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data?tab=horses&q=Classic%20Legacy");
  const card = page.getByRole("article").filter({ hasText: "Classic Legacy" });
  await expect(card).toBeVisible();
  const pending = card.getByRole("button", { name: "Checking follow status" });
  await expect(pending).toBeVisible();
  await expect(card.getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  const box = await pending.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  await expect(card.getByRole("button", { name: "Following", exact: true })).toBeVisible();
  await noOverflow(page, 390);
});
