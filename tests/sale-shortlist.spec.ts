import { expect, test } from "@playwright/test";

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

const sales = [
  { id: "sale-tb", name: "Sample September Sale", house: "Sample Thoroughbred House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: 1 },
];

test("auctions no longer open the Sale-Day Shortlist workbook flow", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { saleCatalog: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales, page: 0, pageSize: 100, more: false } });
    if (path.startsWith("/api/messages")) return route.fulfill({ json: { personal: 0, alerts: [], alertsUnread: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/auctions");
  await expect(page.getByRole("heading", { name: "Auctions", level: 1 })).toBeVisible();
  await expect(page.getByText("Sale-Day Shortlist")).toHaveCount(0);
  await expect(page.getByText("A workbook for the sales ring")).toHaveCount(0);
  await expect(page.getByText("My Workbooks")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Build Sale-Day Shortlist|Build Full Shortlist/ })).toHaveCount(0);
  await page.goto("/auctions/sale-tb");
  await expect(page.getByRole("heading", { name: "Sample September Sale", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /Build Full Shortlist/ })).toHaveCount(0);
  await page.goto("/auctions/workbooks/wb-1");
  await expect(page).toHaveURL(/\/auctions\/?$/);
  await expect(page.getByRole("heading", { name: "Auctions", level: 1 })).toBeVisible();
});
