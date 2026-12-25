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
      const name = kind === "trainer" ? "Agostino Abbatiello" : "Mychel Sanchez";
      return json({
        building: false,
        updatedAt: new Date().toISOString(),
        coverage: { from: "2026-11-24", to: "2026-12-26" },
        records: [{ kind, name, rides: 4, wins: 1, places: 2, winRate: 0.25, upcoming: 0, tracks: 2, lastRide: "2026-12-20" }],
        nextOffset: null,
        total: 1,
      });
    }
    if (path.includes("/api/stayblz-data/formfav/jockey/")) {
      return json({
        kind: "jockey",
        name: "Mychel Sanchez",
        raceCode: "R",
        totalStarts: 6,
        totalWins: 1,
        winRate: 0.16,
        placeRate: 0.5,
        ambiguous: false,
        bestCondition: null,
        worstCondition: null,
        tracks: [
          { venue: "laurel-park", totalStarts: 2, wins: 0, places: 1, winRate: 0, placeRate: 0.5 },
          { venue: "parx", totalStarts: 1, wins: 0, places: 0, winRate: 0, placeRate: 0 },
          { venue: "Parx", totalStarts: 3, wins: 1, places: 2, winRate: 0.33, placeRate: 0.67 },
        ],
        conditions: [],
      });
    }
    if (path.includes("/api/stayblz-data/formfav/trainer/")) {
      return json({
        kind: "trainer",
        name: "Agostino Abbatiello",
        raceCode: "H",
        totalStarts: 6,
        totalWins: 1,
        winRate: 0.16,
        placeRate: 0.3,
        ambiguous: false,
        bestCondition: null,
        worstCondition: null,
        tracks: [{ venue: "yonkers", totalStarts: 6, wins: 1, places: 2, winRate: 0.16, placeRate: 0.33 }],
        conditions: [],
      });
    }
    return json({});
  });
}

test("jockey career by track shows display names and merges slug duplicates", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?tab=stats");
  await page.getByRole("button", { name: /Mychel Sanchez/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Career by track" })).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "Laurel Park" })).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "Parx" })).toBeVisible();
  await expect(dialog.getByText("laurel-park")).toHaveCount(0);
  await expect(dialog.getByText("parx", { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("cell", { name: "Parx" })).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/career-track-names-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/career-track-names-390.png`, fullPage: true, animations: "disabled" });
});

test("trainer career by track turns a slug into a display name", async ({ page }) => {
  await mock(page);
  await page.goto("/stayblz-data?tab=stats&kind=trainer");
  await page.getByRole("button", { name: /Agostino Abbatiello/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("cell", { name: "Yonkers" })).toBeVisible();
  await expect(dialog.getByText("yonkers", { exact: true })).toHaveCount(0);
});
