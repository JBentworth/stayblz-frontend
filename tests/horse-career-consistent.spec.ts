import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJCZXN0c3VnYXJkYWRkeWV2ZXIiLCJicmVlZCI6IlRob3JvdWdoYnJlZCIsInRyYWluZXIiOiJNaWd1ZWwgUGVuYWxvemEiLCJzdGFydHMiOjE0LCJ3aW5zIjo1LCJwbGFjZXMiOjIsImxvZyI6Mn0";

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: {
          id: ID,
          name: "Bestsugardaddyever",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Miguel Penaloza",
          sire: "Blofeld",
          dam: "Best Mom Ever",
          starts: 14,
          wins: 5,
          places: 2,
          earnings: 297628,
          statsWindow: "career",
          code: "gallops",
        },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          code: "gallops",
          name: "Bestsugardaddyever",
          statsWindow: "career",
          careerStats: { starts: 14, wins: 5, places: 2, shows: 0, earningsUsd: 297628 },
          races: [
            { date: "2026-12-24", track: "Parx", raceNumber: 1, status: "entered", fieldSize: 9 },
            { date: "2026-12-07", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 7 },
            { date: "2026-11-19", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 6 },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("a short race log does not replace the fuller career record", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Bestsugardaddyever" })).toBeVisible();
  const stats = page.locator(".ph-stats");
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("14");
  await expect(stats.locator("div").filter({ hasText: "Wins" }).locator("dd")).toHaveText("5");
  await expect(stats.locator("div").filter({ hasText: "Earnings" }).locator("dd")).toHaveText("$297,628");
  await expect(page.getByText("Career from Stayblz Racing Data")).toBeVisible();
  await expect(page.getByText("2 races in the log")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/horse-career-consistent-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("14");
  await page.screenshot({ path: `${SHOTS}/horse-career-consistent-390.png`, fullPage: true, animations: "disabled" });
});
