import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };

const horses = {
  anonymity: {
    name: "Anonymity", sire: "Tapit", dam: "Stormy Sunday", foaledYear: 2014,
    hit: {
      identity: "exact",
      displayName: "Anonymity",
      hip: "659",
      sale: "December Digital Sale 2026",
      sire: "Tapit",
      dam: "Stormy Sunday",
      foalingYear: 2014,
      officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/9147/anonymity",
      source: "catalog",
      lines: [
        ["Hip", "659"],
        ["Name", "Anonymity"],
        ["Sire", "Tapit"],
        ["Dam", "Stormy Sunday"],
        ["Foaled", "2014"],
        ["Price", "$11,000"],
        ["Buyer", "J Bentworth"],
      ].map(([label, value]) => ({ label, value, sourceUrl: "https://digital.fasigtipton.com/sales/entry/9147/anonymity", fetchedAt: "2026-12-13T23:45:00.000Z" })),
    },
  },
  truge: {
    name: "Truge", sire: "Dialed In", dam: "Reggae Queen", foaledYear: 2014,
    hit: {
      identity: "exact",
      displayName: "Truge",
      hip: "616",
      sale: "December Digital Sale 2026",
      sire: "Dialed In",
      dam: "Reggae Queen",
      foalingYear: 2014,
      officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
      source: "catalog",
      lines: [
        ["Hip", "616"],
        ["Name", "Truge"],
        ["Sire", "Dialed In"],
        ["Dam", "Reggae Queen"],
        ["In foal to", "Rock Your World"],
        ["Price", "$4,000"],
        ["Buyer", "J Bentworth"],
      ].map(([label, value]) => ({ label, value, sourceUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge", fetchedAt: "2026-12-13T23:45:00.000Z" })),
    },
  },
  panther: {
    name: "Panther Island", sire: "Speightstown", dam: "Holiday Blues", foaledYear: 2019,
    hit: {
      identity: "exact",
      note: "Sold as an unnamed yearling",
      displayName: "Panther Island",
      hip: "98",
      sale: "Kentucky October Yearlings",
      sire: "Speightstown",
      dam: "Holiday Blues",
      foalingYear: 2019,
      officialCatalogUrl: "https://www.fasigtipton.com/catalogs/2020/1026/web.pdf",
      source: "catalog",
      lines: [
        ["Hip", "98"],
        ["Sire", "Speightstown"],
        ["Dam", "Holiday Blues"],
        ["Foaled", "2019"],
        ["Why", "Sire, dam, and year match this catalog page. The page does not print this horse's name."],
      ].map(([label, value]) => ({ label, value, sourceUrl: "https://www.fasigtipton.com/catalogs/2020/1026/web.pdf", fetchedAt: "2026-12-13T23:58:00.000Z" })),
    },
  },
} as const;

test("Anonymity, Truge, and Panther Island resolve on the catalog card", async ({ page }) => {
  test.setTimeout(120_000);
  await mkdir(ART, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{animation:none !important;transition:none !important}.gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after{position:static !important}.cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important}";
    document.documentElement.appendChild(style);
  });
  let current: keyof typeof horses = "anonymity";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const horse = horses[current];
    const profile = {
      id: HORSE, ownerId: ME, name: horse.name, breed: "Thoroughbred", sex: "mare", foaledYear: horse.foaledYear,
      color: "Chestnut", sire: horse.sire, dam: horse.dam, status: "breeding", trainer: "", location: "Kentucky",
      description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
      coverImageId: "", stats: null, images: [], records: [],
      owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
    };
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, workoutVideos: false, registryDocumentCenter: false, registryFilings: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: profile } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) {
      return route.fulfill({
        json: {
          pages: [],
          suggestions: [{
            hipIndexId: `hip-${current}`,
            identity: horse.hit.identity,
            status: "confirmed",
            name: horse.hit.displayName,
            hip: horse.hit.hip,
            sale: horse.hit.sale,
            sire: horse.hit.sire,
            dam: horse.hit.dam,
            foalingYear: horse.hit.foalingYear,
            officialUrl: horse.hit.officialCatalogUrl,
          }],
        },
      });
    }
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") return route.fulfill({ json: { q: horse.name, results: [horse.hit], suggestions: [] } });
    if (path.startsWith("/api/catalog-hips/")) {
      return route.fulfill({
        json: path.endsWith("/page")
          ? { built: { identity: "exact", title: horse.name, header: { name: horse.name, sex: "mare", color: "", foaled: String(horse.foaledYear), state: "", sire: horse.sire, dam: horse.dam, source: { sourceUrl: horse.hit.officialCatalogUrl, fetchedAt: "2026-12-13T23:45:00.000Z", from: horse.name } }, bracket: [], sections: [], sectionSources: [], sales: [] } }
          : { id: `hip-${current}`, hip: horse.hit.hip, sire: horse.sire, dam: horse.dam, purchased: true },
      });
    }
    return route.fulfill({ json: {} });
  });

  for (const key of ["anonymity", "truge", "panther"] as const) {
    current = key;
    const horse = horses[key];
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await page.goto(`/community/horses/${HORSE}`);
      const catalog = page.locator(".sc-catalog-block");
      await expect(catalog.locator(".sc-match-kicker", { hasText: "Sale catalog" }).first()).toBeVisible();
      await expect(catalog.getByText("Possible catalog match")).toHaveCount(0);
      await expect(catalog.getByText("Found", { exact: true })).toHaveCount(0);
      await expect(catalog.getByRole("button", { name: /Is this / })).toHaveCount(0);
      await expect(catalog.getByText(`Hip ${horse.hit.hip}`)).toBeVisible();
      await expect(catalog.getByText(`Foaled ${horse.hit.foalingYear}`)).toBeVisible();
      await expect(catalog.getByText("Checking sale catalogs")).toHaveCount(0);
      await expect(catalog.getByRole("textbox")).toHaveCount(0);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(extra, `${key} ${width}`).toBeLessThanOrEqual(1);
      await catalog.screenshot({ path: `${ART}/catalog-${key}-${width}.png` });
    }
  }
});
