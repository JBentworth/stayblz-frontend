import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ARTIFACTS = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "0e0c26eb-ead1-4e28-878e-c8bef6bc4c83";
const HIP = "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8";
const OFFICIAL = "https://digital.fasigtipton.com/sales/entry/9147/anonymity";
const RACING_ID = "h0000001-0000-4000-8000-000000000099";

const owner = {
  id: ME,
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "jason@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Jason", lastName: "Berry", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const visitor = {
  ...owner,
  id: "33333333-3333-4333-8333-333333333333",
  username: "rita",
  displayName: "Rita Fan",
  email: "rita@example.test",
  profile: { ...owner.profile, firstName: "Rita", lastName: "Fan", racingRole: "fan" },
};

function ffId(payload: Record<string, unknown>) {
  return `ff_${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
}

const CLASSIC = ffId({
  code: "gallops",
  name: "Classic Legacy (KY)",
  breed: "Thoroughbred",
  trainer: "Cipriano Contreras",
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  starts: 4,
  wins: 1,
  places: 1,
  log: 4,
});

const PHOTO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect width="800" height="600" fill="#8aa090"/>
  <rect y="360" width="800" height="240" fill="#6d7f62"/>
  <rect x="0" y="0" width="18" height="600" fill="#f4f7f5"/>
  <rect x="782" y="0" width="18" height="600" fill="#f4f7f5"/>
  <ellipse cx="430" cy="310" rx="210" ry="78" fill="#5b4636"/>
  <circle cx="250" cy="250" r="42" fill="#5b4636"/>
  <text x="28" y="48" fill="#f4f7f5" font-size="28" font-family="sans-serif">Mocked photo</text>
  <text x="28" y="300" fill="#1d2a24" font-size="28" font-family="sans-serif">LEFT</text>
  <text x="690" y="300" fill="#1d2a24" font-size="28" font-family="sans-serif">RIGHT</text>
</svg>`;

function anonymityHorse(mine: boolean) {
  return {
    id: HORSE,
    ownerId: ME,
    name: "Anonymity",
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2014,
    color: "Chestnut",
    sire: "Tapit",
    dam: "Stormy Sunday",
    status: "breeding",
    trainer: "",
    location: "Kentucky",
    description: "",
    owned: false,
    registryDocumented: false,
    mine,
    role: mine ? "lead" : "visitor",
    visibility: "members",
    coverImageId: "img-1",
    stats: { starts: 10, wins: 3, places: 5, shows: 2, earningsCents: 32420000, lastRace: "2024-06-01" },
    images: [
      { id: "img-1", kind: "photo" },
      { id: "img-2", kind: "photo" },
      { id: "img-3", kind: "photo" },
      { id: "img-4", kind: "photo" },
      { id: "img-5", kind: "photo" },
      { id: "img-6", kind: "photo" },
    ],
    records: [
      { id: "r1", raceDate: "2024-06-01", track: "Churchill Downs", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 1, fieldSize: 8, earningsCents: 5400000, notes: "" },
      { id: "r2", raceDate: "2024-05-20", track: "Churchill Downs", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 1, fieldSize: 8, earningsCents: 5400000, notes: "" },
      { id: "r3", raceDate: "2024-05-01", track: "Keeneland", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 1, fieldSize: 9, earningsCents: 5400000, notes: "" },
      { id: "r4", raceDate: "2024-04-20", track: "Keeneland", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 2, fieldSize: 9, earningsCents: 1800000, notes: "" },
      { id: "r5", raceDate: "2024-04-01", track: "Keeneland", raceName: "Allowance", distance: "6.5f", surface: "dirt", finish: 2, fieldSize: 8, earningsCents: 1800000, notes: "" },
      { id: "r6", raceDate: "2024-03-20", track: "Oaklawn Park", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 2, fieldSize: 8, earningsCents: 1800000, notes: "" },
      { id: "r7", raceDate: "2024-03-01", track: "Oaklawn Park", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 2, fieldSize: 8, earningsCents: 1800000, notes: "" },
      { id: "r8", raceDate: "2024-02-20", track: "Oaklawn Park", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 2, fieldSize: 9, earningsCents: 1800000, notes: "" },
      { id: "r9", raceDate: "2024-02-01", track: "Fair Grounds", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 3, fieldSize: 8, earningsCents: 900000, notes: "" },
      { id: "r10", raceDate: "2024-01-15", track: "Fair Grounds", raceName: "Allowance", distance: "6.5f", surface: "dirt", finish: 3, fieldSize: 8, earningsCents: 900000, notes: "" },
    ],
    owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: mine },
  };
}

async function mockOwned(page: Page, opts: { mine?: boolean; theme?: "light" | "dark"; photos?: boolean } = {}) {
  const mine = opts.mine ?? true;
  const photos = opts.photos ?? true;
  const user = mine ? owner : visitor;
  await page.addInitScript((theme) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", theme);
  }, opts.theme ?? "light");
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user, passSeconds: 3600 } });
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          catalogLookup: true,
          catalogAnyHorse: true,
          ownershipStates: true,
          workoutVideos: true,
          nominationsCalendar: false,
          registryDocumentCenter: false,
        },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === `/api/community/horses/${HORSE}`) {
      const horse = anonymityHorse(mine);
      if (!photos) {
        horse.images = [];
        horse.coverImageId = "";
      }
      return route.fulfill({ json: { horse } });
    }
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === `/api/horses/${HORSE}/catalog-pages`) return route.fulfill({ json: { pages: [], suggestions: [] } });
    if (path === "/api/search/catalog") {
      return route.fulfill({
        json: {
          q: "Anonymity",
          results: [{
            hipIndexId: HIP,
            identity: "exact",
            displayName: "Anonymity",
            hip: "659",
            sale: "December Digital Sale 2026",
            sire: "Tapit",
            dam: "Stormy Sunday",
            foalingYear: 2014,
            officialCatalogUrl: OFFICIAL,
            source: "catalog",
            lines: [
              { label: "Price", value: "$11,000", sourceUrl: OFFICIAL, fetchedAt: "2026-12-13T23:45:00.000Z" },
              { label: "Buyer", value: "J Bentworth", sourceUrl: OFFICIAL, fetchedAt: "2026-12-13T23:45:00.000Z" },
            ],
          }],
          suggestions: [],
        },
      });
    }
    if (path.startsWith("/api/community/media/horse/")) {
      return route.fulfill({ contentType: "image/svg+xml", body: PHOTO_SVG });
    }
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    return route.fulfill({ json: {} });
  });
}

async function mockFollowed(page: Page, opts: { theme?: "light" | "dark"; racing?: boolean } = {}) {
  await page.addInitScript((theme) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", theme);
  }, opts.theme ?? "light");
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: visitor } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: "on" } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: CLASSIC,
          name: "Classic Legacy (KY)",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          sex: "Gelding",
          age: "5 yrs",
          color: "Bay",
          starts: 4,
          wins: 1,
          code: "gallops",
          careerStats: { starts: 4, wins: 1, earningsUsd: 48200 },
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          statsWindow: "career",
          careerStats: { starts: 4, wins: 1, earningsUsd: 48200 },
          races: [
            { date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 1, fieldSize: 8, distance: "6.5f", surface: "dirt", raceClass: "Allowance", purse: 90000, earningsUsd: 54000 },
            { date: "2026-10-11", track: "Keeneland", raceNumber: 7, finish: 2, fieldSize: 9, distance: "6f", surface: "dirt", raceClass: "Allowance", purse: 80000 },
          ],
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: {
          id: CLASSIC,
          name: "Classic Legacy (KY)",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Cipriano Contreras",
          sire: "Into Mischief",
          dam: "Distorted Legacy",
          sex: "Gelding",
          age: "5 yrs",
          starts: 4,
          wins: 1,
          code: "gallops",
          careerStats: { starts: 4, wins: 1, earningsUsd: 48200 },
        },
      });
    }
    if (path === `/api/public/racing/horses/${RACING_ID}`) {
      return route.fulfill({
        json: {
          horse: { id: RACING_ID, name: "Harbour Light", country: "IRE", foaled: 2019, sex: "mare", color: "Chestnut", sire: "Sea The Stars", dam: "Quiet Bay", damSire: "Galileo", breeder: "", breed: "thoroughbred" },
          stats: { starts: 2, wins: 1, places: 0, shows: 1, earnings: 12000, currency: "USD" },
          starts: [
            { runnerId: "r1", raceId: "race-1", dayId: "d1", date: "2026-10-05", track: "Santa Anita", trackCode: "SA", race: 5, raceName: "Allowance", type: "allowance", grade: null, status: "official", distance: "6.5f", surface: "dirt", horse: { id: RACING_ID, name: "Harbour Light" }, jockey: null, trainer: { id: "t1", name: "Tess Trainer", kind: "trainer" }, owner: null, program: "3", scratched: false, finish: 1, lengths: null, odds: 4, earnings: 7200, field: 8 },
          ],
          workouts: [],
          history: [],
        },
      });
    }
    if (path === "/api/my-racing/follows/state") return route.fulfill({ json: { state: { horse: true, family: false, person: false, relatives: 0, total: 1 } } });
    if (path === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function noOverflow(page: Page, widths = [390, 768, 1280, 1440, 1920]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: width >= 1920 ? 1080 : width >= 1280 ? 800 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
  }
}

async function heroRowBalanced(page: Page) {
  const gallery = await page.locator(".cm-gallery").boundingBox();
  const identity = await page.locator(".cm-horse-identity").boundingBox();
  expect(gallery && identity).toBeTruthy();
  if (!gallery || !identity) return;
  const galleryBottom = gallery.y + gallery.height;
  const identityBottom = identity.y + identity.height;
  const media = page.locator(".cm-gallery-main, .ch-gallery-empty").first();
  const mediaBox = await media.boundingBox();
  expect(mediaBox).toBeTruthy();
  if (!mediaBox) return;
  const thumbs = page.locator(".cm-thumbs");
  const thumbsBox = (await thumbs.count()) ? await thumbs.boundingBox() : null;
  const mediaBottom = thumbsBox ? thumbsBox.y + thumbsBox.height : mediaBox.y + mediaBox.height;
  expect(galleryBottom - mediaBottom, "blank space under gallery media").toBeLessThanOrEqual(12);
  const photo = page.locator(".cm-gallery-main");
  if (await photo.count()) {
    const photoBox = await photo.boundingBox();
    expect(photoBox).toBeTruthy();
    if (!photoBox) return;
    const ratio = photoBox.width / photoBox.height;
    expect(ratio, `photo container aspect ${ratio.toFixed(3)}`).toBeGreaterThan(1.2);
    expect(ratio, `photo container aspect ${ratio.toFixed(3)}`).toBeLessThan(1.5);
    expect(identityBottom - galleryBottom, "identity taller than photo row").toBeLessThanOrEqual(12);
  } else {
    expect(Math.abs(galleryBottom - identityBottom), `gallery/identity bottoms ${galleryBottom} vs ${identityBottom}`).toBeLessThanOrEqual(12);
    expect(mediaBox.width / mediaBox.height, "initials panel stays landscape").toBeGreaterThan(1.15);
  }
  const catalog = page.locator(".cm-horse-hero .sc-catalog-block");
  if (await catalog.count()) {
    const catalogBox = await catalog.boundingBox();
    expect(catalogBox).toBeTruthy();
    if (catalogBox) expect(catalogBox.y, "catalog sits below the photo").toBeGreaterThan(mediaBottom - 1);
  }
}

async function shot(page: Page, name: string) {
  await mkdir(ARTIFACTS, { recursive: true });
  const horsePage = page.locator(".cm-horse-page");
  if (await horsePage.count()) {
    await horsePage.evaluate((node) => {
      node.scrollTop = 0;
    });
  }
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png` });
  await page.screenshot({ path: `${ARTIFACTS}/${name}-full.png`, fullPage: true });
}

test("owned Anonymity hero stays balanced with photos and catalog links", async ({ page }) => {
  test.setTimeout(90_000);
  await mockOwned(page, { mine: true, theme: "light" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  await expect(page.locator(".cm-big-stats")).toContainText("$324,200");
  await expect(page.locator(".cm-big-stats")).toContainText("10");
  await expect(page.locator(".cm-big-stats")).toContainText("3-5-2");
  await expect(page.locator(".cm-big-stats")).toContainText("30%");
  await expect(page.locator(".cm-itm")).toContainText("100%");
  await expect(page.locator(".cm-thumbs [role='listitem']")).toHaveCount(6);
  await expect(page.locator(".sc-catalog-block")).toBeVisible();
  await heroRowBalanced(page);
  await shot(page, "mocked-anonymity-hero-1920-light");

  await page.setViewportSize({ width: 1280, height: 800 });
  await heroRowBalanced(page);
  await shot(page, "mocked-anonymity-hero-1280-light");

  await mockOwned(page, { mine: true, theme: "dark" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true, level: 1 })).toBeVisible();
  await heroRowBalanced(page);
  await shot(page, "mocked-anonymity-hero-1280-dark");

  await mockOwned(page, { mine: true, theme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true, level: 1 })).toBeVisible();
  await shot(page, "mocked-anonymity-hero-390-light");
  await noOverflow(page);
});

test("signed-in visitor sees the owned profile without owner-only catalog actions missing layout", async ({ page }) => {
  await mockOwned(page, { mine: false, theme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Care" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edit horse/ })).toHaveCount(0);
  await heroRowBalanced(page);
  await noOverflow(page);
});

test("followed Classic Legacy without a photo keeps a compact initials panel", async ({ page }) => {
  test.setTimeout(90_000);
  await mockFollowed(page, { theme: "light" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await expect(page.locator(".ch-gallery-empty")).toBeVisible();
  await expect(page.getByRole("link", { name: "Care" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edit horse/ })).toHaveCount(0);
  await heroRowBalanced(page);
  const empty = await page.locator(".ch-gallery-empty").boundingBox();
  expect(empty && empty.height).toBeLessThan(420);
  await shot(page, "mocked-classic-legacy-hero-1920-light");

  await page.setViewportSize({ width: 1280, height: 800 });
  await heroRowBalanced(page);
  await shot(page, "mocked-classic-legacy-hero-1280-light");

  await mockFollowed(page, { theme: "dark" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".ch-gallery-empty")).toBeVisible();
  await heroRowBalanced(page);
  await shot(page, "mocked-classic-legacy-hero-1280-dark");

  await mockFollowed(page, { theme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await shot(page, "mocked-classic-legacy-hero-390-light");

  await mockFollowed(page, { theme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${CLASSIC}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { name: "Classic Legacy (KY)" })).toBeVisible();
  await expect(page.locator(".ch-gallery-empty")).toBeVisible();
  await shot(page, "mocked-classic-legacy-hero-390-dark");
  await noOverflow(page);
});

test("racing horse profile hero stays balanced", async ({ page }) => {
  await mockFollowed(page, { theme: "light", racing: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/racing/horses/${RACING_ID}`);
  await expect(page.getByRole("heading", { name: "Harbour Light (IRE)" })).toBeVisible();
  await expect(page.locator(".cm-horse-hero")).toBeVisible();
  await expect(page.locator(".ch-gallery-empty")).toBeVisible();
  await heroRowBalanced(page);
  await shot(page, "mocked-racing-horse-hero-1280-light");
  await noOverflow(page);
});
