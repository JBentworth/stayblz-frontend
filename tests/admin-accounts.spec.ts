import { test, expect, type Page } from "@playwright/test";

const adminUser = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "jason@example.test",
  displayName: "Jason Admin",
  email: "jason@example.test",
  emailVerified: true,
  accountStatus: "active",
  role: "admin",
  platformRole: "admin",
  actingRole: null,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Jason", lastName: "Admin", country: "US", racingRole: "owner" },
};

const superUser = {
  ...adminUser,
  id: "33333333-3333-4333-8333-333333333333",
  username: "owner@example.test",
  displayName: "Sam Super",
  email: "owner@example.test",
  role: "superadmin",
  platformRole: "superadmin",
};

const hipCheck = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  email: "hipcheck@example.test",
  name: "Hip Check",
  role: "member",
  status: "active",
  statusReason: "",
  createdAt: "2026-12-01T00:00:00Z",
  mfaEnabled: false,
};
const otherMember = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  email: "casey@example.test",
  name: "Casey Buyer",
  role: "member",
  status: "active",
  statusReason: "",
  createdAt: "2026-11-02T00:00:00Z",
  mfaEnabled: false,
};
const otherAdmin = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  email: "pat@example.test",
  name: "Pat Admin",
  role: "admin",
  status: "active",
  statusReason: "",
  createdAt: "2026-11-03T00:00:00Z",
  mfaEnabled: true,
};
const selfAdmin = {
  id: adminUser.id,
  email: adminUser.email,
  name: "Jason Admin",
  role: "admin",
  status: "active",
  statusReason: "",
  createdAt: "2026-11-01T00:00:00Z",
  mfaEnabled: true,
};
const superRow = {
  id: superUser.id,
  email: superUser.email,
  name: "Sam Super",
  role: "superadmin",
  status: "active",
  statusReason: "",
  createdAt: "2026-11-01T00:00:00Z",
  mfaEnabled: true,
};

async function signedIn(page: Page, me: Record<string, unknown>, accounts: Record<string, unknown>[]) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: me } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/admin/stables") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/admin/events") return route.fulfill({ json: { events: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/admin/accounts") {
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const rows = q
        ? accounts.filter((row) => String(row.name).toLowerCase().includes(q) || String(row.email).toLowerCase().includes(q))
        : accounts;
      return route.fulfill({ json: { accounts: rows } });
    }
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("an admin can search Hip Check and cannot moderate locked accounts", async ({ page }) => {
  await signedIn(page, adminUser, [selfAdmin, otherAdmin, superRow, hipCheck, otherMember]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Accounts" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suspend jason@example.test" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete jason@example.test" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Suspend pat@example.test" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete owner@example.test" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete hipcheck@example.test" })).toBeVisible();
  await noOverflow(page);

  const searchCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/admin/accounts")) searchCalls.push(request.url());
  });
  await page.getByLabel("Search accounts by name or email").fill("Hip Check");
  await expect(page.getByText("Hip Check")).toBeVisible();
  await expect(page.getByText("Casey Buyer")).toHaveCount(0);
  await expect.poll(() => searchCalls.some((url) => url.includes("q=Hip"))).toBe(true);
  await noOverflow(page);
});

test("delete asks in a glass modal, then removes the row and names the email", async ({ page }) => {
  const remaining = [hipCheck, otherMember];
  await signedIn(page, superUser, remaining);
  let deleted: { id: string; body: unknown } | null = null;
  await page.route("**/api/admin/accounts/*", (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    deleted = { id: route.request().url().split("/").pop() ?? "", body: route.request().postDataJSON() };
    remaining.splice(
      remaining.findIndex((row) => row.id === hipCheck.id),
      1,
    );
    return route.fulfill({ json: { deleted: true, email: hipCheck.email } });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/administration");
  await page.getByRole("button", { name: "Delete hipcheck@example.test" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete account" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Hip Check")).toBeVisible();
  await expect(dialog.getByText("hipcheck@example.test")).toBeVisible();
  await expect(dialog.getByText(/permanent/i)).toBeVisible();
  await expect(dialog.getByText(/Supabase Auth/)).toBeVisible();
  await dialog.getByLabel("Reason (optional)").fill("Fake member");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Hip Check")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "hipcheck@example.test" })).toBeVisible();
  expect(deleted).toEqual({ id: hipCheck.id, body: { reason: "Fake member" } });
  await expect(page.getByText("Casey Buyer")).toBeVisible();
});

test("accounts stay usable in dark mode on a phone", async ({ page }) => {
  await signedIn(page, adminUser, [selfAdmin, hipCheck]);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Accounts" })).toBeVisible();
  await page.getByRole("button", { name: "Delete hipcheck@example.test" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete account" })).toBeVisible();
  await noOverflow(page);
  const tap = await page.getByRole("button", { name: "Delete account" }).boundingBox();
  expect(tap?.height ?? 0).toBeGreaterThanOrEqual(44);
});
