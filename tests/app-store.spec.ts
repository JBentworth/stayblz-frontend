import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const SHOTS = "/opt/cursor/artifacts";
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

const person = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Ada Owner",
  headline: "Owner",
  me: false,
  horses: 1,
  starts: 0,
  wins: 0,
  earningsCents: null,
  followers: 2,
  followingCount: 1,
  posts: 0,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: false,
  lastActive: null,
  joinedAt: "2026-01-01T00:00:00Z",
};

async function signedIn(page: import("@playwright/test").Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { accountDeletion: true, FEATURE_REPORTS: true } });
    if (path === `/api/community/people/${person.id}`) return route.fulfill({ json: { person } });
    if (path === `/api/community/people/${person.id}/horses`) return route.fulfill({ json: { horses: [], restricted: false } });
    if (path === "/api/me" && route.request().method() === "DELETE") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/reports" && route.request().method() === "POST") return route.fulfill({ status: 201, json: { ok: true } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("account deletion, report sheet, and draft legal pages", async ({ page }) => {
  test.setTimeout(90000);
  await mkdir(SHOTS, { recursive: true });
  await signedIn(page);

  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/account/security");
    await expect(page.getByRole("heading", { name: "Delete account" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    const confirm = page.getByRole("button", { name: "Delete account" });
    await expect(confirm).toBeDisabled();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await expect(confirm).toBeEnabled();
    expect((await confirm.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.locator("#delete-title").scrollIntoViewIfNeeded();
    // Sticky bars paint twice in a stitched full-page shot. The live bar stays sticky.
    await page.evaluate((phone) => {
      document.querySelectorAll<HTMLElement>(".del-bar").forEach((el) => {
        el.style.position = "static";
      });
      if (phone) {
        document.querySelectorAll<HTMLElement>(".gx-header, .gx-tabbar").forEach((el) => {
          el.style.display = "none";
        });
      }
    }, width === 390);
    await page.screenshot({ path: `${SHOTS}/appready-delete-${width}.png`, fullPage: true, animations: "disabled" });
    await confirm.click();
    await expect(page.getByText("Account deletion isn't available yet. Nothing was deleted.")).toBeVisible();

    await page.goto(`/community/people/${person.id}`);
    await page.getByRole("button", { name: "Report" }).click();
    await expect(page.getByRole("dialog", { name: "Report" })).toBeVisible();
    await page.getByRole("button", { name: "Spam" }).click();
    await expect(page.locator("select")).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/appready-report-${width}.png`, animations: "disabled" });
    await page.getByRole("button", { name: "Close" }).click();

    for (const [path, name] of [["/privacy", "privacy"], ["/terms", "terms"], ["/support", "support"]] as const) {
      await page.goto(path);
      await expect(page.getByText(/DRAFT/)).toBeVisible();
      await expect(page.getByRole("link", { name: "jason@stayblz.com" })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/appready-${name}-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
});

test("delete confirmation stays on the glass field at every preview width", async ({ page }) => {
  await signedIn(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/account/security");
    await page.getByRole("button", { name: "Continue" }).click();
    const input = page.getByLabel("Type DELETE to confirm");
    await expect(input).toBeVisible();
    expect((await input.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(1);
    expect(await page.locator("section.acct-danger select").count()).toBe(0);
  }
});
