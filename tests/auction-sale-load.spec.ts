import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SALE = "dd274c23-75e9-478f-a705-44245a0ae57c";
const TOTAL = 1052;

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
      sire: hip === 900 ? "Tapit" : "Gun Runner",
      dam: `Dam ${hip}`,
      consignor: "Heritage Place",
      foaling_year: 2025,
    };
  });
}

type LoadLog = {
  salesList: number;
  saleDetail: number;
  hipPages: number[];
  hipPeak: number;
};

async function mockSaleLoad(
  page: Page,
  options: {
    holdSale?: Promise<void>;
    holdFirstHips?: Promise<void>;
    holdLaterHips?: Promise<void>;
  } = {},
) {
  const hips = catalogHips();
  const log: LoadLog = { salesList: 0, saleDetail: 0, hipPages: [], hipPeak: 0 };
  let hipInFlight = 0;

  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.auction.hipsPageSize", "20");
  });

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/auction/sales") {
      log.salesList += 1;
      return route.fulfill({ json: { sales: [sale], page: 0, pageSize: 200, more: false } });
    }
    if (path === `/api/auction/sales/${SALE}`) {
      log.saleDetail += 1;
      if (options.holdSale) await options.holdSale;
      return route.fulfill({ json: { sale } });
    }
    if (path === `/api/auction/sales/${SALE}/hips`) {
      const pageNo = Number(url.searchParams.get("page") ?? "0");
      const size = Math.min(200, Number(url.searchParams.get("pageSize") ?? "200") || 200);
      const index = pageNo <= 1 ? 0 : pageNo - 1;
      log.hipPages.push(pageNo);
      hipInFlight += 1;
      log.hipPeak = Math.max(log.hipPeak, hipInFlight);
      try {
        if (index === 0 && options.holdFirstHips) await options.holdFirstHips;
        if (index > 0 && options.holdLaterHips) await options.holdLaterHips;
        const start = index * size;
        const slice = hips.slice(start, start + size);
        return route.fulfill({
          json: { hips: slice, page: pageNo, pageSize: size, total: hips.length, more: start + size < hips.length },
        });
      } finally {
        hipInFlight -= 1;
      }
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  return log;
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("sale header paints from sales/:id while hips page 0 is still in flight", async ({ page }) => {
  let releaseHips = () => undefined;
  const holdFirstHips = new Promise<void>((resolve) => {
    releaseHips = resolve;
  });
  const log = await mockSaleLoad(page, { holdFirstHips });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("Catalog Horse 1", { exact: true })).toHaveCount(0);
  expect(log.salesList).toBe(0);
  expect(log.saleDetail).toBeGreaterThan(0);
  releaseHips();
  await expect(page.getByText("Catalog Horse 1", { exact: true })).toBeVisible();
});

test("sale catalog paints after sales/:id and hips page 0 without a sales-list fallback or a five-page burst", async ({ page }) => {
  let releaseLater = () => undefined;
  const holdLaterHips = new Promise<void>((resolve) => {
    releaseLater = resolve;
  });
  const log = await mockSaleLoad(page, { holdLaterHips });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("Catalog Horse 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Showing 1–20 of 1,052")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loaded 200 of 1,052 hips" })).toBeVisible();
  expect(log.salesList).toBe(0);
  expect(log.saleDetail).toBeGreaterThan(0);
  expect(log.hipPages[0] === 0 || log.hipPages[0] === 1).toBe(true);

  await expect.poll(() => new Set(log.hipPages.filter((pageNo) => pageNo > 1)).size).toBeGreaterThan(0);
  const laterPages = [...new Set(log.hipPages.filter((pageNo) => pageNo > 1))];
  expect(laterPages.length).toBeLessThanOrEqual(2);
  expect(laterPages.length).toBeLessThan(5);
  expect(log.salesList).toBe(0);

  releaseLater();
  await expect(page.getByRole("status").filter({ hasText: "Loaded 200 of 1,052 hips" })).toHaveCount(0);
  await page.getByLabel("Search hips").fill("Catalog Horse 900");
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible();
  await expect(page.getByText("Catalog Horse 900", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("Showing 1–20 of 1,052")).toBeVisible();

  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await noOverflow(page);
    await expect(page.locator("select")).toHaveCount(0);
    await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
    await page.screenshot({ path: `/opt/cursor/artifacts/auction-sale-load-${width}.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-sale-load-dark-1280.png", animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/auction-sale-load-dark-390.png", animations: "disabled" });
});

test("sales list is fetched only after sales/:id fails", async ({ page }) => {
  const hips = catalogHips().slice(0, 2);
  let salesList = 0;
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/auction/sales/${SALE}`) return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/auction/sales") {
      salesList += 1;
      return route.fulfill({ json: { sales: [sale] } });
    }
    if (path === `/api/auction/sales/${SALE}/hips`) {
      return route.fulfill({ json: { hips, page: 0, pageSize: 200, total: hips.length, more: false } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("Catalog Horse 1", { exact: true })).toBeVisible();
  expect(salesList).toBeGreaterThan(0);
});
