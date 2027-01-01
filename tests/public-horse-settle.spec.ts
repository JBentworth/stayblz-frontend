import { expect, test, type Page } from "@playwright/test";

const UUID = "11111111-1111-4111-8111-111111111111";
const LOWER = "gallops|aero star";

async function guest(page: Page) {
  await page.route("**/api/auth/**", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
}

test("UUID horse pages start claim-value before share returns", async ({ page }) => {
  await guest(page);
  let shareStarted = 0;
  let claimStarted = 0;
  let shareDone = 0;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("/api/auth/")) return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${UUID}/share`) {
      shareStarted = Date.now();
      await new Promise((resolve) => setTimeout(resolve, 700));
      shareDone = Date.now();
      return route.fulfill({
        json: { id: UUID, name: "Stayblz Star", breed: "Thoroughbred", trainer: "A Trainer" },
      });
    }
    if (path === `/api/public/horses/${UUID}/claim-value`) {
      claimStarted = Date.now();
      return route.fulfill({ json: { stored: false } });
    }
    if (path === "/api/search/catalog") {
      return route.fulfill({ json: { results: [] } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${UUID}`);
  await expect(page.getByRole("heading", { name: "Stayblz Star" })).toBeVisible();
  expect(claimStarted).toBeGreaterThan(0);
  expect(shareStarted).toBeGreaterThan(0);
  expect(claimStarted).toBeLessThan(shareDone);
});

test("lowercase race-data links redirect and fetch history once with the canonical name", async ({ page }) => {
  await guest(page);
  const historyNames: string[] = [];
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("/api/auth/")) return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path.endsWith("/share")) {
      return route.fulfill({
        json: { id: "gallops|Aero Star", name: "Aero Star", source: "race_data", code: "gallops", breed: "Thoroughbred" },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      historyNames.push(url.searchParams.get("name") || "");
      const name = url.searchParams.get("name") || "";
      const races =
        name === "Aero Star"
          ? Array.from({ length: 23 }, (_, index) => ({
              date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
              track: "Oaklawn Park",
              raceNumber: index + 1,
              finish: 1,
              fieldSize: 8,
            }))
          : [{ date: "2026-12-01", track: "Oaklawn Park", raceNumber: 1, finish: 2, fieldSize: 8 }];
      return route.fulfill({ json: { name, code: "gallops", races, careerStats: { starts: races.length, wins: 1 } } });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${encodeURIComponent(LOWER)}`);
  await expect(page.getByRole("heading", { name: "Aero Star" })).toBeVisible();
  await expect(page).toHaveURL(/\/h\/gallops%7CAero(%20|\+)Star/);
  await expect(page.getByText("23 races in the log")).toBeVisible();
  expect(historyNames.length).toBeGreaterThan(0);
  expect(historyNames.every((name) => name === "Aero Star")).toBe(true);
});

test("stored races stay on screen while history refresh polls", async ({ page }) => {
  await guest(page);
  let calls = 0;
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("/api/auth/")) return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: "ff_settle",
          name: "Guns Loaded",
          source: "race_data",
          code: "gallops",
          breed: "Thoroughbred",
        },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      calls += 1;
      return route.fulfill({
        json: {
          historyRefreshing: calls < 3,
          profileRefreshing: calls < 3,
          careerStats: { starts: calls < 3 ? 2 : 12, wins: 1 },
          races: Array.from({ length: calls < 3 ? 2 : 12 }, (_, index) => ({
            date: "2026-12-12",
            track: "Fair Grounds",
            raceNumber: index + 1,
            finish: 1,
            fieldSize: 8,
          })),
          profile: { career: { starts: calls < 3 ? 2 : 12, wins: 1 }, refreshing: calls < 3 },
        },
      });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  const id =
    "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJHdW5zIExvYWRlZCIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IiIsInN0YXJ0cyI6MCwid2lucyI6MCwicGxhY2VzIjowLCJsb2ciOjB9";
  await page.goto(`/h/${id}`);
  await expect(page.getByText("Fair Grounds").first()).toBeVisible();
  await expect(page.getByText("Updating…").first()).toBeVisible();
  await expect(page.getByText("Checking stored races…")).toHaveCount(0);
  await expect(page.getByText("Loading stored profile…")).toHaveCount(0);
  await expect(page.getByText("Updating stored profile…")).toHaveCount(0);
  await expect(page.getByText("12 races in the log")).toBeVisible({ timeout: 8000 });
  expect(calls).toBeGreaterThanOrEqual(2);
});
