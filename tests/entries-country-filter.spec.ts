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

async function mock(page: Page, date: string) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      // Live currently answers 200 for countries=ca and still includes US tracks.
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
    return json({});
  });
}

test("entries country=ca hides US tracks even when the meetings reply still includes them", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  const date = "2026-12-24";
  await mock(page, date);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/stayblz-data?country=ca&from=${date}&to=${date}`);
  await expect(page.getByText("Woodbine", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Parx Racing")).toHaveCount(0);
  await expect(page.getByText("Gulfstream Park")).toHaveCount(0);
  await expect(page.getByText("Tampa Bay Downs")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/entries-country-filter-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/entries-country-filter-390.png`, fullPage: true, animations: "disabled" });
});

test("entries country=ca shows an empty state when no Canadian meetings remain", async ({ page }) => {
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
          { date, raceCode: "gallops", timezone: "America/New_York", track: "Parx Racing", slug: "parx-racing", country: "us", abandoned: false, races: [race(date, "Parx Claiming")] },
        ],
      });
    }
    return json({});
  });
  await page.goto(`/stayblz-data?country=ca&from=${date}&to=${date}`);
  await expect(page.getByRole("heading", { name: "No meetings on these days" })).toBeVisible();
  await expect(page.getByText("Parx Racing")).toHaveCount(0);
});
