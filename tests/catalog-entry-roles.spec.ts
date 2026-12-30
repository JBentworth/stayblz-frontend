import { expect, test, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "99999999-9999-4999-8999-999999999999";
const HORSE = "22222222-2222-4222-8222-222222222222";
const SIRE = "44444444-4444-4444-8444-444444444444";
const STALLION = "33333333-3333-4333-8333-333333333333";
const SALE = "sale-659";
const ART = "/opt/cursor/artifacts";
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));
const tapitBuilt = {
  ...anonymity,
  title: "Tapit",
  header: { ...anonymity.header, name: "Tapit" },
  sales: [],
  profiles: {},
};

function builtFor(name: string) {
  const page = name === "Tapit" ? tapitBuilt : { ...anonymity, profiles: { sire: `/community/horses/${SIRE}` } };
  return page;
}

function horseJson(id: string, name: string, opts: { mine?: boolean; granted?: boolean; catalog?: boolean; description?: string; registryDocumented?: boolean } = {}) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: name === "Tapit" ? 2001 : 2014,
    color: "Chestnut",
    sire: name === "Tapit" ? "Pulpit" : "Tapit",
    dam: name === "Tapit" ? "Tap Your Heels" : "Stormy Sunday",
    status: "breeding",
    trainer: "",
    location: "Kentucky",
    description: opts.description ?? "",
    owned: !!opts.registryDocumented,
    registryDocumented: !!opts.registryDocumented,
    mine: !!opts.mine,
    granted: !!opts.granted,
    role: opts.mine ? "lead" : null,
    visibility: opts.mine ? "members" : undefined,
    catalog: opts.catalog !== false,
    coverImageId: "",
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    images: [],
    records: [],
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: !!opts.mine },
  };
}

function stallion(mine: boolean) {
  return {
    id: STALLION,
    name: "Tapit",
    breed: "thoroughbred",
    foaled: 2001,
    color: "",
    heightIn: null,
    country: "US",
    sire: "Pulpit",
    dam: "Tap Your Heels",
    damSire: "",
    farm: "",
    location: "",
    region: "",
    seasonYear: 2026,
    fee: null,
    feeCurrency: "USD",
    feeTerms: "",
    availability: "",
    methods: [],
    firstSeason: null,
    ownerName: "Demo Owner",
    raceRecord: {},
    featured: false,
    saves: 0,
    saved: false,
    mine,
    status: "published",
    cover: null,
    photoCount: 0,
    videoCount: 0,
    publishedAt: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
    registry: "",
    registration: "",
    feeNote: "",
    bookingFee: null,
    shippingNote: "",
    programs: "",
    pedigree: {},
    highlights: [],
    genetics: {},
    fertilityRate: null,
    fertilityNote: "",
    description: "",
    inquiriesOpen: false,
    racingHorseId: null,
    racing: null,
    hiddenReason: "",
    media: [],
    documents: [],
    owner: null,
    offspring: {
      named: 1,
      runners: 1,
      winners: 0,
      stakesWinners: 0,
      starts: 1,
      wins: 0,
      places: 0,
      shows: 0,
      earnings: [],
      surfaces: [],
      winDistance: null,
      from: null,
      to: null,
      top: [{
        id: "foal-1",
        name: "Anonymity",
        foaled: 2014,
        sex: "mare",
        sire: "Tapit",
        dam: "Stormy Sunday",
        damSire: "Sir Cat",
        starts: 1,
        wins: 0,
        places: 0,
        shows: 0,
        stakesWins: 0,
        lastRun: null,
        catalog: true,
      }],
    },
  };
}

function catalogHit(name: string) {
  const built = builtFor(name);
  return {
    q: name,
    results: [{
      identity: "exact",
      note: "",
      displayName: name,
      hip: "659",
      sale: "December Digital Sale 2026",
      sire: "Tapit",
      dam: "Stormy Sunday",
      foalingYear: 2014,
      catalogPageId: "page-1",
      matchReason: "name",
      source: "catalog",
      officialCatalogUrl: built.header.source.sourceUrl,
      built,
      lines: [],
    }],
    suggestions: [],
  };
}

async function fulfill(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, json: body });
}

async function install(page: Page, who: "visitor" | "member" | "owner", breeding: "open" | "refused") {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  let catalogName = "Anonymity";
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      if (who === "visitor") return fulfill(route, { error: "Sign in." }, 401);
      const id = who === "owner" ? ME : OTHER;
      return fulfill(route, { user: { id, username: who, displayName: who === "owner" ? "Demo Owner" : "Other Member", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") {
      return fulfill(route, { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, stallionBreedingReport: true });
    }
    if (path === "/api/catalog/built") {
      const name = url.searchParams.get("name") || "Anonymity";
      if (url.searchParams.get("private") === "notes") return fulfill(route, { error: "Only the owner can see private catalog notes." }, 403);
      return fulfill(route, { built: builtFor(name) });
    }
    if (path === "/api/search/catalog") {
      catalogName = url.searchParams.get("name") || url.searchParams.get("q") || catalogName;
      return fulfill(route, catalogHit(catalogName));
    }
    if (/^\/api\/catalog-hips\/[^/]+$/.test(path)) {
      const tapit = path.includes("page-tapit");
      return fulfill(route, { id: tapit ? "page-tapit" : "page-1", hip: "659", saleName: "December Digital Sale 2026", purchased: true, sire: tapit ? "Pulpit" : "Tapit", dam: tapit ? "Tap Your Heels" : "Stormy Sunday" });
    }
    if (/^\/api\/catalog-hips\/[^/]+\/page$/.test(path)) {
      return fulfill(route, { built: builtFor(path.includes("page-tapit") ? "Tapit" : catalogName) });
    }
    if (path === `/api/community/horses/${HORSE}`) return fulfill(route, { horse: horseJson(HORSE, "Anonymity", { mine: who === "owner", granted: false }) });
    if (path === `/api/community/horses/${SIRE}`) return fulfill(route, { horse: horseJson(SIRE, "Tapit", { mine: false, granted: false }) });
    if (path === "/api/community/me") return fulfill(route, { person: who === "visitor" ? null : { id: who === "owner" ? ME : OTHER, name: "Member", followers: 0 }, settings: {} });
    if (path.includes("/horses") && path.endsWith("/horses") && path.includes("/people/")) {
      const mine = who === "owner";
      return fulfill(route, {
        horses: mine ? [
          horseJson(HORSE, "Anonymity", { mine: true, catalog: true }),
          horseJson("55555555-5555-4555-8555-555555555555", "Plain", { mine: true, catalog: false }),
          horseJson(SIRE, "Tapit", { mine: true, catalog: false, registryDocumented: true }),
        ] : [],
        restricted: false,
      });
    }
    if (path === `/api/public/stallions/${STALLION}` || path === `/api/stallions/${STALLION}`) return fulfill(route, { stallion: stallion(who === "owner") });
    if (path === `/api/public/stallions/${STALLION}/breeding-report`) return fulfill(route, { exists: true });
    if (path.startsWith(`/api/stallions/${STALLION}/breeding-reports`)) {
      if (breeding === "refused") return fulfill(route, { error: "Not your report." }, 403);
      return fulfill(route, {
        access: "owner",
        stallion: { id: STALLION, name: "Tapit", breed: "thoroughbred" },
        seasonYear: 2026,
        registry: "JC",
        documentKey: "jc-report",
        form: "Report of Mares Bred",
        deadline: "November 30",
        deadlineSource: "https://example.test/deadline",
        onlineUrl: null,
        fillable: true,
        breedingMethods: ["live_cover"],
        fees: [],
        feeNote: "",
        submission: { methods: [] },
        candidates: [],
        report: {
          id: "report-1",
          status: "draft",
          mares: [{ name: "Anonymity", registrationNumber: "", ownerOfRecord: "Demo Owner", method: "live_cover", confirmed: true, coverStart: null, coverEnd: null, catalog: true, sire: "Tapit", dam: "Stormy Sunday", foaled: 2014 }],
        },
      });
    }
    if (path === "/api/stallions/mares") {
      if (who !== "owner") return fulfill(route, { mares: [] });
      return fulfill(route, {
        mares: [{
          id: "mare-1",
          name: "Anonymity",
          breed: "thoroughbred",
          foaled: 2014,
          registration: "",
          pedigree: { s: "Tapit", d: "Stormy Sunday" },
          genetics: {},
          catalog: true,
          color: "Chestnut",
          notes: "barn only",
          updatedAt: "2026-12-01T00:00:00.000Z",
        }],
      });
    }
    if (path === "/api/auction/sales") {
      return fulfill(route, { sales: [{ id: SALE, name: "December Digital Sale 2026", breed: "thoroughbred", year: 2026 }] });
    }
    if (path.startsWith(`/api/auction/sales/${SALE}/hips`)) {
      return fulfill(route, { hips: [{ id: "hip-1", hip: "659", horse_name: "Anonymity", sire: "Tapit", dam: "Stormy Sunday", foaling_year: 2014, catalog: true, status: "sold" }] });
    }
    if (path === `/api/horses/${HORSE}/sales-history`) {
      return fulfill(route, {
        rows: [{
          id: "hist-1",
          sale: { name: "December Digital Sale 2026", breed: "thoroughbred", year: 2026 },
          hip: "659",
          horse_name: "Anonymity",
          sire: "Tapit",
          dam: "Stormy Sunday",
          catalog: true,
          status: "sold",
        }],
      });
    }
    if (path.includes("/catalog-pages")) {
      const tapit = path.includes(SIRE);
      return fulfill(route, {
        pages: [],
        suggestions: [{
          hipIndexId: tapit ? "page-tapit" : "page-1",
          identity: "exact",
          status: "confirmed",
          name: tapit ? "Tapit" : "Anonymity",
          hip: "659",
          sale: "December Digital Sale 2026",
          sire: tapit ? "Pulpit" : "Tapit",
          dam: tapit ? "Tap Your Heels" : "Stormy Sunday",
          foalingYear: tapit ? 2001 : 2014,
          officialUrl: builtFor(tapit ? "Tapit" : "Anonymity").header.source.sourceUrl,
        }],
      });
    }
    if (path.includes("/posts") || path.includes("horse-invites") || path.includes("/sales-history")) {
      return fulfill(route, path.includes("invites") ? { invites: [] } : path.includes("sales") ? { rows: [] } : { posts: [], next: null });
    }
    if (path.includes("/search")) return fulfill(route, { people: [], horses: [] });
    return fulfill(route, {});
  });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: true });
}

async function openCatalog(page: Page, linkName: string | RegExp, backUrl: RegExp, shotName: string, url: RegExp = /\/auction\/catalog\/built/) {
  const link = page.getByRole("link", { name: linkName }).first();
  await expect(link).toBeVisible();
  await shot(page, shotName);
  await link.click();
  await expect(page).toHaveURL(url);
  await expect(page.locator(".sc-title h1")).toHaveText("Anonymity");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(backUrl);
}

test("catalog entry points open the same page and Back returns", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await install(page, "owner", "open");

  await page.goto(`/community/horses/${HORSE}`);
  await openCatalog(page, "Open catalog page", new RegExp(`/community/horses/${HORSE}$`), "catalog-entry-profile-390", /\/auction\/catalog\/hip\/page-1/);

  await page.goto("/account/horses");
  await expect(page.getByRole("link", { name: "Catalog page" })).toHaveCount(1);
  await openCatalog(page, "Catalog page", /\/account\/horses$/, "catalog-entry-my-horses-390");

  await page.goto(`/auctions/${SALE}`);
  await openCatalog(page, "Hip 659", new RegExp(`/auctions/${SALE}$`), "catalog-entry-auction-390");

  await page.getByRole("button", { name: "Open search" }).click();
  await page.getByRole("combobox", { name: "Search members, horses and racing records" }).fill("Anonymity");
  // The "see all members" row also contains the query. Wait for the catalog hit itself.
  const suggestion = page.getByRole("group", { name: "Sale catalogs" }).getByRole("option", { name: /Anonymity/ });
  await expect(suggestion).toBeVisible();
  await shot(page, "catalog-entry-search-390");
  await suggestion.click();
  await expect(page).toHaveURL(/\/auction\/catalog\/hip\/page-1/);
  await expect(page.locator(".sc-title h1")).toHaveText("Anonymity");
  await shot(page, "catalog-entry-built-390");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\//);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/auctions/${SALE}`);
  const search = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await search.click();
  await search.fill("Anonymity");
  const suggestionWide = page.getByRole("group", { name: "Sale catalogs" }).getByRole("option", { name: /Anonymity/ });
  await expect(suggestionWide).toBeVisible();
  await shot(page, "catalog-entry-search-1280");
  await suggestionWide.click();
  await expect(page).toHaveURL(/\/auction\/catalog\/hip\/page-1/);
  await expect(page.locator(".sc-title h1")).toHaveText("Anonymity");
  await shot(page, "catalog-entry-built-1280");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/auctions/${SALE}$`));

  await page.goto(`/stallions/${STALLION}`);
  await openCatalog(page, "Catalog page", new RegExp(`/stallions/${STALLION}$`), "catalog-entry-offspring-390");

  await page.goto("/stallions/mares");
  await openCatalog(page, "Catalog page", /\/stallions\/mares$/, "catalog-entry-mares-390");

  await page.goto(`/stallions/${STALLION}`);
  await expect(page.getByText("Anonymity").first()).toBeVisible();
  await shot(page, "catalog-entry-breeding-390");
  await page.locator(".br-mare").getByRole("link", { name: "Catalog page" }).click();
  await expect(page).toHaveURL(/\/auction\/catalog\/built/);
  await expect(page.locator(".sc-title h1")).toHaveText("Anonymity");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/stallions/${STALLION}$`));

  await page.goto(`/community/horses/${HORSE}`);
  await openCatalog(page, /December Digital Sale 2026, hip 659/, new RegExp(`/community/horses/${HORSE}$`), "catalog-entry-sales-390");

  await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday&year=2014&from=/community");
  const sire = page.locator(".sc-ped, .sc-stack").getByRole("link", { name: "Tapit" }).filter({ visible: true }).first();
  await expect(sire).toBeVisible();
  await shot(page, "catalog-entry-bracket-390");
  await sire.click();
  await expect(page.locator("h1").filter({ hasText: "Tapit" })).toBeVisible();
  await page.getByRole("link", { name: "Open catalog page" }).click();
  await expect(page).toHaveURL(/\/auction\/catalog\/hip\/page-tapit/);
  await expect(page.locator(".sc-title h1")).toHaveText("Tapit");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/community/horses/${SIRE}$`));
});

test("a visitor and a non-owner member do not see private entry points", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });

  await install(page, "visitor", "refused");
  await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday&year=2014");
  await expect(page.locator(".sc-title h1")).toHaveText("Anonymity");
  await expect(page.getByText("$11,000")).toBeVisible();
  await expect(page.getByText("J Bentworth")).toBeVisible();
  await expect(page.getByText("Stable note")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toHaveCount(0);
  await expect(page.getByText("Secret Mare")).toHaveCount(0);
  await shot(page, "catalog-role-visitor-390");

  await page.goto(`/stallions/${STALLION}`);
  await expect(page.getByRole("link", { name: "Catalog page" })).toBeVisible();
  await expect(page.getByText("Secret Mare")).toHaveCount(0);
  await expect(page.getByText("barn only")).toHaveCount(0);
  await shot(page, "catalog-role-visitor-stallion-390");

  await install(page, "member", "refused");
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toBeVisible();
  await expect(page.getByText("Stable note")).toHaveCount(0);
  await expect(page.getByText("Add to My Horses")).toHaveCount(0);
  await shot(page, "catalog-role-member-390");

  await page.goto("/stallions/mares");
  await expect(page.getByText("Secret Mare")).toHaveCount(0);
  await expect(page.getByText("barn only")).toHaveCount(0);
  await shot(page, "catalog-role-member-mares-390");

  await page.goto(`/stallions/${STALLION}`);
  await expect(page.getByText("Secret Mare")).toHaveCount(0);
  await expect(page.locator(".br-mare")).toHaveCount(0);
  await shot(page, "catalog-role-member-breeding-390");
});
