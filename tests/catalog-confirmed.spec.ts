import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const MANY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SHANGHAI = "0162226a-4f78-4e28-ba1d-8db635c7fb09";
const HIP = "hip-shanghai-214";
const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member" };

const manyAmbitions = {
  id: MANY,
  ownerId: ME,
  name: "Many Ambitions",
  breed: "Thoroughbred",
  sex: "gelding",
  foaledYear: 2019,
  color: "",
  sire: "Many Rivers",
  dam: "Ambitioness",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  mine: true,
  role: "lead",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
  catalog: { url: null, sale: null, hip: null },
};

const shanghai = {
  ...manyAmbitions,
  id: SHANGHAI,
  name: "Shanghai Tariff",
  foaledYear: 2015,
  sire: "Shanghai Bobby",
  dam: "Star White",
  catalog: { url: "https://www.keeneland.com/sales/catalog/2016/214", sale: "Keeneland September Yearling Sale", hip: "214", book: "2", session: "3" },
  careerSummary: { starts: 23, wins: 6, seconds: 6, thirds: 3, earningsCents: 42694500, status: "found", source: "public_web" },
};

async function mock(page: Page, horse: typeof manyAmbitions | typeof shanghai, confirmed: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, qhCatalogs: true, horseCareerSummary: true });
    if (path === `/api/community/horses/${horse.id}`) return json({ horse });
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path.includes("/sales-history")) return json({ rows: [] });
    if (path.includes("/catalog-pages")) {
      if (!confirmed) return json({ pages: [], suggested: [{ hipIndexId: "hip-possible", sire: horse.sire, dam: horse.dam, sale: "Possible Sale", hip: "1", status: "suggested" }] });
      return json({
        pages: [],
        suggestions: [{
          hipIndexId: HIP,
          identity: "exact",
          status: "confirmed",
          name: "Shanghai Tariff",
          hip: "214",
          sale: "Keeneland September Yearling Sale",
          sire: "Shanghai Bobby",
          dam: "Tariff",
          foalingYear: 2015,
          officialUrl: "https://www.keeneland.com/sales/catalog/2016/214",
        }],
      });
    }
    if (path === `/api/catalog-hips/${HIP}`) return json({ id: HIP, hip: "214", sire: "Shanghai Bobby", dam: "Tariff", purchased: true });
    if (path === `/api/catalog-hips/${HIP}/page`) {
      return json({
        built: {
          identity: "exact",
          title: "Shanghai Tariff",
          header: { name: "Shanghai Tariff", sex: "mare", color: "Bay", foaled: "2015", state: "", sire: "Shanghai Bobby", dam: "Tariff", source: { sourceUrl: "https://www.keeneland.com/sales/catalog/2016/214", fetchedAt: "2026-12-13T00:00:00.000Z", from: "Shanghai Tariff" } },
          bracket: [],
          sections: [],
          sectionSources: [],
          sales: [],
        },
      });
    }
    if (path === "/api/search/catalog") {
      const q = new URL(route.request().url()).searchParams.get("q") ?? "";
      if (/shanghai/i.test(q)) {
        return json({
          q,
          resolveStatus: "ready",
          results: [
            { identity: "exact", displayName: "Shanghai Tariff", hip: "214", sale: "Keeneland September", hipIndexId: HIP, sire: "Shanghai Bobby", dam: "Tariff", matchReason: "name" },
            { identity: "suggested", displayName: "Shanghai Bobby – Tariff", hip: "12", sale: "Keeneland September", hipIndexId: "hip-rel", sire: "Shanghai Bobby", dam: "Tariff", matchReason: "sire_dam" },
          ],
        });
      }
      return json({ q, results: [], suggestions: [], resolveStatus: "miss" });
    }
    if (path === "/api/catalog/recent") return json({ recent: [] });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    return json({});
  });
}

test("a profile with no confirmed catalog renders no catalog section", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, manyAmbitions, false);
  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/community/horses/${MANY}`);
    await expect(page.getByRole("heading", { name: "Many Ambitions", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Sale catalog" })).toHaveCount(0);
    await expect(page.locator(".sc-catalog-block")).toHaveCount(0);
    await expect(page.locator(".hc-catalog-card")).toHaveCount(0);
    await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
    await expect(page.getByText("didn't open")).toHaveCount(0);
    await expect(page.getByText("No catalog page found")).toHaveCount(0);
    await page.screenshot({ path: `${ART}/catalog-none-many-ambitions-${width}.png`, fullPage: true, animations: "disabled" });
  }
});

test("a profile with a confirmed catalog opens it", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, shanghai, true);
  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/community/horses/${SHANGHAI}`);
    await expect(page.getByRole("heading", { name: "Shanghai Tariff", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "View catalog page" })).toHaveAttribute("href", "https://www.keeneland.com/sales/catalog/2016/214");
    await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
    await expect(page.getByText("didn't open")).toHaveCount(0);
    await page.screenshot({ path: `${ART}/catalog-has-shanghai-tariff-${width}.png`, fullPage: true, animations: "disabled" });
  }
  await mock(page, { ...shanghai, catalog: { url: "", sale: "Keeneland September Yearling Sale", hip: "214" } }, true);
  await page.goto(`/community/horses/${SHANGHAI}`);
  await page.getByRole("link", { name: "Open catalog page" }).click();
  await expect(page.getByRole("heading", { name: "Shanghai Tariff", exact: true })).toBeVisible();
  await expect(page.getByText("didn't open")).toHaveCount(0);
});

test("catalog search landing shows confirmed results and a clean no-match", async ({ page }) => {
  await mock(page, shanghai, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Shanghai Tariff");
  await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Shanghai Tariff")).toBeVisible();
  await expect(page.getByText("Shanghai Bobby – Tariff")).toHaveCount(0);
  await page.getByLabel("Horse, sire, or dam").fill("Many Ambitions");
  await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Stayblz could not build this catalog page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Keeneland" })).toHaveCount(0);
  await expect(page.getByText("Official catalogs")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByText("didn't open")).toHaveCount(0);
});
