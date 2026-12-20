import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function mockPopup(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/horse") {
      return route.fulfill({
        json: {
          name: "Superman Shaq",
          code: "gallops",
          countries: ["us"],
          starts: 1,
          wins: 1,
          places: 1,
          lastStart: { date: "2026-12-19", track: "Los Alamitos", slug: "los-alamitos", position: 1 },
          nextEntry: null,
          jockey: "Damian Cruz",
          trainer: "Adan Farias",
          history: [
            {
              date: "2026-12-19",
              code: "gallops",
              timezone: "America/Los_Angeles",
              track: "Los Alamitos",
              slug: "los-alamitos",
              country: "us",
              raceNumber: 2,
              raceName: "Claiming",
              startTime: "2026-12-19T21:00:00Z",
              status: "final",
              position: 1,
              scratched: false,
              jockey: "Damian Cruz",
              trainer: "Adan Farias",
            },
          ],
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/search") return route.fulfill({ json: { results: [] } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          careerStats: { starts: 2, wins: 2, earningsUsd: 73635 },
          races: [
            { date: "2026-12-19", track: "Los Alamitos", raceNumber: 2, status: "finished", finishPosition: 1, fieldSize: 5, jockey: "Damian Cruz", trainer: "Adan Farias", video: null },
            { date: "2026-11-21", track: "Los Alamitos", raceNumber: 4, status: "finished", finishPosition: 1, fieldSize: 7, jockey: "Damian Diaz Cruz", trainer: "Adan Farias", video: null },
          ],
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({ json: { name: "Superman Shaq", trainer: "Adan Farias", sire: "", dam: "", damSire: "" } });
    }
    if (path.endsWith("/claim-value")) {
      return route.fulfill({
        json: {
          stored: true,
          sire: "Shackleford",
          dam: "Drumette",
          damSire: "Henny Hughes",
          pedigree: "Shackleford × Drumette (Henny Hughes)",
          sex: "gelding",
          sexLine: "Sex: GELDING — NO BREEDING FUTURE.",
          age: 8,
          entries: [{ record: "17 sts: 3-1-2", earningsUsd: 73635, claimingPrice: 3500, salesHistory: { salesPq: "OBSAPR'20 $550K", maxSalePriceUsd: 550000 } }],
        },
      });
    }
    if (path === "/api/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path === "/api/stayblz-data/formfav/horses") {
      return route.fulfill({
        json: {
          building: false,
          updatedAt: new Date().toISOString(),
          coverage: { from: today(), to: today() },
          records: [{ name: "Superman Shaq", code: "gallops", countries: ["us"], starts: 1, wins: 1, places: 1, lastStart: null, nextEntry: null, jockey: "Damian Cruz", trainer: "Adan Farias" }],
          nextOffset: null,
          total: 1,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: false });
  await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
  await copyFile(dest, `/opt/cursor/artifacts/${file}`).catch(() => undefined);
}

test("the horse popup shows career, pedigree, and a matching race log", async ({ page }) => {
  await mockPopup(page);
  await page.goto("/stayblz-data?tab=horses");
  await page.getByRole("button", { name: /Superman Shaq/ }).click();
  const dialog = page.getByRole("dialog", { name: "Superman Shaq" });
  await expect(dialog.getByRole("heading", { name: "Superman Shaq", level: 2 })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Pedigree" })).toBeVisible();
  await expect(dialog.getByText("Shackleford", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Drumette", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Shackleford × Drumette (Henny Hughes)")).toHaveCount(0);
  await expect(dialog.locator(".hp-stats dd").nth(0)).toHaveText("17");
  await expect(dialog.locator(".hp-stats dd").nth(1)).toHaveText("3");
  await expect(dialog.locator(".hp-stats dd").nth(3)).toHaveText("$73,635");
  await expect(dialog.getByText("2 races in the log")).toBeVisible();
  await expect(dialog.getByText("17 sts: 3-1-2")).toBeVisible();
  await expect(dialog.getByText("OBS April 2020 · $550,000")).toBeVisible();
  await expect(dialog.getByText("Gelding")).toBeVisible();
  await expect(dialog.getByText("GELDING — NO BREEDING FUTURE")).toHaveCount(0);
  await expect(dialog.getByText("Pedigree catalog pages are not released.")).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Open horse page" })).toHaveAttribute("href", /\/h\/ff_/);
  await expect(dialog.getByRole("link", { name: "View pedigree" })).toHaveCount(0);
  await expect(dialog.getByText("FormFav career")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await dialog.evaluate((node) => node.scrollHeight > 0 && node.textContent?.includes("Superman Shaq"));
  expect(phone).toBeTruthy();
  await saveShot(page, "horse-popup-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await saveShot(page, "horse-popup-1280.png");
});
