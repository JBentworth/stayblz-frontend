import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { mockWorkspace } from "./workspace-fixture";

const classic = {
  horseName: "Classic Legacy",
  track: "Oaklawn Park",
  raceDate: "2026-12-26",
  raceNumber: 7,
  postPosition: 4,
  trainer: "Kenneth McPeek",
  when: "future",
};

async function mock(page: Page, flagOn: boolean) {
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { searchUpcomingEntries1223: flagOn, horsePageHistory1223: true } });
    if (path === "/api/search/upcoming-entries") {
      return route.fulfill({ json: [classic, { ...classic, raceDate: "2026-11-02", raceNumber: 4, when: "past" }] });
    }
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [], limit: 50 } });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/my-racing/virtual" && route.request().method() === "POST") {
      return route.fulfill({ json: { horse: { id: "vh1", name: "Classic Legacy" } } });
    }
    if (path === "/api/alerts/events") return route.fulfill({ json: { ok: true } });
    if (path.includes("/formfav/") || path.includes("/older")) {
      return route.fulfill({
        json: {
          records: [],
          horses: [],
          total: 0,
          offset: 0,
          limit: 20,
          building: false,
          coverage: { from: "2026-11-23", to: "2026-12-24" },
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: path.split("/")[4],
          name: "Classic Legacy",
          source: "race_data",
          sex: "colt",
          age: 3,
          trainer: "Kenneth McPeek",
          sire: "Into Mischief",
          dam: "Classic Strike",
          code: "gallops",
        },
      });
    }
    if (path.endsWith("/claim-value")) {
      return route.fulfill({ json: { stored: true, sex: "colt", sexLine: "Colt", sire: "Into Mischief", dam: "Classic Strike" } });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          code: "gallops",
          name: "Classic Legacy",
          sex: "colt",
          upcoming: { status: "Entered", date: "2026-12-26", track: "Oaklawn Park", raceNumber: 7, trainer: "Kenneth McPeek" },
          races: [{ date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 2, fieldSize: 8 }],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

async function openSearch(page: Page) {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("classic legacy");
  await expect(page.getByRole("option", { name: /Classic Legacy/ })).toBeVisible();
}

test("flag off leaves upcoming entry search out of the header", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(box).toBeVisible();
  await box.fill("classic legacy");
  await expect(page.getByText("Entered Oaklawn Park")).toHaveCount(0);
});

for (const width of [390, 768, 1440]) {
  test(`upcoming entry search fits at ${width}`, async ({ page }) => {
    await mock(page, true);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await openSearch(page);
    const row = page.getByRole("option", { name: /Classic Legacy/ });
    await expect(row).toContainText("Entered Oaklawn Park · Sat Dec 26 · R7");
    await expect(row.getByRole("button", { name: "Follow" })).toBeVisible();
    await expect(page.getByText('See all results for "classic legacy"')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const box = await row.boundingBox();
    expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 1);
    if (width === 390) {
      await mkdir("/opt/cursor/artifacts", { recursive: true });
      await page.screenshot({ path: "/opt/cursor/artifacts/search-classic-legacy-390.png" });
      await row.screenshot({ path: "/opt/cursor/artifacts/search-follow-row-390.png" });
    }
  });
}

test("follow from a search row and open the in-app horse page", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSearch(page);
  const row = page.getByRole("option", { name: /Classic Legacy/ });
  await row.getByRole("button", { name: "Follow" }).click();
  await expect(row.getByRole("button", { name: "Following" })).toBeVisible();
  await row.click();
  await expect(page).toHaveURL(/\/h\/ff_/);
  await expect(page.getByText("Classic Legacy").first()).toBeVisible();
});

test("see all results opens the race horse search with the entry", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSearch(page);
  await page.getByText('See all results for "classic legacy"').click();
  await expect(page).toHaveURL(/tab=horses/);
  await expect(page.getByRole("button", { name: /Classic Legacy/ })).toBeVisible();
  await expect(page.getByText("Entered Oaklawn Park · Sat Dec 26 · R7")).toBeVisible();
});
