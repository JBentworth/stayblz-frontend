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

async function mock(page: Page) {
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
    if (path === "/api/stayblz-data/formfav/people") {
      const kind = url.searchParams.get("kind") === "trainer" ? "trainer" : "jockey";
      const records =
        kind === "trainer"
          ? [{ kind, name: "Agostino Abbatiello", rides: 4, wins: 1, places: 2, winRate: 0.25, upcoming: 0, tracks: 1, lastRide: "2026-12-20" }]
          : [
              { kind, name: "Mychel Sanchez", rides: 8, wins: 2, places: 3, winRate: 0.25, upcoming: 0, tracks: 2, lastRide: "2026-12-20" },
              { kind, name: "To Announced", rides: 1, wins: 0, places: 0, winRate: 0, upcoming: 1, tracks: 1, lastRide: null },
              { kind, name: "Oscar Andrade Jr", rides: 3, wins: 1, places: 1, winRate: 0.33, upcoming: 0, tracks: 1, lastRide: "2026-12-18" },
              { kind, name: "Oscar Andrade, Jr.", rides: 2, wins: 0, places: 1, winRate: 0, upcoming: 0, tracks: 1, lastRide: "2026-12-19" },
            ];
      return json({
        building: false,
        updatedAt: new Date().toISOString(),
        coverage: { from: "2026-11-24", to: "2026-12-26" },
        records,
        nextOffset: null,
        total: records.length,
      });
    }
    if (path.includes("/api/stayblz-data/formfav/jockey/")) {
      return json({
        kind: "jockey",
        name: decodeURIComponent(path.split("/").pop()!),
        raceCode: "R",
        totalStarts: 6,
        totalWins: 1,
        winRate: 0.16,
        placeRate: 0.5,
        ambiguous: false,
        bestCondition: null,
        worstCondition: null,
        tracks: [],
        conditions: [],
        history: { name: "Mychel Sanchez", rides: 69, wins: 8, places: 14, tracks: 6, firstRide: "2026-01-01", lastRide: "2026-12-20" },
      });
    }
    if (path.includes("/api/stayblz-data/formfav/trainer/")) {
      return json({
        kind: "trainer",
        name: "Agostino Abbatiello",
        raceCode: "H",
        totalStarts: 1,
        totalWins: 0,
        winRate: 0,
        placeRate: 0,
        ambiguous: false,
        bestCondition: null,
        worstCondition: null,
        tracks: [],
        conditions: [],
        history: { name: "Agostino Abbatiello", rides: 6, wins: 1, places: 2, tracks: 1, firstRide: "2026-01-01", lastRide: "2026-12-20" },
      });
    }
    return json({});
  });
}

test("stats jockeys label counts, hide placeholders, and merge Jr names", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?tab=stats");
  await expect(page.getByText("To Announced")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Oscar Andrade/ })).toHaveCount(1);
  await expect(page.getByText("Last 30 days: 8 rides")).toBeVisible();
  await page.getByRole("button", { name: /Mychel Sanchez/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("FormFav career: 6 starts")).toBeVisible();
  await expect(dialog.getByText("Stayblz history rides")).toBeVisible();
  await expect(dialog.getByText("69")).toBeVisible();
  await expect(dialog.getByText("Last 30 days rides")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/person-stats-labels-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/person-stats-labels-390.png`, fullPage: true, animations: "disabled" });
});

test("trainer modal pluralizes one start and labels last-30-day runners", async ({ page }) => {
  await mock(page);
  await page.goto("/stayblz-data?tab=stats&kind=trainer");
  await expect(page.getByText("Last 30 days: 4 runners")).toBeVisible();
  await page.getByRole("button", { name: /Agostino Abbatiello/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("FormFav career: 1 start")).toBeVisible();
  await expect(dialog.getByText("1 starts")).toHaveCount(0);
  await expect(dialog.getByText("Last 30 days runners")).toBeVisible();
  await expect(dialog.getByText("Stayblz history runners")).toBeVisible();
});
