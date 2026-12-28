import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const race = (date: string, name: string) => ({
  number: 1,
  name,
  distance: "6f",
  raceClass: "MCL",
  abandoned: false,
  startTime: `${date}T18:00:00Z`,
  timezone: "America/New_York",
  runners: 8,
});

async function mock(page: Page, date: string, theme: "light" | "dark" = "light", archive = false) {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json(archive ? { resultsArchive: true } : {});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      // Defend against mixed replies that still include Canadian tracks.
      return json({
        from: date,
        to: date,
        partial: false,
        meetings: [
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [race(date, "Woodbine Maiden")] },
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Parx Racing", slug: "parx-racing", country: "us", abandoned: false, races: [race(date, "Parx Claiming")] },
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Gulfstream Park", slug: "gulfstream-park", country: "us", abandoned: false, races: [race(date, "Gulfstream Allowance")] },
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Tampa Bay Downs", slug: "tampa-bay-downs", country: "USA", abandoned: false, races: [race(date, "Tampa Bay Maiden")] },
        ],
      });
    }
    if (path.startsWith("/api/stayblz-data/results/") && path !== "/api/stayblz-data/results/search") {
      const slug = decodeURIComponent(path.split("/").pop() ?? "");
      if (slug === "woodbine") return json({ date, track: "Woodbine", slug, code: "TB", country: "ca", breed: "thoroughbred", raceCode: "gallops", raceCount: 1, winners: [], races: [] });
      return json({ date, track: "Parx Racing", slug: "parx-racing", code: "TB", country: "us", breed: "thoroughbred", raceCode: "gallops", raceCount: 1, winners: [], races: [] });
    }
    if (path === "/api/stayblz-data/results") {
      return json({
        from: date,
        to: date,
        days: [
          {
            date,
            trackCount: 2,
            raceCount: 2,
            tracks: [
              { track: "Woodbine", slug: "woodbine", code: "TB", country: "ca", breed: "thoroughbred", raceCode: "gallops", raceCount: 1, winners: [], races: [] },
              { track: "Parx Racing", slug: "parx-racing", code: "TB", country: "us", breed: "thoroughbred", raceCode: "gallops", raceCount: 1, winners: [], races: [] },
            ],
          },
        ],
      });
    }
    return json({});
  });
}

test("entries hide Canadian tracks even when the meetings reply still includes them", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  const date = "2026-12-24";
  await mock(page, date);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/stayblz-data?country=ca&from=${date}&to=${date}`);
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
  await expect(page.getByText("Gulfstream Park").first()).toBeVisible();
  await expect(page.getByText("Tampa Bay Downs").first()).toBeVisible();
  await expect(page.getByText("Woodbine", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Country" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Canada", exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/entries-us-only-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/entries-us-only-390.png`, fullPage: true, animations: "disabled" });
});

test("entries show an empty state when only Canadian meetings remain", async ({ page }) => {
  const date = "2026-12-24";
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return json({
        from: date,
        to: date,
        partial: false,
        meetings: [
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [race(date, "Woodbine Maiden")] },
        ],
      });
    }
    return json({});
  });
  await page.goto(`/stayblz-data?from=${date}&to=${date}`);
  await expect(page.getByRole("heading", { name: "No meetings on these days" })).toBeVisible();
  await expect(page.getByText("Woodbine")).toHaveCount(0);
});

test("results hide Canadian tracks from a mixed archive reply", async ({ page }) => {
  const date = "2026-12-24";
  await mock(page, date);
  await page.route("**/api/features", (route) => route.fulfill({ json: { resultsArchive: true } }));
  await page.goto("/stayblz-data?view=results");
  await expect(page.getByRole("button", { name: /Parx Racing/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Woodbine/ })).toHaveCount(0);
});

test("US-only Entries, Results, and track views at phone, tablet, and desktop widths", async ({ page }) => {
  test.setTimeout(120_000);
  await mkdir(SHOTS, { recursive: true });
  const date = "2026-12-24";
  for (const theme of ["light", "dark"] as const) {
    await mock(page, date, theme, true);
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/stayblz-data?from=${date}&to=${date}`);
      await expect(page.getByText("Parx Racing").first()).toBeVisible();
      await expect(page.getByText("Woodbine", { exact: true })).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/entries-us-only-${theme}-${width}.png`, fullPage: true, animations: "disabled" });

      await page.goto("/stayblz-data?view=results");
      await expect(page.getByRole("button", { name: /Parx Racing/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Woodbine/ })).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/results-us-only-${theme}-${width}.png`, fullPage: true, animations: "disabled" });

      await page.getByRole("button", { name: /Parx Racing/ }).click();
      await expect(page.getByRole("heading", { name: "Parx Racing" })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/results-track-us-only-${theme}-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
});
