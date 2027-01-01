import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

const owner = { id: "owner", displayName: "Barn Owner", role: "member" };

async function mockSignedIn(page: Page, opts: { nominations?: boolean; catalog?: boolean; role?: string } = {}) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page, opts.role ?? "owner");
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: owner } });
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          nominationsCalendar: opts.nominations ?? true,
          catalogLookup: opts.catalog ?? true,
          catalogAnyHorse: opts.catalog ?? true,
        },
      });
    }
    if (path === "/api/workspaces") {
      return route.fulfill({
        json: { stables: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Test stable", role: opts.role ?? "owner" }] },
      });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ json: {} });
  });
}

const labelsIn = (root: ReturnType<Page["locator"]>) =>
  root.evaluate((nav) =>
    [...nav.children].map((el) => {
      if (el.classList.contains("gx-context")) return "Context";
      const label = el.querySelector(":scope > .gx-label");
      return (label?.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
    }),
  );

const expected = [
  "Context",
  "Barn home",
  "Dashboard",
  "RACING",
  "Entries & Results",
  "Past performances",
  "Stayblz TV",
  "Claim Game",
  "Racing Challenge",
  "MY BARN",
  "Barn horses",
  "My horses",
  "Barn office",
  "Chat",
  "Barn team",
  "Nominations",
  "Virtual Stayblz & notes",
  "BREEDING & SALES",
  "Stallions",
  "Marketplace",
  "Auctions & Catalogs",
  "COMMUNITY",
  "Community",
  "Messages",
  "Stayblz Paddock",
  "Members",
  "Account",
  "My account",
  "Billing",
  "Updates",
  "Help & FAQ",
  "Notifications",
];

test("desktop sidebar uses the four grouped sections with Dashboard solo at the top", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect.poll(() => labelsIn(nav), { timeout: 15000 }).toEqual(expected);
  await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(nav.getByText("RACING", { exact: true })).toBeVisible();
  await expect(nav.getByText("MY BARN", { exact: true })).toBeVisible();
  await expect(nav.getByText("BREEDING & SALES", { exact: true })).toBeVisible();
  await expect(nav.getByText("COMMUNITY", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Sale catalogs" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Stayblz AI", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Claim Game", exact: true })).not.toContainText("PRO");
  await nav.getByRole("link", { name: "Auctions & Catalogs", exact: true }).click();
  await expect(page).toHaveURL(/\/auctions$/);
  const catalogLink = page.getByRole("link", { name: /Look up a horse's catalog page/ });
  await expect(catalogLink).toBeVisible();
  await catalogLink.click();
  await expect(page).toHaveURL(/\/auction\/catalog\/built/);
  await expect(page.getByRole("heading", { name: "Sale catalogs" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Auctions & Catalogs", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goto("/ai");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("dialog", { name: "Stayblz AI" })).toBeVisible();
});

test("phone drawer uses the same grouped sections and closes after a tap", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu).toBeVisible();
  await expect.poll(() => labelsIn(menu.getByRole("navigation", { name: "Main" })), { timeout: 15000 }).toEqual(expected);
  await expect(menu.getByRole("link", { name: "Sale catalogs" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Stayblz AI", exact: true })).toHaveCount(0);
  await menu.getByRole("link", { name: "Nominations", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(/\/nominations$/);
});

test("Barn office stays hidden in My barn for a stable member", async ({ page }) => {
  await mockSignedIn(page, { role: "member" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText("MY BARN", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Barn office" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Barn horses", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "My horses", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Nominations", exact: true })).toBeVisible();
});
