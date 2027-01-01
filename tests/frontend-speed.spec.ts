import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SALE = "dd274c23-75e9-478f-a705-44245a0ae57c";
const LISTING = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TOTAL = 1052;
const ARTIFACTS = "/opt/cursor/artifacts";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false },
};

const sale = {
  id: SALE,
  name: "Winter Mixed Sale",
  house: "Heritage Place",
  breed: "quarter_horse",
  year: 2027,
  start_date: "2027-01-14",
  hip_count: TOTAL,
};

function catalogHips() {
  return Array.from({ length: TOTAL }, (_, index) => {
    const hip = index + 1;
    return {
      id: `hip-${hip}`,
      hip,
      horse_name: `Catalog Horse ${hip}`,
      sex: hip % 2 === 0 ? "mare" : "gelding",
      sire: "Gun Runner",
      dam: `Dam ${hip}`,
      consignor: "Heritage Place",
      foaling_year: 2025,
    };
  });
}

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("auction detail does not eagerly issue five pageSize=200 hip fetches on mount", async ({ page }) => {
  const hips = catalogHips();
  const hipPages: number[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.auction.hipsPageSize", "20");
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === `/api/auction/sales/${SALE}`) return route.fulfill({ json: { sale } });
    if (path === `/api/auction/sales/${SALE}/hips`) {
      const pageNo = Number(url.searchParams.get("page") ?? "0");
      const size = Math.min(200, Number(url.searchParams.get("pageSize") ?? "200") || 200);
      hipPages.push(pageNo);
      const index = pageNo <= 1 ? 0 : pageNo - 1;
      const start = index * size;
      const slice = hips.slice(start, start + size);
      return route.fulfill({
        json: { hips: slice, page: pageNo, pageSize: size, total: hips.length, more: start + size < hips.length },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("Catalog Horse 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Showing 1–20 of 1,052")).toBeVisible();
  await page.waitForTimeout(800);
  const uniquePages = [...new Set(hipPages)];
  expect(uniquePages.length).toBe(1);
  expect(uniquePages[0] === 0 || uniquePages[0] === 1).toBe(true);
  expect(hipPages.length).toBeLessThan(5);

  await page.getByLabel("Search hips").fill("Catalog Horse 900");
  await expect(page.getByText("Catalog Horse 900", { exact: true })).toBeVisible();
  expect([...new Set(hipPages)].length).toBeGreaterThan(1);

  mkdirSync(ARTIFACTS, { recursive: true });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await noOverflow(page);
    await page.screenshot({ path: `${ARTIFACTS}/auction-on-demand-${width}.png`, animations: "disabled" });
  }
});

test("duplicate GETs on dashboard, listing detail, and entries share one in-flight request", async ({ page }) => {
  const counts = new Map<string, number>();
  const bump = (path: string) => counts.set(path, (counts.get(path) ?? 0) + 1);

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    bump(path);
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/claim-game/status") {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return route.fulfill({ json: { available: true, complimentary: true, hasAccess: true } });
    }
    if (path === "/api/dashboard/growth") {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return route.fulfill({ json: { items: [], steps: [], dismissed: true } });
    }
    if (path === `/api/marketplace/listings/${LISTING}` || path === `/api/public/marketplace/listings/${LISTING}`) {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return route.fulfill({
        json: {
          listing: {
            id: LISTING,
            name: "Gold Furlong",
            price: 125000,
            breed: "thoroughbred",
            media: [{ id: PHOTO, kind: "photo" }],
            cover: { id: PHOTO, kind: "photo" },
          },
        },
      });
    }
    if (path === `/api/marketplace/media/${PHOTO}` || path === `/api/public/marketplace/photos/${PHOTO}`) {
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    if (path === "/api/notifications/alerts") {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return route.fulfill({ json: { items: [], unread: 0 } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await page.waitForTimeout(400);
  expect(counts.get("/api/claim-game/status") ?? 0).toBe(1);
  expect(counts.get("/api/dashboard/growth") ?? 0).toBe(1);

  counts.clear();
  await page.goto(`/marketplace/${LISTING}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  await page.waitForTimeout(400);
  const listingHits = (counts.get(`/api/marketplace/listings/${LISTING}`) ?? 0) + (counts.get(`/api/public/marketplace/listings/${LISTING}`) ?? 0);
  expect(listingHits).toBe(1);
  const mediaHits = (counts.get(`/api/marketplace/media/${PHOTO}`) ?? 0) + (counts.get(`/api/public/marketplace/photos/${PHOTO}`) ?? 0);
  expect(mediaHits).toBeLessThanOrEqual(2);

  counts.clear();
  await page.goto("/entries");
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await page.waitForTimeout(400);
  expect(counts.get("/api/notifications/alerts") ?? 0).toBe(1);
});

test("vite:preloadError recovers once and does not reload-loop", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  const prevented = await page.evaluate(() => {
    const event = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  await page.waitForEvent("load");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page).not.toHaveURL(/[?&](?:v|_sv)=/);
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  });
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).toBe(before);
  await expect(page.getByRole("status", { name: "New version available" })).toBeVisible();
});

test("legacy /my-horses and /sale-catalogs redirect to the existing pages", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/my-horses");
  await expect(page).toHaveURL(/\/account\/horses/);
  await page.goto("/sale-catalogs");
  await expect(page).toHaveURL(/\/auction\/catalog\/built/);
});
