import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const sale = {
  id: "sale-readable",
  name: "September Yearling Sale",
  house: "Example House",
  breed: "thoroughbred",
  year: 2026,
  start_date: "2026-09-12",
  end_date: "2026-09-14",
  hip_count: 2,
};

const hips = [
  {
    id: "hip-1",
    hip: "12",
    horse_name: "Daybreak",
    foaling_year: 2016,
    sex: "mare",
    color: "bay",
    sire: "A Very Long Sire Name That Should Truncate",
    dam: "A Very Long Dam Name That Should Truncate",
    consignor: "Example Creek Farm",
  },
  {
    id: "hip-2",
    hip: "13",
    horse_name: "Night Watch",
    foaling_year: 2018,
    sex: "colt",
    color: "chestnut",
    sire: "Second Sire",
    dam: "Second Dam",
    consignor: "North Farm",
  },
];

async function mock(page: Page, readable: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { auctionCatalogReadable: readable, alertSettings: true } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [sale], page: 0, pageSize: 100, more: false } });
    if (path === `/api/auction/sales/${sale.id}`) return route.fulfill({ json: { sale } });
    if (path === `/api/auction/sales/${sale.id}/hips`) return route.fulfill({ json: { hips, total: hips.length, page: 0, pageSize: 200 } });
    if (path === "/api/alerts/events") return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path.startsWith("/api/auction/hips/")) return route.fulfill({ status: 404, json: { error: "missing" } });
    return route.fulfill({ json: {} });
  });
}

test("readable catalog cards show labeled pedigree lines and stay clear of the phone chrome", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auctions/${sale.id}?ref=alert:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`);
  await expect(page.getByRole("heading", { name: "September Yearling Sale" })).toBeVisible();
  await expect(page.locator(".lc.is-readable")).toBeVisible();
  await expect(page.getByText("Cataloged horses")).toHaveCount(0);
  await expect(page.getByText("Search hips")).toBeVisible();
  await expect(page.getByText("Sire", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Daybreak")).toBeVisible();
  const title = page.getByRole("heading", { name: "September Yearling Sale" });
  const box = await title.boundingBox();
  expect(box?.y ?? 0).toBeGreaterThan(48);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  const nested = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll(".lc, .lc-hips, .lc-main, .auc-page")];
    return nodes.filter((node) => {
      const style = getComputedStyle(node);
      return /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
    }).map((node) => node.className);
  });
  expect(nested).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 280));
  const before = await page.evaluate(() => window.scrollY);
  await page.getByRole("button", { name: /Daybreak/ }).click();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  const detailScrollers = await page.evaluate(() => {
    return [...document.querySelectorAll("body *")].filter((node) => {
      const style = getComputedStyle(node);
      return /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
    }).map((node) => String(node.className || node.tagName));
  });
  expect(detailScrollers).toEqual([]);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  const pageScrollers = await page.evaluate(() => {
    return [...document.querySelectorAll("body *")].filter((node) => {
      const style = getComputedStyle(node);
      return /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
    }).map((node) => String(node.className || node.tagName));
  });
  expect(pageScrollers).toEqual([]);
});

test("the readable catalog stays off when the flag is off", async ({ page }) => {
  await mock(page, false);
  await page.goto(`/auctions/${sale.id}`);
  await expect(page.getByText("Daybreak")).toBeVisible();
  await expect(page.locator(".lc.is-readable")).toHaveCount(0);
  await expect(page.getByText("Sire", { exact: true })).toHaveCount(0);
});
