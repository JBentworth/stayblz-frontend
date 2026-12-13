import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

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

test("hero has no stray back chip, and catalog search covers an unmatched horse", async ({ page }) => {
  test.setTimeout(60_000);
  await mkdir(ART, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{animation:none !important;transition:none !important}";
    document.documentElement.appendChild(style);
  });
  let mine = true;
  let catalogUrl = "";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const params = new URL(route.request().url()).searchParams;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, workoutVideos: false, registryDocumentCenter: false, registryFilings: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: { ...horse, mine } } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) return route.fulfill({ json: { pages: [], suggested: [] } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") {
      catalogUrl = route.request().url();
      const sire = params.get("sire") ?? "";
      const dam = params.get("dam") ?? "";
      if (/omaha beach/i.test(sire) && /blenheim/i.test(dam)) {
        return route.fulfill({
          json: {
            q: `${sire} x ${dam}`,
            results: [{
              hipIndexId: "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8",
              catalogPageId: "",
              source: "index",
              displayName: "Omaha Beach – Blenheim Palace, 2022",
              hip: "155",
              sale: "Kentucky October Yearlings",
              saleDate: "2023-10-23",
              sire: "Omaha Beach",
              dam: "Blenheim Palace",
              foalingYear: 2022,
              matchReason: "sire_dam",
            }],
            suggestions: [],
          },
        });
      }
      return route.fulfill({ json: { q: params.get("name") ?? "", results: [], suggestions: ["Blenheim Palace"] } });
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
  await expect(page.getByRole("button", { name: "Find catalog page" })).toBeVisible();
  await expect(page.locator(".sc-catalog-block.cm-card.gx-glass")).toBeVisible();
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

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Find catalog page" }).click();
  const sheet = page.getByRole("dialog", { name: "Find catalog page" });
  await expect(sheet.getByText("A match is a suggestion, not a confirmed pedigree.")).toBeVisible();
  await expect(sheet.getByText(/Check the spelling, or search by the dam/)).toBeVisible();
  const asked = new URL(catalogUrl);
  expect(asked.searchParams.get("name")).toBe("Perfect Practice");
  expect(asked.searchParams.get("sire")).toBe("Golden Boi");
  expect(asked.searchParams.get("dam")).toBe("Jess Mas");
  expect(asked.searchParams.get("q")).toBeNull();
  await expect(sheet.getByText("Quarter Horse sales are not in Stayblz yet.")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Search by dam" })).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Fasig-Tipton catalogs" })).toBeVisible();
  await expect(sheet.getByText("No results")).toHaveCount(0);
  await expect(sheet.locator("select")).toHaveCount(0);
  const damTap = await sheet.getByRole("button", { name: "Search by dam" }).boundingBox();
  expect(damTap?.height ?? 0).toBeGreaterThanOrEqual(44);
  await sheet.getByRole("button", { name: "Alert me when found" }).click();
  await expect(sheet.getByText("We'll tell you when a page shows up.")).toBeVisible();
  await sheet.evaluate((el) => { el.scrollTop = 0; });
  await page.screenshot({ path: `${ART}/catalog-find-empty-390.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: `${ART}/catalog-find-empty-1280.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await sheet.getByLabel("Sire").fill("Omaha Beach");
  await sheet.getByLabel("Dam").fill("Blenheim Palace");
  await sheet.getByRole("button", { name: "Search", exact: true }).click();
  await expect(sheet.getByText("Suggested match · Not verified")).toBeVisible();
  await expect(sheet.getByRole("link", { name: /Kentucky October Yearlings/ })).toBeVisible();
  await expect(sheet.getByText("Hip 155")).toBeVisible();
  await expect(sheet.getByText("Omaha Beach × Blenheim Palace")).toBeVisible();
  await expect(sheet.getByText("2022")).toBeVisible();
  const row = await sheet.getByRole("link", { name: /Kentucky October Yearlings/ }).boundingBox();
  expect(row?.height ?? 0).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `${ART}/catalog-find-results-390.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: `${ART}/catalog-find-results-1280.png` });

  mine = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Perfect Practice", exact: true })).toBeVisible();
  await expect(page.locator(".gx-pagebar")).toBeHidden();
  await expect(page.getByRole("button", { name: "Find catalog page" })).toBeVisible();
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, "public 390").toBeLessThanOrEqual(1);
});
