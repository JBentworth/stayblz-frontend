import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

async function mockMember(page: Page, user: Record<string, unknown> = { id: "member", displayName: "Racing Member", role: "member" }) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: true, complimentary: false } });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
}

test("the phone bar starts with Overview, Community, Market, Chat, and Menu", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const bar = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bar.getByRole("link")).toHaveText(["Overview", "Community", "Market", "Chat"]);
  await expect(bar.getByRole("button", { name: "Menu" })).toBeVisible();
  const tabs = bar.locator(".gx-tab");
  await expect(tabs).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const box = await tabs.nth(i).boundingBox();
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  }
  const gap = await bar.evaluate((el) => Math.round(window.innerHeight - el.getBoundingClientRect().bottom));
  expect(gap).toBeGreaterThanOrEqual(8);
  expect(gap).toBeLessThanOrEqual(10);
  const reserved = await page.locator(".gx-main").evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
  const barBox = await bar.boundingBox();
  expect(reserved).toBeGreaterThanOrEqual(Math.round((barBox?.height ?? 66) + gap));
});

test("a member can pick four tabs, keep them after reload, and reset", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Customize bottom bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Customize bottom bar" });
  await expect(sheet.getByText("Pick 4 tabs", { exact: true })).toBeVisible();
  await expect(sheet.getByText("4 of 4")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Administration" })).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "Publish racing" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Community", exact: true }).click();
  await sheet.getByRole("button", { name: "Marketplace", exact: true }).click();
  await sheet.getByRole("button", { name: "Messages", exact: true }).click();
  await sheet.getByRole("button", { name: "Entries & Results", exact: true }).click();
  await sheet.getByRole("button", { name: "Claim Game", exact: true }).click();
  await sheet.getByRole("button", { name: "My horses", exact: true }).click();
  await sheet.getByRole("button", { name: "Move Claim Game up" }).click();
  await expect(sheet.getByRole("button", { name: "Save" })).toBeEnabled();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toHaveCount(0);
  const bar = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bar.getByRole("link")).toHaveText(["Overview", "Claim", "Entries", "Horses"]);
  await expect(bar.getByRole("button", { name: "Menu" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("stayblz.bottom_tabs.member"))).toBe(
    JSON.stringify(["dashboard", "claim", "entries", "horses"]),
  );
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Quick navigation" }).getByRole("link")).toHaveText([
    "Overview",
    "Claim",
    "Entries",
    "Horses",
  ]);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Customize bottom bar" }).click();
  await page.getByRole("dialog", { name: "Customize bottom bar" }).getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByRole("navigation", { name: "Quick navigation" }).getByRole("link")).toHaveText([
    "Overview",
    "Community",
    "Market",
    "Chat",
  ]);
});

test("admin destinations stay in the customizer only for admins", async ({ page }) => {
  await mockMember(page, { id: "admin", displayName: "Admin", role: "admin", platformRole: "admin" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Customize bottom bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Customize bottom bar" });
  await expect(sheet.getByRole("button", { name: "Administration" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Publish racing" })).toBeVisible();
});

for (const width of [390, 768, 1280, 1440]) {
  test(`navigation stays usable at ${width}px`, async ({ page }) => {
    await mockMember(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    if (width <= 900) {
      await expect(page.getByRole("navigation", { name: "Quick navigation" })).toBeVisible();
      await page.getByRole("button", { name: "Open menu" }).click();
      const menu = page.getByRole("dialog", { name: "Navigation" });
      await expect(menu.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
      await expect(menu.getByRole("link", { name: "Virtual Stayblz & notes", exact: true })).toBeVisible();
      await expect(menu.getByRole("link", { name: "Stallions", exact: true })).toBeVisible();
      await expect(menu.getByRole("button", { name: "Customize bottom bar" })).toBeVisible();
      await expect(menu.getByText("Racing Member", { exact: false }).first()).toBeVisible();
      const head = await menu.locator(".dlg-head").boundingBox();
      expect(head?.y ?? 0).toBeGreaterThanOrEqual(12);
    } else {
      await expect(page.getByRole("navigation", { name: "Quick navigation" })).toBeHidden();
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav.getByRole("link", { name: "Auctions & Catalogs", exact: true })).toBeVisible();
      await expect(nav.getByRole("link", { name: "Billing", exact: true })).toBeVisible();
      // The bottom bar exists on phones only, so its button does too.
      await expect(page.getByRole("button", { name: "Customize bottom bar" })).toHaveCount(0);
    }
    await page.goto("/account/horses");
    await expect(page.locator("#workspace-content").getByRole("link", { name: "Virtual Stayblz & notes" })).toBeVisible();
    await page.goto("/marketplace");
    await expect(page.locator("#workspace-content").getByRole("link", { name: "Stallions", exact: true })).toBeVisible();
    await page.goto("/account");
    await expect(page.locator("#workspace-content").getByRole("link", { name: "Billing", exact: true })).toBeVisible();
    await page.goto("/billing");
    await expect(page).toHaveURL(/\/billing/);
    await page.goto("/updates");
    await expect(page).toHaveURL(/\/updates/);
    await page.goto("/my-racing");
    await expect(page).toHaveURL(/\/my-racing/);
    await page.goto("/stallions");
    await expect(page).toHaveURL(/\/stallions/);
  });
}

test("the collapsed sidebar keeps every link", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  const links = () => nav.locator("a:visible").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  await expect(nav.getByRole("link", { name: "Billing", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Nominations", exact: true })).toBeVisible();
  const open = await links();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  expect(await links()).toEqual(open);
  await nav.getByRole("link", { name: "Stallions", exact: true }).click();
  await expect(page).toHaveURL(/\/stallions$/);
});

test("a page low in the menu lights its item and scrolls it into view", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto("/billing/invoices");
  const billing = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Billing", exact: true });
  await expect(billing).toHaveAttribute("aria-current", "page");
  await expect(billing).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("a page inside the stable workspace keeps its group open", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn horses", exact: true })).toHaveAttribute("aria-current", "page");
});

async function mockCommunity(page: Page) {
  await mockMember(page);
  await page.route((url) => url.pathname.startsWith("/api/community/"), (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          person: {
            id: "member",
            name: "Racing Member",
            headline: "Owner",
            me: true,
            horses: 1,
            starts: 0,
            wins: 0,
            earningsCents: 0,
            followers: 0,
            followingCount: 0,
            posts: 0,
            isFollowing: false,
            followsYou: false,
            inventoryOpen: true,
            lastActive: null,
            joinedAt: null,
          },
          settings: {},
        },
      });
    }
    if (path === "/api/community/people/member/horses") return route.fulfill({ json: { horses: [], restricted: false } });
    if (path === "/api/community/people") {
      return route.fulfill({
        json: {
          people: [
            {
              id: "alex",
              name: "Alex Trainer",
              headline: "Trainer",
              me: false,
              horses: 2,
              starts: 4,
              wins: 1,
              earningsCents: 120000,
              followers: 3,
              followingCount: 1,
              posts: 2,
              isFollowing: false,
              followsYou: false,
              inventoryOpen: true,
              lastActive: null,
              joinedAt: null,
            },
          ],
          page: 1,
          hasNext: false,
        },
      });
    }
    if (path === "/api/community/feed" || path === "/api/community/feed/new") {
      return route.fulfill({ json: path.endsWith("/new") ? { count: 0 } : { posts: [], next: null } });
    }
    return route.fulfill({ json: {} });
  });
}

const noSideScroll = async (page: Page) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Members sits under Feeds and opens the directory from the sidebar", async ({ page }) => {
  await mockCommunity(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  const feeds = nav.getByRole("link", { name: "Community", exact: true });
  const members = nav.getByRole("link", { name: "Members", exact: true });
  await expect(members).toBeVisible();
  await expect(members).toHaveAttribute("href", "/community?tab=members");
  const community = await nav.locator("a:visible").evaluateAll((all) =>
    all.map((a) => a.getAttribute("aria-label") || a.textContent?.trim()).filter((name) => name === "Community" || name === "Members" || name === "Messages"),
  );
  expect(community).toEqual(["Community", "Messages", "Members"]);
  await members.click();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await expect(page.getByRole("heading", { name: "Members." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Members" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search members" })).toBeVisible();
  await expect(page.getByText("Alex Trainer")).toBeVisible();
  await expect(members).toHaveAttribute("aria-current", "page");
  await expect(feeds).not.toHaveAttribute("aria-current", "page");
  await noSideScroll(page);
  await page.getByRole("navigation", { name: "Community sections" }).getByRole("button", { name: "Feed" }).click();
  await expect(page).toHaveURL(/\/community$/);
  await expect(page.getByRole("heading", { name: "Community." })).toBeVisible();
  await expect(feeds).toHaveAttribute("aria-current", "page");
  await expect(members).not.toHaveAttribute("aria-current", "page");
  await feeds.click();
  await expect(feeds).toHaveAttribute("aria-current", "page");
});

test("the phone menu Members link opens the directory", async ({ page }) => {
  await mockCommunity(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu.getByRole("link", { name: "Members", exact: true })).toBeVisible();
  await menu.getByRole("link", { name: "Members", exact: true }).click();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await expect(page.getByRole("region", { name: "Members" })).toBeVisible();
  await expect(page.getByText("Alex Trainer")).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  const openMenu = page.getByRole("dialog", { name: "Navigation" });
  await expect(openMenu.getByRole("link", { name: "Members", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(openMenu.getByRole("link", { name: "Community", exact: true })).not.toHaveAttribute("aria-current", "page");
  await noSideScroll(page);
});

test("the collapsed sidebar keeps the Members link", async ({ page }) => {
  await mockCommunity(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/community?tab=members");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  const members = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Members", exact: true });
  await expect(members).toBeVisible();
  await expect(members).toHaveAttribute("aria-current", "page");
  await members.click();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
});

for (const theme of ["light", "dark"]) {
  test(`Create or join a stable can be read in the ${theme} theme`, async ({ page }) => {
    await mockMember(page);
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/dashboard");
    const link = page.locator(".gx-sidebar .gx-stable-join");
    await expect(link).toBeVisible();
    const light = await link.evaluate((el) => {
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.fillStyle = getComputedStyle(el).color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    });
    // Dark words on the light menu, light words on the dark one.
    if (theme === "light") expect(light).toBeLessThan(0.5);
    else expect(light).toBeGreaterThan(0.6);
  });
}
