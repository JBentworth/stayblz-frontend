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

async function mock(page: Page, hang: boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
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
      return json({
        building: false,
        updatedAt: new Date().toISOString(),
        coverage: { from: "2026-11-24", to: "2026-12-26" },
        records: [{ kind: "jockey", name: "Fraser Aebly", rides: 6, wins: 1, places: 2, winRate: 0.16, upcoming: 0, tracks: 2, lastRide: "2026-12-20" }],
        nextOffset: null,
        total: 1,
      });
    }
    if (path.includes("/api/stayblz-data/formfav/jockey/")) {
      if (hang) return;
      return json({
        kind: "jockey",
        name: "Fraser Aebly",
        raceCode: "R",
        totalStarts: 40,
        totalWins: 6,
        winRate: 0.15,
        placeRate: 0.4,
        ambiguous: false,
        bestCondition: null,
        worstCondition: null,
        tracks: [{ venue: "Parx Racing", totalStarts: 8, wins: 2, winRate: 0.25, placeRate: 0.5 }],
        conditions: [],
        history: { name: "Fraser Aebly", rides: 12, wins: 2, places: 4, tracks: 3, firstRide: "2026-01-01", lastRide: "2026-12-20" },
      });
    }
    if (path.includes("/api/stayblz-data/formfav/older")) return json({ query: "", records: [] });
    return json({});
  });
}

test("a hung jockey record stops loading and offers Try again", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?tab=stats");
  await page.getByRole("button", { name: /Fraser Aebly/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Fraser Aebly" })).toBeVisible();
  await expect(dialog.getByText("Last 30 days rides")).toBeVisible();
  await expect(dialog.getByText("Loading…")).toBeVisible();
  await expect(dialog.getByText("This is taking too long to load.")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(dialog.getByText("Loading…")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/jockey-modal-timeout-1280.png`, fullPage: true, animations: "disabled" });
});

test("a jockey record that answers shows career by track", async ({ page }) => {
  await mock(page, false);
  await page.goto("/stayblz-data?tab=stats");
  await page.getByRole("button", { name: /Fraser Aebly/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("FormFav career: 40 starts")).toBeVisible();
  await expect(dialog.getByText("Parx Racing")).toBeVisible();
  await expect(dialog.getByText("Loading…")).toHaveCount(0);
});
