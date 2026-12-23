import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDaGlyaW5nbyIsInRyYWluZXIiOiJHZW5hcm8gR2FyY2lhIiwibG9nIjpudWxsfQ";

const history = {
  code: "gallops",
  name: "Chiringo",
  sex: "stallion",
  formfavCareer: { runnerId: "chiringo", sex: "stallion", starts: 32, wins: 5, places: 3, shows: 5, sire: "Bolt Doro", dam: "Street Love" },
  careerStats: { starts: 32, wins: 5, places: 3, shows: 5, earnings: 411622, source: "formfav" },
  races: [
    {
      date: "2026-12-18",
      track: "Oaklawn Park",
      raceNumber: 10,
      finish: 3,
      fieldSize: 12,
      distance: "6 furlongs",
      surface: "dirt",
      condition: "Fast",
      raceClass: "Claiming",
      jockey: "Amir Mendoza",
      odds: "13/2",
      winnerTime: "1m 9.41s",
      rating: 86,
      chartUrl: "https://www.sportinglife.com/racing/results/example",
      chartPath: "/api/public/racing-horses/history/chart?code=gallops&name=Chiringo&date=2026-12-18&track=Oaklawn%20Park&race=10",
      chart: {
        date: "2026-12-18",
        track: "Oaklawn Park",
        raceNumber: 10,
        code: "gallops",
        horseName: "Chiringo",
        finishPosition: 3,
        fieldSize: 12,
        finishOrder: [{ finish: 3, name: "Chiringo", margin: null, odds: "13/2", jockey: "Amir Mendoza", trainer: "Genaro Garcia" }],
        horse: { finish: 3, name: "Chiringo", odds: "13/2", jockey: "Amir Mendoza" },
        source: "history",
      },
    },
    {
      date: "2026-12-02",
      track: "Mahoning Valley",
      raceNumber: 4,
      finish: 5,
      fieldSize: 7,
      distance: "5.5 furlongs",
      surface: "dirt",
      condition: "Good",
      raceClass: "Claiming",
      jockey: "Luis Negron",
      odds: "9/4",
      finalTime: "1m 6.46s",
      rating: 68,
      chartUrl: "https://www.sportinglife.com/racing/results/example-2",
    },
    {
      date: "2026-11-14",
      track: "Churchill Downs",
      raceNumber: 8,
      finish: 1,
      fieldSize: 8,
      distance: "6 furlongs",
      surface: "dirt",
      raceClass: "Allowance",
      jockey: "A Rider",
      odds: "3/1",
    },
  ],
};

async function mock(page: Page, flagOn: boolean) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/features") return route.fulfill({ json: { horsePageHistory1223: flagOn } });
    if (url.pathname === `/api/public/horses/${ID}/share` || url.pathname === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: {
          id: ID,
          name: "Chiringo",
          source: "race_data",
          sex: "stallion",
          age: 6,
          trainer: "Genaro Garcia",
          sire: "Bolt Doro",
          dam: "Street Love",
          starts: flagOn ? 32 : 2,
          wins: flagOn ? 5 : 0,
          statsWindow: flagOn ? "career" : "30-day",
          careerStats: flagOn ? { starts: 32, wins: 5, places: 3, shows: 5, earnings: 411622, source: "formfav" } : null,
          code: "gallops",
        },
      });
    }
    if (url.pathname === `/api/public/horses/${ID}/claim-value`) {
      return route.fulfill({ json: { stored: true, sex: "entire horse", sexLine: "Sex: ENTIRE HORSE (ungelded male)", sire: "Bolt D'Oro", dam: "Street Love", damSire: "Street Boss" } });
    }
    if (url.pathname === "/api/public/racing-horses/history") {
      return route.fulfill({ json: history });
    }
    if (url.pathname.includes("/chart")) {
      return route.fulfill({
        json: {
          date: "2026-12-18",
          track: "Oaklawn Park",
          raceNumber: 10,
          code: "gallops",
          horseName: "Chiringo",
          finishPosition: 3,
          fieldSize: 12,
          distance: "1207m",
          surface: "DIRT",
          condition: "Fast",
          raceClass: "CLAIMING",
          purse: "30000",
          finalTime: "1:09.41",
          winnerTime: "1m 9.41s",
          fractions: ["22.10", "45.20"],
          finishOrder: [
            { finish: 1, name: "Fast Horse", post: 2, program: "4", margin: null, odds: "2/1", jockey: "A Rider", trainer: "A Trainer", weight: "122", time: "1m 9.41s" },
            { finish: 2, name: "Place Horse", post: 5, program: "6", margin: "1", odds: "4/1", jockey: "B Rider", trainer: "B Trainer", weight: "120", time: null },
            { finish: 3, name: "Chiringo", post: 1, program: "1", margin: "2 1/4", odds: "13/2", jockey: "Amir Mendoza", trainer: "Genaro Garcia", weight: "122", time: null },
          ],
          horse: { finish: 3, name: "Chiringo", margin: "2 1/4", odds: "13/2", jockey: "Amir Mendoza", trainer: "Genaro Garcia" },
          source: "results_archive",
          chartUrl: "https://www.sportinglife.com/racing/results/example",
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("flag off keeps compact finishes and outbound chart links", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  await expect(page.getByText("Finished 3rd of 12")).toHaveCount(0);
  await expect(page.locator(".ph-rh-card").first().getByText("3/12")).toBeVisible();
  await expect(page.getByRole("link", { name: /Chart for Oaklawn Park/ })).toHaveAttribute("target", "_blank");
});

test("flag on shows sex, full career finishes, and an in-app chart", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  await expect(page.locator(".ph-sex-near")).toHaveText("Stallion");
  await expect(page.locator(".ph-stats").getByText("3", { exact: true })).toBeVisible();
  const cards = page.locator(".ph-rh-card");
  await expect(cards.first().getByText("Finished 3rd of 12")).toBeVisible();
  await expect(cards.nth(1).getByText("Finished 5th of 7")).toBeVisible();
  await expect(cards.nth(2).getByText("Finished 1st of 8")).toBeVisible();
  await expect(cards.nth(2)).toHaveClass(/is-win/);
  await expect(page.getByRole("link", { name: /Chart for Oaklawn Park/ })).toHaveCount(0);
  await cards.first().getByRole("button", { name: /Chart for Oaklawn Park/ }).click();
  const chart = page.getByRole("region", { name: /Chart for Oaklawn Park/ });
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Fast Horse")).toBeVisible();
  await expect(chart.getByText("Chiringo")).toBeVisible();
  await expect(chart.getByText(/Odds 13\/2/)).toBeVisible();
  await expect(chart.getByText(/Jockey Amir Mendoza/)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/h/${ID}`));

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
  }

  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/chiringo-horse-390-chart.png", fullPage: true });
  await page.getByRole("button", { name: "Close chart" }).click();
  await page.screenshot({ path: "/opt/cursor/artifacts/chiringo-horse-390.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/chiringo-horse-1440.png", fullPage: true });
});

test("flag on shows a clean message when the chart route says the field is unavailable", async ({ page }) => {
  await mock(page, true);
  await page.route("**/api/public/racing-horses/history/chart**", (route) =>
    route.fulfill({ status: 404, json: { error: "Chart unavailable.", code: "chart_unavailable" } }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${ID}`);
  await page.locator(".ph-rh-card").first().getByRole("button", { name: /Chart for Oaklawn Park/ }).click();
  const chart = page.getByRole("region", { name: /Chart for Oaklawn Park/ });
  await expect(chart.getByText("Chart not available for this race")).toBeVisible();
  await expect(chart.locator(".ph-chart-order li")).toHaveCount(0);
  await expect(chart.getByText("Chiringo")).toHaveCount(0);
});

test("flag on keeps an open chart when history refetches, and hides the loading banner once races are listed", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (url.pathname === `/api/public/horses/${ID}/share` || url.pathname === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: {
          id: ID,
          name: "Chiringo",
          source: "race_data",
          sex: "stallion",
          starts: 24,
          wins: 5,
          statsWindow: "career",
          careerStats: { starts: 32, wins: 5, places: 3, shows: 5, earnings: 411622, source: "formfav" },
          code: "gallops",
        },
      });
    }
    if (url.pathname === `/api/public/horses/${ID}/claim-value`) {
      return route.fulfill({ json: { stored: true, record: "24 sts: 5-3-5", starts: 24, wins: 5, places: 3, shows: 5, earningsUsd: 411622 } });
    }
    if (url.pathname === "/api/public/racing-horses/history") {
      calls += 1;
      return route.fulfill({ json: { ...history, historyRefreshing: true } });
    }
    if (url.pathname.includes("/chart")) {
      return route.fulfill({
        json: {
          date: "2026-12-18",
          track: "Oaklawn Park",
          raceNumber: 10,
          finishOrder: [
            { finish: 1, name: "Fast Horse", odds: "2/1", jockey: "A Rider" },
            { finish: 3, name: "Chiringo", odds: "13/2", jockey: "Amir Mendoza" },
          ],
          source: "results_archive",
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${ID}`);
  await expect(page.locator(".ph-rh-card").first().getByText("Finished 3rd of 12")).toBeVisible();
  await expect(page.getByText("Loading full career history…")).toHaveCount(0);
  await expect(page.locator(".ph-stats").getByText("3", { exact: true })).toBeVisible();
  await page.locator(".ph-rh-card").first().getByRole("button", { name: /Chart for Oaklawn Park/ }).click();
  const chart = page.getByRole("region", { name: /Chart for Oaklawn Park/ });
  await expect(chart.getByText("Fast Horse")).toBeVisible();
  const callsWhenOpened = calls;
  await expect.poll(() => calls, { timeout: 9000 }).toBeGreaterThan(callsWhenOpened);
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Fast Horse")).toBeVisible();
  expect(calls).toBeLessThanOrEqual(4);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
