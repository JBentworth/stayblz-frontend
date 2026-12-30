import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Ada Owner",
  role: "member",
  email: "ada@example.test",
  emailVerified: true,
  profile: { firstName: "Ada", lastName: "Owner", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
};

async function mock(page: Page, stables: { id: string; name: string; role: string }[]) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { reproduction: true, nominationsCalendar: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables } });
    if (path === "/api/inventory") return route.fulfill({ json: { items: [] } });
    if (path === "/api/inventory/my-horses") return route.fulfill({ json: { horses: [{ ownerHorseId: "h1", name: "Daybreak", alreadyLinked: false }] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0 } });
    return route.fulfill({ json: {} });
  });
}

test("casual members see Personal only, with no barn billing clutter", async ({ page }) => {
  await mock(page, []);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText("Personal", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Create or join a barn" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Barn office" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Horses", exact: true })).toHaveAttribute("href", "/account/horses");
  await expect(nav.getByRole("link", { name: "Barn office" })).toHaveCount(0);
});

test("the context switcher opens barn nav and old inventory URLs still work", async ({ page }) => {
  await mock(page, [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" },
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Oak Partnership", role: "member" },
  ]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Current context/ }).click();
  await expect(page.getByRole("listbox", { name: "Personal, business, and partnerships" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Personal" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Oak Partnership" })).toBeVisible();
  await page.getByRole("option", { name: "Supreme Q Racing" }).click();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Horses", exact: true })).toHaveAttribute("href", "/inventory");
  await expect(nav.getByRole("link", { name: "Barn office" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Reproduction" })).toBeVisible();
  await page.goto("/workspace");
  await expect(page.getByRole("link", { name: /Horse tracking/ })).toHaveAttribute("href", "/tracker");
  await expect(page.getByRole("link", { name: /Barn Virtual Stayblz/ })).toHaveAttribute("href", "/workspace/virtual");
  await page.goto("/workspace/horses");
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("heading", { name: "Horses" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Link from your 1 horse" })).toBeVisible();
});

test("the phone menu switcher opens above the drawer", async ({ page }) => {
  await mock(page, [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" },
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Oak Partnership", role: "member" },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: /Current context/ }).click();
  const menu = page.getByRole("listbox", { name: "Personal, business, and partnerships" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option", { name: "Personal" })).toBeVisible();
  await menu.getByRole("option", { name: "Personal" }).click();
  await expect(page.getByRole("button", { name: /Current context, Personal/ })).toBeVisible();
});

test("billing pages name Barn office and My bills and plans", async ({ page }) => {
  await mock(page, [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" }]);
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "My bills & plans" })).toBeVisible();
  await expect(page.locator("#workspace-content").getByRole("link", { name: "Barn office" })).toBeVisible();
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("link", { name: "My bills & plans" })).toBeVisible();
});

test("Barn office and the sidebar name the same barn when saved context and active stable disagree", async ({ page }) => {
  const lg = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const canales = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await mock(page, [
    { id: lg, name: "LG Racing / Supreme Q Racing", role: "owner" },
    { id: canales, name: "Canales Racing Stayblz", role: "owner" },
  ]);
  await page.addInitScript(({ userId, lgId, canalesId }) => {
    localStorage.setItem(`stayblz.context.${userId}`, lgId);
    localStorage.setItem(`stayblz.stable.${userId}`, canalesId);
  }, { userId: member.id, lgId: lg, canalesId: canales });
  await page.route("**/api/workspace/billing/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Canales Racing Stayblz",
          settings: { mode: "test", payoutDelayDays: 0, fees: {} },
          merchant: null,
          balance: { available: 0, pending: 0 },
          invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 0,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({ json: { merchant: null, suggested: { legalName: "", statementName: "", invoicePrefix: "INV" } } });
    }
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [] } });
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("button", { name: /Current context, Canales Racing Stayblz/ })).toBeVisible();
  await expect(page.getByText("CANALES RACING STAYBLZ · BILLING")).toBeVisible();
  await expect(page.getByRole("button", { name: /Current context, LG Racing/ })).toHaveCount(0);
});
