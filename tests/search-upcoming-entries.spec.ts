import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { mockWorkspace } from "./workspace-fixture";

const classic = {
  horseName: "Classic Legacy (KY)",
  horseKey: "gallops|classic legacy",
  code: "gallops",
  sex: null,
  foalYear: null,
  age: 0,
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  trainer: "Cipriano Contreras",
  nextEntry: {
    track: "Oaklawn Park",
    raceDate: "2026-12-26",
    raceNumber: 7,
    postPosition: 7,
    finishPosition: null,
    trainer: "Cipriano Contreras",
  },
  lastRace: null,
  when: "Entered",
  isFollowed: false,
  profilePath: "/h/gallops%7Cclassic%20legacy",
  historyPath: "/api/public/racing-horses/history?code=gallops&name=Classic%20Legacy",
  follow: { source: "formfav", formfavName: "Classic Legacy", formfavCode: "gallops" },
};

async function mock(page: Page, flagOn: boolean, entries: unknown = { query: "Classic Legacy", limit: 8, offset: 0, total: 1, hasMore: false, results: [classic] }) {
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { searchUpcomingEntries1223: flagOn, horsePageHistory1223: true } });
    if (path === "/api/search/upcoming-entries") {
      return route.fulfill({ json: entries });
    }
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [], limit: 50 } });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/my-racing/virtual" && route.request().method() === "POST") {
      return route.fulfill({ json: { horse: { id: "vh1", name: "Classic Legacy" } } });
    }
    if (path === "/api/alerts/events") return route.fulfill({ json: { ok: true } });
    if (path.includes("/formfav/") || path.includes("/older")) {
      return route.fulfill({
        json: {
          records: [],
          horses: [],
          total: 0,
          offset: 0,
          limit: 20,
          building: false,
          coverage: { from: "2026-11-24", to: "2026-12-25" },
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: path.split("/")[4],
          name: "Classic Legacy",
          source: "race_data",
          sex: "colt",
          age: 3,
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          code: "gallops",
        },
      });
    }
    if (path.endsWith("/claim-value")) {
      return route.fulfill({ json: { stored: true, sex: "colt", sexLine: "Colt", sire: "Into Mischief", dam: "Distorted Legacy" } });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          code: "gallops",
          name: "Classic Legacy",
          sex: "colt",
          upcoming: { status: "Entered", date: "2026-12-26", track: "Oaklawn Park", raceNumber: 7, trainer: "Cipriano Contreras" },
          races: [],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

async function openSearch(page: Page) {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("classic legacy");
  await expect(page.getByRole("option", { name: /Classic Legacy/ })).toBeVisible();
}

test("flag off leaves upcoming entry search out of the header", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("classic legacy");
  await expect(page.getByText("Oaklawn Park · Sat Dec 26")).toHaveCount(0);
});

for (const width of [390, 768, 1280, 1440]) {
  test(`upcoming entry search fits at ${width}`, async ({ page }) => {
    await mock(page, true);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await openSearch(page);
    const row = page.getByRole("option", { name: /Classic Legacy/ });
    await expect(row).toContainText("Oaklawn Park · Sat Dec 26 · Race 7 · Post 7");
    await expect(row).toContainText("Into Mischief × Distorted Legacy");
    await expect(row.getByText("Entered", { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "Follow" })).toBeVisible();
    await expect(page.getByText("See all race entries")).toBeVisible();
    await expect(page.getByText("Opens Entries & Results → Horses")).toBeVisible();
    await expect(page.getByText("Search all race horses")).toHaveCount(0);
    await expect(page.getByText("Opens the Members directory")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const box = await row.boundingBox();
    expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 1);
    const follow = await row.getByRole("button", { name: "Follow" }).boundingBox();
    expect(follow?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(follow?.width ?? 0).toBeGreaterThanOrEqual(44);
    if (width === 390) {
      await mkdir("/opt/cursor/artifacts", { recursive: true });
      await page.screenshot({ path: "/opt/cursor/artifacts/search-classic-legacy-390.png" });
      await row.screenshot({ path: "/opt/cursor/artifacts/search-follow-row-390.png" });
    }
    if (width === 1440) {
      await mkdir("/opt/cursor/artifacts", { recursive: true });
      await page.screenshot({ path: "/opt/cursor/artifacts/search-classic-legacy-1440.png" });
    }
  });
}

test("follow from a search row and open the in-app horse page", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSearch(page);
  const row = page.getByRole("option", { name: /Classic Legacy/ });
  await row.getByRole("button", { name: "Follow" }).click();
  await expect(row.getByRole("button", { name: "Following" })).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(/\/h\/gallops(?:%7C|\|)classic(?:%20|\+)legacy/i);
  await expect(page.getByText("Classic Legacy").first()).toBeVisible();
});

test("see all results opens the race horse search with the entry", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSearch(page);
  await page.getByText("See all race entries").click();
  await expect(page).toHaveURL(/tab=horses/);
  await expect(page).toHaveURL(/q=classic(\+|%20)legacy/i);
  await expect(page.getByRole("button", { name: /Classic Legacy/ })).toBeVisible();
  await expect(page.getByText("Oaklawn Park · Sat Dec 26 · Race 7 · Post 7")).toBeVisible();
  await expect(page.getByText("Into Mischief × Distorted Legacy")).toBeVisible();
  await expect(page.getByText("Trainer Cipriano Contreras")).toBeVisible();
  await expect(page.getByText("No horses match")).toHaveCount(0);
  await expect(page.getByText('No older US or Canada horse called "classic legacy".')).toHaveCount(0);
  await expect(page.getByText(/Sat, Dec 26/)).toBeVisible();
});

test("Enter keeps the query on the horses search", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openSearch(page);
  await page.getByRole("combobox", { name: "Search members, horses and racing records" }).press("Enter");
  await expect(page).toHaveURL(/\/stayblz-data\?tab=horses&q=classic(\+|%20)legacy/i);
  await expect(page.getByRole("button", { name: /Classic Legacy/ })).toBeVisible();
});

test("horses page card opens the profile and keeps Follow independent", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?tab=horses&q=Classic%20Legacy");
  const card = page.getByRole("article").filter({ hasText: "Classic Legacy" });
  await expect(card).toBeVisible();
  await expect(card.getByText("Entered", { exact: true })).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/horses-classic-legacy-1280.png" });
  const follow = card.getByRole("button", { name: "Follow" });
  const box = await follow.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  await follow.click();
  await expect(card.getByRole("button", { name: "Following" })).toBeVisible();
  await expect(page).toHaveURL(/tab=horses/);
  await card.getByRole("button", { name: /Classic Legacy/ }).click();
  await expect(page).toHaveURL(/\/h\/gallops(?:%7C|\|)classic(?:%20|\+)legacy/i);
});

test("Chiringo stays in Race entries when the 30-day race horse row matches", async ({ page }) => {
  const chiringo = {
    horseName: "Chiringo",
    code: "gallops",
    sire: "Bolt d'Oro",
    dam: "Street Love",
    trainer: "Genaro Garcia",
    nextEntry: { track: "Oaklawn Park", raceDate: "2026-12-27", raceNumber: 5, postPosition: 14 },
    lastRace: { track: "oaklawn-park", raceDate: "2026-12-18", raceNumber: 10, finishPosition: 3 },
    when: "Entered",
    profilePath: "/h/gallops%7Cchiringo",
    follow: { formfavName: "Chiringo", formfavCode: "gallops" },
  };
  await mock(page, true, { query: "Chiringo", partial: true, total: 1, hasMore: false, results: [chiringo] });
  await page.route("**/api/stayblz-data/formfav/horses**", (route) =>
    route.fulfill({
      json: {
        records: [{ name: "Chiringo", code: "gallops", countries: ["us"], starts: 2, wins: 0, places: 1 }],
        total: 1,
        offset: 0,
        limit: 20,
        building: false,
        coverage: { from: "2026-11-24", to: "2026-12-25" },
      },
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("Chiringo");
  const row = page.getByRole("option", { name: /Chiringo/ });
  await expect(page.getByRole("group", { name: "Race entries" })).toBeVisible();
  await expect(row).toContainText("Oaklawn Park · Sun Dec 27 · Race 5 · Post 14");
  await expect(row).toContainText("Last ran Oaklawn Park · Dec 18, 2026 · Finished 3rd");
  await expect(row.getByRole("button", { name: "Follow" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Race horses, US and Canada" })).toHaveCount(0);
  const name = row.locator("strong").first();
  const clipped = await name.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/search-chiringo-390.png" });
});

test("horses page stays honest while entries load and in dark mode", async ({ page }) => {
  await mock(page, true);
  await page.route("**/api/search/upcoming-entries**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    return route.fulfill({ json: { query: "Classic Legacy", total: 1, hasMore: false, results: [classic] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data?tab=horses&q=Classic%20Legacy");
  await expect(page.getByText("Searching race entries…")).toBeVisible();
  await expect(page.getByText("No horses match")).toHaveCount(0);
  const card = page.getByRole("article").filter({ hasText: "Classic Legacy" });
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  const post = page.getByText("Oaklawn Park · Sat Dec 26 · Race 7 · Post 7");
  await expect(post).toBeVisible();
  const postBox = await post.boundingBox();
  const tab = page.locator(".gx-tabbar");
  const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
  const tabBox = (await tab.count()) ? await tab.boundingBox() : null;
  const askBox = (await ask.count()) ? await ask.boundingBox() : null;
  if (postBox && tabBox) expect(postBox.y + postBox.height).toBeLessThanOrEqual(tabBox.y + 1);
  if (postBox && askBox) {
    const overlaps = postBox.x < askBox.x + askBox.width && postBox.x + postBox.width > askBox.x && postBox.y < askBox.y + askBox.height && postBox.y + postBox.height > askBox.y;
    expect(overlaps).toBe(false);
  }
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/horses-classic-legacy-390.png" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: "/opt/cursor/artifacts/horses-classic-legacy-390-dark.png" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
