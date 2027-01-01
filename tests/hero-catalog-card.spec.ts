import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { closeCatalogNames } from "../src/components/auction/catalogCloseNames";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };
const horse = {
  id: HORSE, ownerId: ME, name: "Perfect Practice", breed: "Quarter Horse", sex: "mare", foaledYear: 2019,
  color: "Sorrel", sire: "Golden Boi", dam: "Jess Mas", status: "breeding", trainer: "", location: "Oklahoma",
  description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
  coverImageId: "img-1", stats: { starts: 8, wins: 2, places: 1, shows: 0, earningsCents: 1200000, lastRace: null },
  images: [{ id: "img-1", kind: "photo" }], records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
};

async function full(page: import("@playwright/test").Page, name: string) {
  await page.addStyleTag({ content: ".gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after{position:static !important}.cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important;background:var(--gx-bg,#f4f7f5) !important}" });
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: true });
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(1);
}

test("hero has no stray back chip, and an unmatched horse shows no catalog section", async ({ page }) => {
  test.setTimeout(60_000);
  await mkdir(ART, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{animation:none !important;transition:none !important}";
    document.documentElement.appendChild(style);
  });
  let mine = true;
  let confirmed = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const params = new URL(route.request().url()).searchParams;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, workoutVideos: false, registryDocumentCenter: false, registryFilings: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: { ...horse, mine } } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) {
      if (!confirmed) return route.fulfill({ json: { pages: [], suggested: [] } });
      return route.fulfill({
        json: {
          pages: [],
          suggestions: [{
            hipIndexId: "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8",
            identity: "exact",
            status: "confirmed",
            name: "Perfect Practice",
            hip: "42",
            sale: "Heritage Place Yearling",
            sire: "Golden Boi",
            dam: "Jess Mas",
            foalingYear: 2019,
            officialUrl: "https://www.heritageplace.com/",
          }],
        },
      });
    }
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") {
      return route.fulfill({ json: { q: params.get("name") ?? "", results: [], suggestions: [] } });
    }
    if (path.startsWith("/api/catalog-hips/")) {
      return route.fulfill({
        json: path.endsWith("/page")
          ? { built: { identity: "exact", title: "Perfect Practice", header: { name: "Perfect Practice", sex: "mare", color: "Sorrel", foaled: "2019", state: "", sire: "Golden Boi", dam: "Jess Mas", source: { sourceUrl: "https://www.heritageplace.com/", fetchedAt: "2026-12-13T00:00:00.000Z", from: "Perfect Practice" } }, bracket: [], sections: [], sectionSources: [], sales: [] } }
          : { id: "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8", hip: "42", sire: "Golden Boi", dam: "Jess Mas", purchased: true },
      });
    }
    if (path === "/api/search/alerts" && route.request().method() === "POST") return route.fulfill({ status: 201, json: { id: "a1", created: true, count: 1 } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Perfect Practice", exact: true })).toBeVisible();
  await expect(page.locator(".gx-pagebar")).toBeHidden();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  await expect(page.locator(".cm-horse-placeholder.is-large")).toBeVisible();
  await expect(page.locator(".cm-gallery-main img")).toHaveCount(0);
  await expect(page.locator(".sc-catalog-block")).toHaveCount(0);
  await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
  await expect(page.getByText("didn't open")).toHaveCount(0);
  // The phone profile is a fixed scrollport. Capture that element once the
  // placeholder has painted, then the full page with the profile back in flow.
  await page.locator(".cm-horse-page").screenshot({ path: `${ART}/hero-catalog-hero-390.png` });
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `signed-in ${width}`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await full(page, "hero-catalog-hero-390-full");

  await page.setViewportSize({ width: 1280, height: 900 });
  await full(page, "hero-catalog-hero-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await full(page, "hero-catalog-nomatch-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await full(page, "hero-catalog-nomatch-1280");

  expect(closeCatalogNames(
    ["Blenheim Palace", "Perfect Pitch", "Practical Joke"],
    ["Perfect Practice", "Golden Boi", "Jess Mas"],
  )).toEqual(["Perfect Pitch"]);

  confirmed = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByText("Heritage Place Yearling")).toBeVisible();
  await expect(catalog.getByText(/Hip 42/)).toBeVisible();
  await expect(catalog.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  const row = await catalog.getByRole("link", { name: "Open catalog page" }).boundingBox();
  expect(Math.round(row?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await catalog.scrollIntoViewIfNeeded();
  await catalog.screenshot({ path: `${ART}/catalog-find-results-390.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await catalog.scrollIntoViewIfNeeded();
  await catalog.screenshot({ path: `${ART}/catalog-find-results-1280.png` });
  await catalog.getByRole("link", { name: "Open catalog page" }).click();
  await expect(page.getByRole("heading", { name: "Perfect Practice", exact: true })).toBeVisible();
  await expect(page.getByText("didn't open")).toHaveCount(0);

  mine = false;
  confirmed = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Perfect Practice", exact: true })).toBeVisible();
  await expect(page.locator(".gx-pagebar")).toBeHidden();
  await expect(page.locator(".sc-catalog-block")).toHaveCount(0);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, "public 390").toBeLessThanOrEqual(1);
});
