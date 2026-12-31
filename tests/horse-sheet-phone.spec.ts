import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { mockWorkspace } from "./workspace-fixture";

const history = [
  {
    date: "2026-12-30",
    code: "gallops",
    timezone: "America/Phoenix",
    track: "Turf Paradise",
    slug: "turf-paradise",
    country: "us",
    raceNumber: 2,
    raceName: "Derby",
    startTime: "2026-12-30T20:27:00Z",
    status: "entered",
    position: null,
    scratched: false,
    jockey: "Brandon Mendez Guevara",
    trainer: "Jesus Torres-Casas",
  },
  {
    date: "2026-12-09",
    code: "gallops",
    timezone: "America/Phoenix",
    track: "Turf Paradise",
    slug: "turf-paradise",
    country: "us",
    raceNumber: 3,
    raceName: "3YO COND",
    startTime: "2026-12-09T20:54:00Z",
    status: "final",
    position: 7,
    scratched: false,
    jockey: "Cerapio Figueroa",
    trainer: "Casas Alex J Torres",
  },
];

async function mock(page: Page) {
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/horses") {
      return route.fulfill({
        json: {
          building: false,
          coverage: { from: "2026-12-01", to: "2026-12-30" },
          records: [{ name: "Cyber Courage", code: "gallops", countries: ["us"], starts: 1, wins: 1, places: 1, lastStart: null, nextEntry: null, jockey: "Brandon Mendez Guevara", trainer: "Jesus Torres-Casas" }],
          total: 1,
          nextOffset: null,
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/horse") {
      return route.fulfill({
        json: {
          name: "Cyber Courage",
          code: "gallops",
          countries: ["us"],
          starts: 1,
          wins: 1,
          places: 1,
          lastStart: { date: "2026-12-09", track: "Turf Paradise", slug: "turf-paradise", position: 1 },
          nextEntry: { date: "2026-12-30", track: "Turf Paradise", slug: "turf-paradise", country: "us", code: "gallops", timezone: "America/Phoenix", raceNumber: 2, startTime: "2026-12-30T20:27:00Z" },
          jockey: "Brandon Mendez Guevara",
          trainer: "Jesus Torres-Casas",
          sire: "Cyber Monday",
          dam: "Tinys Courage",
          history,
        },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          name: "Cyber Courage",
          code: "gallops",
          sex: "gelding",
          sire: "Cyber Monday",
          dam: "Tinys Courage",
          trainer: "Jesus Torres-Casas",
          careerStats: { starts: 6, wins: 3, places: 2, shows: 0, earnings: 65039, source: "career_starts" },
          races: [
            { date: "2026-12-30", track: "Turf Paradise", raceNumber: 2, status: "entered", jockey: "Brandon Mendez Guevara", trainer: "Jesus Torres-Casas", distance: "400y", surface: "Dirt" },
            { date: "2026-12-09", track: "Turf Paradise", raceNumber: 3, status: "finished", finish: 7, finishPosition: 7, fieldSize: 10, jockey: "Cerapio Figueroa", trainer: "Casas Alex J Torres", distance: "400y", surface: "DIRT", raceClass: "3YO COND" },
            { date: "2026-11-20", track: "Turf Paradise", raceNumber: 4, status: "finished", finish: 2, finishPosition: 2, fieldSize: 8, jockey: "Brandon Guevara", trainer: "Jesus Torres-Casas", distance: "400y", surface: "dirt", raceClass: "3YO COND" },
          ],
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({ json: { name: "Cyber Courage", sex: "gelding", age: 3, sire: "Cyber Monday", dam: "Tinys Courage", trainer: "Jesus Torres-Casas" } });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ status: 404, json: { error: "missing" } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path === "/api/stayblz-data/formfav/search") {
      return route.fulfill({ json: { results: [{ id: 439026, name: "Cyber Courage", country: "US", lastRaceDate: "2026-12-09" }] } });
    }
    if (path.includes("/formfav/runner/")) {
      return route.fulfill({
        json: {
          runner: { name: "Cyber Courage", sex: "Gelding", sire: "Cyber Monday", dam: "Tinys Courage" },
          career: { totalStarts: 1, wins: 1, seconds: 0, thirds: 0, winRate: 1, placeRate: 1 },
          distances: [
            { distanceMeters: 366, totalStarts: 1, wins: 1, winRate: 1, placeRate: 1 },
            { distanceMeters: 366, totalStarts: 1, wins: 0, winRate: 0, placeRate: 0 },
          ],
          venues: [
            { venue: "Turf Paradise", totalStarts: 1, wins: 1, winRate: 1, placeRate: 1 },
            { venue: "turf-paradise", totalStarts: 1, wins: 0, winRate: 0, placeRate: 0 },
          ],
          jockeys: [
            { jockeyName: "Cerapio Figueroa", totalStarts: 1, wins: 1, winRate: 1, placeRate: 1 },
            { jockeyName: "cerapio-figueroa", totalStarts: 1, wins: 0, winRate: 0, placeRate: 0 },
          ],
          conditions: [
            { condition: "Fast", totalStarts: 1, wins: 1, winRate: 1, placeRate: 1 },
            { condition: "fast", totalStarts: 1, wins: 0, winRate: 0, placeRate: 0 },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function openSheet(page: Page) {
  await page.goto("/stayblz-data?tab=horses");
  await page.getByRole("button", { name: /Cyber Courage/ }).click();
  const dialog = page.getByRole("dialog", { name: "Cyber Courage" });
  await expect(dialog.locator(".hp-head").getByRole("heading", { name: "Cyber Courage", level: 2 })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Starts and entries" })).toBeVisible();
  return dialog;
}

for (const width of [390, 768, 1440]) {
  test(`Cyber Courage horse sheet fits at ${width}`, async ({ page }) => {
    await mock(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const dialog = await openSheet(page);
    await expect(dialog.getByText("Turf Paradise").first()).toBeVisible();
    await expect(dialog.getByText("Brandon Mendez Guevara").first()).toBeVisible();
    await expect(dialog.getByText("6 starts · 3-2-0 · 50% win · 83% place")).toBeVisible();
    await expect(dialog.getByText("1 start · 1-0-0")).toHaveCount(0);
    await expect(dialog.getByText("Distance and track splits below cover 1 start from Stayblz Racing Data.")).toHaveCount(0);
    await expect(dialog.getByText("Dirt").first()).toBeVisible();
    await expect(dialog.getByText("DIRT", { exact: true })).toHaveCount(0);
    await expect(dialog.getByText("Brandon Mendez Guevara").first()).toBeVisible();
    await expect(dialog.getByText("Brandon Guevara", { exact: true })).toHaveCount(0);
    await expect(dialog.locator(".hp-stats").getByText("3", { exact: true })).toBeVisible();
    await expect(dialog.locator(".hp-stats div").filter({ hasText: "Top 3" })).toContainText("5");
    await expect(dialog.getByText("————")).toHaveCount(0);
    if (width < 768) {
      await expect(dialog.locator(".sd-rate-cards").first()).toBeVisible();
      await expect(dialog.locator(".sd-rate-figures").first()).toContainText("2 starts");
      await expect(dialog.locator(".sd-rate-figures").first()).toContainText("0 wins");
      await expect(dialog.getByRole("heading", { name: "Tracks" })).toBeVisible();
      await expect(dialog.locator(".sd-rate-card").filter({ hasText: "Turf Paradise" })).toHaveCount(1);
      await expect(dialog.getByText("turf-paradise")).toHaveCount(0);
      await expect(dialog.locator(".sd-rate-card").filter({ hasText: "400y" })).toHaveCount(1);
      await expect(dialog.locator(".sd-rate-card").filter({ hasText: "Cerapio Figueroa" })).toHaveCount(1);
      await expect(dialog.getByText("cerapio-figueroa")).toHaveCount(0);
      await expect(dialog.getByText("1 starts")).toHaveCount(0);
      await expect(dialog.locator(".sd-rate-table").first()).toBeHidden();
      const split = await dialog.locator(".sd-rate-name, .sd-rate-figures span").evaluateAll((nodes) =>
        nodes.some((node) => node.scrollWidth > node.clientWidth + 1),
      );
      expect(split).toBe(false);
    } else {
      await expect(dialog.locator(".sd-rate-table").first()).toBeVisible();
      await expect(dialog.getByRole("columnheader", { name: "Distance" })).toBeVisible();
      await expect(dialog.locator(".sd-rate-table").filter({ hasText: "Turf Paradise" }).locator("tbody tr")).toHaveCount(1);
      await expect(dialog.getByText("turf-paradise")).toHaveCount(0);
    }
    await expect(dialog.getByText("Jesus Torres-Casas").first()).toBeVisible();
    if (width < 768) {
      await expect(dialog.locator(".hp-start-cards")).toBeVisible();
      await expect(dialog.locator(".hp-start-table")).toBeHidden();
      await expect(dialog.locator(".hp-start-fin").first()).toHaveText("Entered");
      await expect(dialog.getByRole("button", { name: /R2/ })).toBeVisible();
    } else {
      await expect(dialog.locator(".hp-start-table")).toBeVisible();
      await expect(dialog.locator(".hp-start-cards")).toBeHidden();
      const headers = dialog.locator(".hp-start-table th");
      await expect(headers).toHaveCount(6);
      for (const label of ["Date", "Track", "Race", "Fin", "Jockey", "Trainer"]) {
        await expect(headers.filter({ hasText: label })).toBeVisible();
      }
    }
    const overflow = await dialog.evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const close = dialog.getByRole("button", { name: "Close" });
    const title = dialog.locator(".hp-head").getByRole("heading", { name: "Cyber Courage", level: 2 });
    const closeBox = await close.boundingBox();
    const titleBox = await title.boundingBox();
    expect(closeBox && titleBox).toBeTruthy();
    const overlaps = titleBox!.x < closeBox!.x + closeBox!.width && titleBox!.x + titleBox!.width > closeBox!.x && titleBox!.y < closeBox!.y + closeBox!.height && titleBox!.y + titleBox!.height > closeBox!.y;
    expect(overlaps).toBe(false);
    await dialog.locator(".hp-race-when").first().scrollIntoViewIfNeeded();
    const raceTitle = dialog.locator(".hp-race-when").first();
    const raceBox = await raceTitle.boundingBox();
    const closeAfter = await close.boundingBox();
    if (raceBox && closeAfter) {
      const raceOverlap = raceBox.x < closeAfter.x + closeAfter.width && raceBox.x + raceBox.width > closeAfter.x && raceBox.y < closeAfter.y + closeAfter.height && raceBox.y + raceBox.height > closeAfter.y;
      expect(raceOverlap).toBe(false);
    }
    if (width < 768) {
      await dialog.locator(".hp-start-fin", { hasText: "7th" }).evaluate((badge) => {
        const modal = badge.closest(".hp-modal") as HTMLElement | null;
        const close = modal?.querySelector(".modal-close");
        if (!modal || !close) return;
        const badgeBox = badge.getBoundingClientRect();
        const closeBox = close.getBoundingClientRect();
        modal.scrollTop += badgeBox.top + badgeBox.height / 2 - (closeBox.top + closeBox.height / 2);
      });
      const badgeBox = await dialog.locator(".hp-start-fin", { hasText: "7th" }).boundingBox();
      const closeBadge = await close.boundingBox();
      expect(badgeBox && closeBadge).toBeTruthy();
      const badgeOverlap = badgeBox!.x < closeBadge!.x + closeBadge!.width && badgeBox!.x + badgeBox!.width > closeBadge!.x && badgeBox!.y < closeBadge!.y + closeBadge!.height && badgeBox!.y + badgeBox!.height > closeBadge!.y;
      expect(badgeOverlap).toBe(false);
      const covered = await dialog.evaluate((node) => {
        const body = node.querySelector(".sd-modal-body");
        const close = node.querySelector(".modal-close");
        if (!body || !close) return true;
        const bodyBox = body.getBoundingClientRect();
        const closeBox = close.getBoundingClientRect();
        const topEl = document.elementFromPoint(bodyBox.left + 24, Math.min(bodyBox.top + 8, closeBox.bottom + 8));
        return !!topEl && (topEl === close || close.contains(topEl) || !!topEl.closest(".modal-close-bar"));
      });
      expect(covered).toBe(false);
    }
    if (width === 390) {
      const broken = await dialog.locator(".hp-start-when, .hp-start-fin, .hp-race-when").evaluateAll((nodes) =>
        nodes.some((node) => {
          const text = node.textContent ?? "";
          return text.includes("TRA") && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowWrap === "anywhere";
        }),
      );
      expect(broken).toBe(false);
    }
    await dialog.getByRole("heading", { name: "Starts and entries" }).evaluate((node) => {
      node.scrollIntoView({ block: "start" });
      const modal = node.closest(".hp-modal");
      if (modal) modal.scrollTop += 8;
    });
    await mkdir("/opt/cursor/artifacts", { recursive: true });
    await page.screenshot({ path: `/opt/cursor/artifacts/cyber-courage-sheet-${width}.png` });
    await dialog.evaluate((node) => {
      node.scrollTop = 0;
    });
    await page.screenshot({ path: `/opt/cursor/artifacts/cyber-courage-sheet-top-${width}.png` });
    await dialog.getByRole("heading", { name: "Career record" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/opt/cursor/artifacts/cyber-courage-career-${width}.png` });
  });
}
