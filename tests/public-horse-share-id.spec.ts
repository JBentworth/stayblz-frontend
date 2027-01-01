import { expect, test, type Page } from "@playwright/test";

const RACE = "gallops|classic legacy";
const ENCODED = "gallops%7Cclassic%20legacy";
const FF =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDbGFzc2ljIExlZ2FjeSIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IkNpcHJpYW5vIENvbnRyZXJhcyIsInN0YXJ0cyI6MzAsIndpbnMiOjMsInBsYWNlcyI6MTcsImxvZyI6MzB9";

const share = {
  id: RACE,
  source: "race_data",
  name: "Classic Legacy",
  breed: "Thoroughbred",
  trainer: "Cipriano Contreras",
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  starts: 30,
  wins: 3,
  places: 17,
  code: "gallops",
  profilePath: `/h/${ENCODED}?promptFollow=1`,
};

async function mockGuest(page: Page) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path.endsWith("/share") && (path.includes("/api/public/horses/") || path === "/api/public/racing-horses/share")) {
      return route.fulfill({ json: share });
    }
    if (path.endsWith("/claim-value")) {
      return route.fulfill({ json: { stored: false } });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          code: "gallops",
          name: "Classic Legacy",
          races: [{ date: "2026-12-12", track: "Fair Grounds", raceNumber: 7, finish: 1, fieldSize: 8 }],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("encoded and decoded race-data horse links load the public profile", async ({ page }) => {
  await mockGuest(page);
  await page.goto(`/h/${ENCODED}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("This horse isn't available to preview")).toHaveCount(0);
  await expect(page.getByText("Trainer Cipriano Contreras")).toBeVisible();

  await page.goto(`/h/${RACE}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("This horse isn't available to preview")).toHaveCount(0);

  const follow = page.locator(".ph-actions").getByRole("link", { name: "Follow", exact: true });
  await expect(follow).toHaveAttribute("href", /returnTo=/);
  const href = await follow.getAttribute("href");
  expect(href).toContain(encodeURIComponent("/h/gallops%7CClassic%20Legacy"));
  expect(href).not.toContain("gallops|classic");
  await expect(page).toHaveURL(/\/h\/gallops%7CClassic(%20|\+)Legacy/);
});

test("legacy ff_ horse links still preview", async ({ page }) => {
  await mockGuest(page);
  await page.goto(`/h/${FF}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy" })).toBeVisible();
  await expect(page.getByText("This horse isn't available to preview")).toHaveCount(0);
});

test("invalid public horse ids stay unavailable", async ({ page }) => {
  await mockGuest(page);
  for (const path of [`/h/${"a".repeat(481)}`, "/h/gallops%7C..%2Fsecret", "/h/not%20a%20horse"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "This horse isn't available to preview" })).toBeVisible();
  }
});
