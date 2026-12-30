import { expect, test, type Page } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID_MINE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const card = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  breed: "thoroughbred",
  foaled: 2017,
  color: "Bay",
  heightIn: 65,
  country: "US",
  sire: "Northern Ledger",
  dam: "Quiet Line",
  damSire: "Big Sire",
  farm: "Hillcrest Farm",
  location: "Versailles, Kentucky",
  region: "US-KY",
  seasonYear: 2026,
  fee: 750000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2022,
  ownerName: "Olive Owner",
  raceRecord: { starts: 12, wins: 5, places: 3, shows: 1, earnings: 85000000, currency: "USD" },
  featured: false,
  saves: 3,
  saved: false,
  mine: false,
  status: "published",
  cover: { id: "p1", kind: "photo", poster: false },
  photoCount: 2,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  runners: 2,
  ...extra,
});

const profile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  ...card(id, name, extra),
  registry: "The Jockey Club",
  registration: "TJC123",
  feeNote: "Payable September 1",
  bookingFee: 50000,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Northern Ledger", d: "Quiet Line", ss: "Old Ledger", sd: "Old Mare", ds: "Big Sire", dd: "Line Dam" },
  highlights: ["Won a 9-furlong stakes on dirt"],
  genetics: {},
  fertilityRate: 82,
  fertilityNote: "",
  description: "A sound, kind horse.",
  inquiriesOpen: true,
  racingHorseId: null,
  racing: null,
  hiddenReason: "",
  media: [{ id: "p1", kind: "photo", width: 1, height: 1, duration: null, poster: false }],
  documents: [],
  offspring: null,
  owner: extra.mine ? { views30: 9, requests: 1, newRequests: 0 } : null,
});

function boxesOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function mockStallions(
  page: Page,
  opts: {
    holdProfile?: boolean;
    signedIn?: boolean;
    breedingReport?: boolean;
    mine?: boolean;
    delayMs?: number;
  } = {},
) {
  const signedIn = opts.signedIn ?? true;
  const counts = { profile: 0, prefetch: 0, views: 0, history: 0, breeding: 0, catalog: 0 };
  let release = () => {};
  const held = opts.holdProfile
    ? new Promise<void>((resolve) => {
        release = resolve;
      })
    : Promise.resolve();

  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session")
      return signedIn
        ? route.fulfill({ json: { user: { id: "member", username: "jason", displayName: "Jason Berry", role: "member" } } })
        : route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/features")
      return route.fulfill({ json: { stallionBreedingReport: !!opts.breedingReport, barnAssistant: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (/^\/api\/public\/stallions\/media\//.test(path)) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (path === "/api/public/stallions" && request.method() === "GET") {
      const list = [card(ID_A, "Ledger Line"), card(ID_MINE, "Home Star", { mine: !!opts.mine })];
      return route.fulfill({
        json: { stallions: list, total: list.length, page: 0, more: false, facets: { total: 2, breeds: [{ value: "thoroughbred", count: 2 }], regions: [] } },
      });
    }
    const one = path.match(/^\/api\/public\/stallions\/([0-9a-f-]{36})$/);
    if (one) {
      counts.profile += 1;
      if (url.searchParams.get("view") === "1") counts.views += 1;
      else counts.prefetch += 1;
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      await held;
      const id = one[1];
      const name = id === ID_MINE ? "Home Star" : "Ledger Line";
      return route.fulfill({ json: { stallion: profile(id, name, { mine: id === ID_MINE && !!opts.mine }) } });
    }
    if (path === `/api/public/stallions/${ID_A}/breeding-report` || path === `/api/public/stallions/${ID_MINE}/breeding-report`) {
      counts.breeding += 1;
      return route.fulfill({ json: { exists: false } });
    }
    if (path === `/api/stallions/${ID_A}/breeding-reports` || path === `/api/stallions/${ID_MINE}/breeding-reports`) {
      counts.breeding += 1;
      return route.fulfill({ status: 403, json: { error: "Forbidden" } });
    }
    if (path === `/api/stallions/${ID_A}/sales-history` || path === `/api/stallions/${ID_MINE}/sales-history`) {
      counts.history += 1;
      return route.fulfill({ json: { rows: [] } });
    }
    if (path === "/api/challenge/nomination-catalog") {
      counts.catalog += 1;
      return route.fulfill({ json: { horses: [], slots: [] } });
    }
    if (path.startsWith("/api/challenge/")) return route.fulfill({ json: {} });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return { counts, release: () => release() };
}

test("opening a directory card shows the stallion hero before the full profile returns", async ({ page }) => {
  const held = await mockStallions(page, { holdProfile: true });
  await page.goto("/stallions/thoroughbreds");
  const cardLink = page.getByRole("link", { name: "Ledger Line, $7,500. Open his page" });
  await expect(cardLink).toBeVisible();
  await cardLink.click();
  await expect(page).toHaveURL(new RegExp(`/stallions/${ID_A}$`));
  await expect(page.getByRole("heading", { name: "Ledger Line", level: 1 })).toBeVisible();
  await expect(page.locator(".st-fee-card")).toContainText("$7,500");
  await expect(page.getByText("by Northern Ledger out of Quiet Line")).toBeVisible();
  await expect(page.getByText("Hillcrest Farm")).toBeVisible();
  await expect(page.getByText("Loading this stallion…")).toHaveCount(0);
  expect(held.counts.history).toBe(0);
  expect(held.counts.breeding).toBe(0);
  held.release();
  await expect(page.getByRole("figure", { name: "Ledger Line's pedigree" })).toContainText("Old Ledger");
  await expect.poll(() => held.counts.history).toBeGreaterThan(0);
});

test("hovering or pressing a directory card prefetches the stallion profile once", async ({ page }) => {
  const held = await mockStallions(page, { holdProfile: true });
  await page.goto("/stallions/thoroughbreds");
  const cardLink = page.getByRole("link", { name: "Ledger Line, $7,500. Open his page" });
  await expect(cardLink).toBeVisible();
  await cardLink.hover();
  await expect.poll(() => held.counts.prefetch).toBe(1);
  await cardLink.dispatchEvent("pointerdown");
  await cardLink.dispatchEvent("touchstart");
  expect(held.counts.prefetch).toBe(1);
  await cardLink.click();
  await expect(page.getByRole("heading", { name: "Ledger Line", level: 1 })).toBeVisible();
  expect(held.counts.prefetch).toBe(1);
  held.release();
  await expect(page.locator(".st-fee-card")).toContainText("Payable September 1");
  await expect.poll(() => held.counts.views).toBe(1);
});

test("secondary stallion requests wait until the core profile is on screen", async ({ page }) => {
  const held = await mockStallions(page, { holdProfile: true, breedingReport: true, mine: true });
  await page.goto(`/stallions/${ID_MINE}`);
  await expect(page.getByText("Loading this stallion…")).toBeVisible();
  expect(held.counts.history).toBe(0);
  expect(held.counts.breeding).toBe(0);
  held.release();
  await expect(page.getByRole("heading", { name: "Home Star", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Stayblz Racing Challenge" })).toHaveCount(0);
  await expect.poll(() => held.counts.history).toBeGreaterThan(0);
  await expect.poll(() => held.counts.breeding).toBeGreaterThan(0);
});

test("the Slow connection pill stays above the tab bar and clear of page cards at 390x844", async ({ page }) => {
  await mockStallions(page, { delayMs: 9000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/stallions/${ID_A}`);
  const toast = page.getByRole("status", { name: "Connection status" });
  await expect(toast).toContainText("Still loading…", { timeout: 12_000 });
  await expect(toast).toContainText("Details");
  const header = page.locator(".gx-header, .pg-header").first();
  await expect(header).toBeVisible();
  const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(orb).toBeVisible();
  const tabbar = page.locator(".gx-tabbar");
  await expect(tabbar).toBeVisible();
  const headerBox = await header.boundingBox();
  const orbBox = await orb.boundingBox();
  const toastBox = await toast.boundingBox();
  const tabBox = await tabbar.boundingBox();
  expect(headerBox && orbBox && toastBox && tabBox).toBeTruthy();
  expect(toastBox!.y, "Slow connection pill stays below the header").toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
  expect(toastBox!.y + toastBox!.height, "Slow connection pill sits above the tab bar").toBeLessThanOrEqual(tabBox!.y + 1);
  expect(boxesOverlap(orbBox!, toastBox!), "Slow connection pill vs orb").toBe(false);
  expect(toastBox!.x, "Slow connection pill stays on screen").toBeGreaterThanOrEqual(0);
  expect(toastBox!.x + toastBox!.width, "Slow connection pill stays on screen").toBeLessThanOrEqual(390);
  await orb.click({ trial: true });
});
