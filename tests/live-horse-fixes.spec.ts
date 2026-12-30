import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const MANY = "375abdf5-453b-4fc3-9284-5d1dee0f42ae";
const SHANGHAI = "0162226a-4f78-4e28-ba1d-8db635c7fb09";
const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member" };

/** Stored owner_horses row for Many Ambitions, plus the stored sire name the object payload dropped. */
const many = {
  id: MANY,
  ownerId: ME,
  name: "Many Ambitions",
  breed: "Thoroughbred",
  sex: "gelding",
  foaledYear: 2019,
  color: "",
  sire: { studFee: "", location: "" },
  sireName: "Many Rivers",
  dam: "Ambitioness",
  damSire: "",
  status: "racing",
  trainer: "Michael L Pierce",
  location: "",
  description: "",
  mine: true,
  role: "lead",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
};

const shanghai = {
  id: SHANGHAI,
  ownerId: ME,
  name: "Shanghai Tariff",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2015,
  color: "Dk B/Br",
  sire: "Shanghai Bobby",
  dam: "Star White",
  damSire: "Naevus",
  status: "breeding",
  trainer: "James P. DiVito",
  location: "Kentucky",
  description: "",
  mine: true,
  role: "lead",
  stats: { starts: 23, wins: 6, places: 6, shows: 3, earningsCents: 42694500, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
  covering: { status: "not_mated" },
  catalog: { url: "https://secure.keeneland.com/sales/k326/pdfs/2746.pdf", sale: "Keeneland November 2026 Breeding Stock Sale", hip: "2746" },
  careerSummary: { starts: 23, wins: 6, seconds: 6, thirds: 3, earningsCents: 42694500, status: "found", source: "owner" },
};

async function mock(page: Page, horse: Record<string, unknown>, opts: { signedIn?: boolean; fillLookup?: boolean } = {}) {
  let loads = 0;
  await page.addInitScript((signedIn) => {
    localStorage.setItem("stayblz.theme", "light");
    if (signedIn) localStorage.setItem("stayblz.session", "1");
  }, opts.signedIn !== false);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return opts.signedIn === false ? json({ error: "Sign in" }, 401) : json({ user, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, catalogPaywall: true });
    if (path === `/api/community/horses/${horse.id}`) {
      loads += 1;
      if (opts.fillLookup && loads > 1) return json({ horse: { ...horse, lookupStatus: "not_found" } });
      return json({ horse });
    }
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path.includes("/catalog-pages")) return json({ pages: [], suggested: [] });
    if (path.includes("/sales-history")) return json({ rows: [] });
    if (path === "/api/catalog/built") return json({ error: "Open this catalog page from its sale.", code: "catalog_paywall" }, 403);
    if (path === "/api/search/catalog") {
      return json({
        resolveStatus: "ready",
        results: [
          { identity: "exact", displayName: "Shanghai Tariff", hip: "2643", sale: "Keeneland November 2025 Breeding Stock Sale", saleDate: "2025-11-04", sire: "Shanghai Bobby", dam: "Star White", hipIndexId: "hip-2643", foalingYear: "2015" },
          { identity: "exact", displayName: "Shanghai Tariff", hip: "2746", sale: "Keeneland November 2026 Breeding Stock Sale", saleDate: "2026-11-02", sire: "Shanghai Bobby", dam: "Star White", hipIndexId: "hip-2746", foalingYear: "2015" },
        ],
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    return json({});
  });
}

test("Many Ambitions keeps the stored sire Many Rivers", async ({ page }) => {
  await mock(page, many);
  await page.goto(`/community/horses/${MANY}`);
  await expect(page.getByRole("heading", { name: "Many Ambitions", level: 1 })).toBeVisible();
  await expect(page.locator(".horse-pedigree-line")).toContainText("Many Rivers x Ambitioness");
  await expect(page.getByText("Into Mischief")).toHaveCount(0);
  await expect(page.getByText("out of Ambitioness")).toHaveCount(0);
  await expect(page.locator(".cm-horse-sub")).toContainText("Gelding");
  await expect(page.locator("#horse-details").getByText("In foal")).toHaveCount(0);
});

test("Shanghai Tariff shows one catalog link and Not bred", async ({ page }) => {
  await mock(page, shanghai);
  await page.goto(`/community/horses/${SHANGHAI}`);
  await expect(page.getByRole("heading", { name: "Shanghai Tariff", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "View catalog page" })).toHaveCount(1);
  await expect(page.locator("#horse-details dd", { hasText: "Not bred" })).toBeVisible();
  await expect(page.getByText("not_mated")).toHaveCount(0);
});

test("the signed-out unlock card uses the profile catalog hip", async ({ page }) => {
  await mock(page, shanghai, { signedIn: false });
  await page.goto(`/auction/catalog/built?name=Shanghai%20Tariff&sire=Shanghai%20Bobby&dam=Star%20White&year=2015&horseId=${SHANGHAI}`);
  await expect(page.getByRole("heading", { name: "Shanghai Tariff" })).toBeVisible();
  await expect(page.getByText("Keeneland November 2026 Breeding Stock Sale")).toBeVisible();
  await expect(page.getByText("Hip 2746")).toBeVisible();
  await expect(page.getByText("Hip 2643")).toHaveCount(0);
});

test("an unknown career card updates after the lookup fills", async ({ page }) => {
  await mock(page, { ...many, careerSummary: undefined, lookupStatus: undefined }, { fillLookup: true });
  await page.goto(`/community/horses/${MANY}`);
  await expect(page.getByText("Not loaded yet").first()).toBeVisible();
  await expect(page.getByText("Race record not found").first()).toBeVisible({ timeout: 12_000 });
  await expect(page.locator(".hc-career").getByText("Not loaded yet")).toHaveCount(0);
});
