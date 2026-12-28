import { expect, test, type Page } from "@playwright/test";

const ID = "gallops|test royal sweet";

async function mockHorse(page: Page, withLinks: boolean) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          sire: "One Sweet Jess",
          dam: "Separate Royaltrip",
          damSire: "Separatist",
          breed: "Quarter Horse",
          careerStats: { starts: 5, wins: 0, places: 3, shows: 0 },
          races: [{ date: "2026-11-01", track: "Los Alamitos", raceNumber: 7, status: "finished", finishPosition: 2, fieldSize: 6, distance: "274m", raceClass: "Los Alamitos Qtr Horse Claiming" }],
          profile: {
            sire: "One Sweet Jess",
            dam: "Separate Royaltrip",
            damSire: "Separatist",
            career: { starts: 5, wins: 0, places: 3, shows: 0 },
            yearStats: [],
            surfaceSplits: [],
            distanceSplits: [],
            jockeys: [],
            workouts: [],
            pedigree: [],
          },
          ...(withLinks
            ? {
                pedigreeLinks: {
                  sire: { name: "One Sweet Jess", href: "/stallions/s-1", kind: "stallion", stallionId: "s-1" },
                  dam: { name: "Separate Royaltrip", href: "/h/gallops%7CSeparate%20Royaltrip", kind: "horse" },
                  damSire: { name: "Separatist", href: "/stallions/s-2", kind: "stallion", stallionId: "s-2" },
                },
              }
            : {}),
        },
      });
    }
    if (url.pathname.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: ID,
          name: "Test Royal Sweet",
          source: "race_data",
          code: "gallops",
          breed: "Quarter Horse",
          sire: "One Sweet Jess",
          dam: "Separate Royaltrip",
          damSire: "Separatist",
          starts: 5,
          wins: 0,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("public horse profile links Sire, Dam, and Dam's Sire from pedigreeLinks", async ({ page }) => {
  await mockHorse(page, true);
  await page.goto("/h/" + encodeURIComponent(ID));
  const line = page.locator(".ph-hero-card .horse-pedigree-line");
  await expect(line).toContainText("One Sweet Jess x Separate Royaltrip (Separatist)");
  await expect(line.getByRole("link", { name: "Sire: One Sweet Jess" })).toHaveAttribute("href", "/stallions/s-1");
  await expect(line.getByRole("link", { name: "Dam: Separate Royaltrip" })).toHaveAttribute("href", "/h/gallops%7CSeparate%20Royaltrip");
  await expect(line.getByRole("link", { name: "Dam's sire: Separatist" })).toHaveAttribute("href", "/stallions/s-2");
  await line.getByRole("link", { name: "Dam: Separate Royaltrip" }).click();
  await expect(page).toHaveURL(/\/h\/gallops%7CSeparate(%20|\+)Royaltrip/);
});

test("before pedigreeLinks exist, parents still open their own public horse page", async ({ page }) => {
  await mockHorse(page, false);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/h/" + encodeURIComponent(ID));
  const line = page.locator(".ph-hero-card .horse-pedigree-line");
  await expect(line.getByRole("link", { name: "Sire: One Sweet Jess" })).toHaveAttribute("href", "/h/gallops%7COne%20Sweet%20Jess");
  await expect(line.getByRole("link", { name: "Dam's sire: Separatist" })).toHaveAttribute("href", "/h/gallops%7CSeparatist");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
