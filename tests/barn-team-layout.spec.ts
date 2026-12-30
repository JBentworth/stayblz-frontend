import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WIDTHS = [390, 768, 1280, 1440] as const;
const ARTIFACTS = "/opt/cursor/artifacts";

const owner = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry", racingRole: "trainer" },
};

const teammate = {
  id: "22222222-2222-4222-8222-222222222222",
  displayName: "Alex Manager",
  role: "manager",
  email: "alex@example.test",
};

async function mockApp(page: Page, role: "owner" | "manager" | "member" = "owner", members = [
  { id: owner.id, displayName: owner.displayName, role: "owner", email: owner.email },
  teammate,
  { id: "33333333-3333-4333-8333-333333333333", displayName: "Sam Member", role: "member", email: "sam@example.test" },
]) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: owner });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role }] });
    if (path === "/api/workspaces/members") return json({ members });
    if (path === "/api/workspaces/invitations") {
      return json({
        invitations: [{ id: "inv-1", email: "new.teammate@example.test", role: "member", expires_at: "2027-01-05T18:00:00.000Z" }],
      });
    }
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path === "/api/messages") return json({ conversations: [] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path.startsWith("/api/dashboard")) return json({});
    if (path.startsWith("/api/workspace/billing")) return json({ invoices: [], clients: [], overview: {} });
    return json({});
  });
}

async function headerAlpha(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector(".gx-header");
    if (!header) return null;
    const color = getComputedStyle(header).backgroundColor;
    const match = color.match(/rgba?\(([^)]+)\)/);
    const parts = match ? match[1].split(/[,\s/]+/).filter(Boolean) : [];
    const alpha = !match ? (color === "transparent" ? 0 : 1) : parts.length > 3 ? Number(parts[3]) : 1;
    return { alpha, color };
  });
}

async function noOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

async function footerClearOfOrb(page: Page) {
  return page.evaluate(() => {
    const links = [...document.querySelectorAll(".gx-footer-links a")];
    const orb = document.querySelector(".ai-orb");
    const width = window.innerWidth;
    const clipped = links.filter((a) => {
      const r = a.getBoundingClientRect();
      return r.right > width + 1 || r.left < -1;
    }).map((a) => a.textContent);
    let overlap = false;
    if (orb) {
      const o = orb.getBoundingClientRect();
      overlap = links.some((a) => {
        const r = a.getBoundingClientRect();
        return !(r.right < o.left || r.left > o.right || r.bottom < o.top || r.top > o.bottom);
      });
    }
    return { clipped, overlap, overflow: document.documentElement.scrollWidth > width + 1 };
  });
}

test("Barn team shows member rows, You, and pending invitation expiry", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stables");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing · Team" })).toBeVisible({ timeout: 20000 });
  const you = page.locator(".team-member").filter({ hasText: "Jason Berry" });
  await expect(you.getByText("You", { exact: true })).toBeVisible({ timeout: 20000 });
  await expect(you.locator(".team-role")).toHaveText("Owner");
  await expect(you.locator(".team-member-email")).toHaveText("jason@example.test");
  await expect(page.locator(".team-member").filter({ hasText: "Alex Manager" }).locator(".team-role")).toHaveText("Manager");
  await expect(page.getByText("new.teammate@example.test")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".team-invite-row .team-role")).toHaveText("Member");
  await expect(page.getByText("Expires Jan 5, 2027")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Revoke", exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByLabel("Teammate email")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Create invitation", exact: true })).toBeVisible({ timeout: 20000 });
});

test("member emails stay hidden when the signed-in role is member", async ({ page }) => {
  await mockApp(page, "member");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stables");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing · Team" })).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".team-member-email")).toHaveCount(0);
  await expect(page.getByLabel("Teammate email")).toHaveCount(0);
});

test("a clipped AMPLI edge tab is hidden", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stables");
  await expect(page.getByRole("heading", { name: "My stables & team" })).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => {
    const tab = document.createElement("button");
    tab.id = "ampli-feedback-tab";
    tab.textContent = "AMPLITUDE";
    tab.style.cssText = "position:fixed;right:0;top:40%;width:28px;height:120px;z-index:9999;";
    document.body.appendChild(tab);
  });
  await expect(page.locator("#ampli-feedback-tab")).toBeHidden();
});

for (const width of WIDTHS) {
  test(`shared header, footer, and Barn team fit at ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    mkdirSync(ARTIFACTS, { recursive: true });
    await mockApp(page);
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });

    const pages = [
      { path: "/stables", ready: "My stables & team", shot: `barn-team-${width}` },
      { path: "/dashboard", ready: "Your horses", shot: `dashboard-${width}` },
      { path: "/workspace/billing", ready: "Barn office", shot: `barn-office-${width}` },
      { path: "/inventory", ready: "Horses", shot: `horses-${width}` },
      { path: "/account", ready: "Profile", shot: `settings-${width}` },
    ] as const;

    for (const screen of pages) {
      await page.goto(screen.path);
      await expect(page.locator(".gx-header")).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".gx-page").getByText(screen.ready, { exact: false }).first()).toBeVisible({ timeout: 20000 });
      await page.evaluate(() => window.scrollTo(0, 480));
      await page.waitForTimeout(150);
      const header = await headerAlpha(page);
      expect(header, `${screen.path} header`).not.toBeNull();
      expect(header!.alpha, `${screen.path} header ${header!.color}`).toBe(1);
      expect(await noOverflow(page), `${screen.path} overflow at ${width}`).toBe(true);

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
      const footer = await footerClearOfOrb(page);
      expect(footer.clipped, `${screen.path} clipped footer links`).toEqual([]);
      expect(footer.overlap, `${screen.path} orb covers footer`).toBe(false);
      expect(footer.overflow, `${screen.path} overflow at footer`).toBe(false);

      if (screen.path === "/stables" || width === 1280) {
        await page.screenshot({ path: `${ARTIFACTS}/${screen.shot}.png`, fullPage: screen.path === "/stables" });
      }
    }
  });
}
