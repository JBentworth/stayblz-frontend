import { expect, test } from "@playwright/test";

const SALE = "sale-scout";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
};

test("a catalog hip opens from the row and from the hip deep link", async ({ page }) => {
  const spent: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/api/ai/hip-analysis") || path.includes("/api/ai/sale-hip")) spent.push(path);
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [{ id: SALE, name: "Winter Sale", house: "House", breed: "thoroughbred", year: 2027, hip_count: 1 }], page: 0, pageSize: 200, more: false } });
    if (path === `/api/auction/sales/${SALE}`) return route.fulfill({ json: { sale: { id: SALE, name: "Winter Sale", house: "House", breed: "thoroughbred", year: 2027, hip_count: 1 } } });
    if (path === `/api/auction/sales/${SALE}/hips`) {
      return route.fulfill({ json: { hips: [{ id: "hip-12", hip: 12, horse_name: "Catalog Horse", sire: "Sire", dam: "Dam", consignor: "Farm", sex: "colt", foaling_year: 2025 }], page: 0, pageSize: 20, total: 1, more: false } });
    }
    if (path.startsWith("/api/ai/")) return route.fulfill({ json: { status: "ready", tools: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("button", { name: "Scout hip" })).toHaveCount(0);
  await page.getByRole("button", { name: /Catalog Horse/ }).click();
  await expect(page.getByRole("heading", { name: "Catalog Horse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyze Hip with AI" })).toBeVisible();
  await expect(page).not.toHaveURL(/\/ai/);
  expect(spent).toEqual([]);
  await page.goto(`/auctions/${SALE}?hip=hip-12`);
  await expect(page.getByRole("heading", { name: "Catalog Horse" })).toBeVisible();
  expect(spent).toEqual([]);
});
