import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const JO_LEE =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJKbyBMZWUiLCJicmVlZCI6IlRob3JvdWdoYnJlZCIsInRyYWluZXIiOiJFbGVuYSBBbmRyYWRlIn0";
const SHAQ =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJTdXBlcm1hbiBTaGFxIiwiYnJlZWQiOiJUaG9yb3VnaGJyZWQiLCJ0cmFpbmVyIjoiQWRhbiBGYXJpYXMifQ";

async function mockHorse(page: Page, kind: "jo" | "shaq") {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/public/racing-horses/history") {
      if (kind === "jo") {
        return route.fulfill({
          json: {
            careerStats: null,
            races: [{ date: "2026-12-19", track: "Los Alamitos", raceNumber: 6, status: "entered", fieldSize: 5, distance: "320m", raceClass: "ALLOWANCE", jockey: "Oscar Andrade Jr", trainer: "Elena Andrade", purse: 13500 }],
          },
        });
      }
      return route.fulfill({
        json: {
          careerStats: { starts: 2, wins: 2, earningsUsd: 73635 },
          races: [
            { date: "2026-12-19", track: "Los Alamitos", raceNumber: 2, status: "finished", finishPosition: 1, fieldSize: 5, jockey: "Damian Cruz", trainer: "Adan Farias" },
            { date: "2026-11-21", track: "Los Alamitos", raceNumber: 4, status: "finished", finishPosition: 1, fieldSize: 7, jockey: "Damian Diaz Cruz", trainer: "Adan Farias" },
          ],
        },
      });
    }
    if (url.pathname.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: kind === "jo" ? JO_LEE : SHAQ,
          name: kind === "jo" ? "Jo Lee" : "Superman Shaq",
          source: "race_data",
          trainer: kind === "jo" ? "Elena Andrade" : "Adan Farias",
          starts: kind === "jo" ? null : 1,
          wins: kind === "jo" ? null : 1,
          logCount: kind === "jo" ? 0 : 1,
          statsWindow: kind === "jo" ? "none" : "30-day",
          code: "gallops",
        },
      });
    }
    if (url.pathname === "/api/stayblz-data/formfav/race" && kind === "jo") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-19",
            track: "Los Alamitos",
            raceNumber: 6,
            distance: "320m",
            raceClass: "ALLOWANCE",
            startTime: "2026-12-19T21:05:00Z",
            runners: [{ name: "Jo Lee", sire: "Valiant Hero", dam: "Cr Sugar N Spice", jockey: "Oscar Andrade Jr", trainer: "Elena Andrade" }],
          },
        },
      });
    }
    if (url.pathname.endsWith("/claim-value")) {
      if (kind === "jo") return route.fulfill({ json: { stored: false, horseName: "Jo Lee", entries: [], notChecked: ["claiming value"] } });
      return route.fulfill({
        json: {
          stored: true,
          horseName: "Superman Shaq",
          sire: "Shackleford",
          dam: "Drumette",
          damSire: "Henny Hughes",
          pedigree: "Shackleford × Drumette (Henny Hughes)",
          sexLine: "Sex: GELDING — NO BREEDING FUTURE.",
          breedingFutureLabel: "GELDING — NO BREEDING FUTURE",
          age: 8,
          entries: [{ id: "1", record: "17 sts: 3-1-2", earningsUsd: 73635, claimingPrice: 3500, salesHistory: { salesPq: "OBSAPR'20 $550K" } }],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: true });
  await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
  await copyFile(dest, `/opt/cursor/artifacts/${file}`).catch(() => undefined);
}

test("Jo Lee header and race log agree when the only stored race is still an entry", async ({ page }) => {
  await mockHorse(page, "jo");
  await page.goto(`/h/${JO_LEE}`);
  await expect(page.getByRole("heading", { name: "Jo Lee" })).toBeVisible();
  await expect(page.locator(".ph-stats")).toHaveCount(0);
  await expect(page.getByText("claiming value", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Nothing is filled in.")).toHaveCount(0);
  await expect(page.getByText("Sire Valiant Hero")).toBeVisible();
  await expect(page.getByText("Dam Cr Sugar N Spice")).toBeVisible();
  await expect(page.getByText("Quarter Horse")).toBeVisible();
  await expect(page.getByText("Thoroughbred")).toHaveCount(0);
  await expect(page.getByText("Distance 350y")).toBeVisible();
  await expect(page.getByText("320m")).toHaveCount(0);
  await expect(page.getByText("No past races in the Stayblz log yet.")).toHaveCount(0);
  await expect(page.getByText("No races in the log yet.")).toHaveCount(0);
  await expect(page.getByText("Entered", { exact: true })).toBeVisible();
  await expect(page.getByText("Los Alamitos")).toBeVisible();
  await expect(page.getByText("No past races on file yet.")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "horse-page-jo-lee-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await saveShot(page, "horse-page-jo-lee-1280.png");
});

test("Superman Shaq career matches Claim Game and the log matches listed races", async ({ page }) => {
  await mockHorse(page, "shaq");
  await page.goto(`/h/${SHAQ}`);
  await expect(page.getByRole("heading", { name: "Superman Shaq" })).toBeVisible();
  const stats = page.locator(".ph-stats");
  await expect(stats.locator("dd").nth(0)).toHaveText("17");
  await expect(stats.locator("dd").nth(1)).toHaveText("3");
  await expect(stats.locator("dd").nth(2)).toHaveText("$73,635");
  await expect(page.getByText("2 races in the log")).toBeVisible();
  await expect(page.getByText("1 race in the log")).toHaveCount(0);
  await expect(page.getByText("17 sts: 3-1-2")).toBeVisible();
  await expect(page.getByText("Sire Shackleford")).toBeVisible();
  await expect(page.getByText("Gelding").first()).toBeVisible();
  await expect(page.getByText("GELDING — NO BREEDING FUTURE")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "horse-page-superman-shaq-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await saveShot(page, "horse-page-superman-shaq-1280.png");
});
