import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "33333333-3333-4333-8333-333333333333";

const me = {
  id: ME,
  name: "Rita Owner",
  headline: "Owner",
  me: true,
  horses: 1,
  starts: 0,
  wins: 0,
  earningsCents: 0,
  followers: 2,
  followingCount: 1,
  posts: 1,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
};

const other = {
  id: OTHER,
  name: "Alex Trainer",
  headline: "Owner · North Barn",
  me: false,
  horses: 2,
  starts: 4,
  wins: 1,
  earningsCents: 8_640_000,
  followers: 12,
  followingCount: 3,
  posts: 2,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
};

async function mockMember(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const user = { id: ME, displayName: "Rita Owner", role: "member" };
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user } });
    if (path.startsWith("/api/workspaces")) return route.fallback();
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/community/me") return route.fulfill({ json: { person: me, settings: {} } });
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [], restricted: false } });
    if (path === "/api/community/people") return route.fulfill({ json: { people: [other], page: 1, hasNext: false } });
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [], next: null } });
    if (path === "/api/community/feed/new") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: {} });
  });
}

async function openMenu(page: Page, width: number) {
  if (width <= 900) {
    await page.getByRole("button", { name: "Open menu" }).click();
    return page.getByRole("dialog", { name: "Navigation" }).getByRole("navigation", { name: "Main" });
  }
  return page.getByRole("complementary", { name: "Workspace navigation" }).getByRole("navigation", { name: "Main" });
}

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

for (const width of [390, 768, 1440]) {
  test(`Members is one tap from the side menu at ${width}px`, async ({ page }) => {
    await mockMember(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/dashboard");

    const nav = await openMenu(page, width);
    const feeds = nav.getByRole("link", { name: "Feeds", exact: true });
    const members = nav.getByRole("link", { name: "Members", exact: true });
    await expect(members).toBeVisible();
    await expect(members).toHaveAttribute("href", "/community?tab=members");
    await members.scrollIntoViewIfNeeded();

    const feedsBox = await feeds.boundingBox();
    const membersBox = await members.boundingBox();
    expect(membersBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(Math.abs((membersBox?.x ?? 0) - (feedsBox?.x ?? 0))).toBeLessThanOrEqual(1);
    expect((membersBox?.y ?? 0) - ((feedsBox?.y ?? 0) + (feedsBox?.height ?? 0))).toBeGreaterThanOrEqual(0);
    expect((membersBox?.y ?? 0) - ((feedsBox?.y ?? 0) + (feedsBox?.height ?? 0))).toBeLessThanOrEqual(8);
    await noSidewaysScroll(page);

    await members.click();
    await expect(page).toHaveURL(/\/community\?tab=members$/);
    await expect(page.getByRole("navigation", { name: "Community sections" }).getByRole("button", { name: "Members" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("searchbox", { name: "Search members" })).toBeVisible();
    await expect(page.getByText("Alex Trainer")).toBeVisible();
    await noSidewaysScroll(page);

    const after = await openMenu(page, width);
    await expect(after.getByRole("link", { name: "Members", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(after.getByRole("link", { name: "Feeds", exact: true })).not.toHaveAttribute("aria-current", "page");
    if (width <= 900) await page.keyboard.press("Escape");
  });
}

test("the Feed and Members toggle still switches tabs, and Back returns", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/community");
  const tabs = page.getByRole("navigation", { name: "Community sections" });
  const side = page.getByRole("navigation", { name: "Main" });

  await expect(tabs.getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
  await expect(side.getByRole("link", { name: "Feeds", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(side.getByRole("link", { name: "Members", exact: true })).not.toHaveAttribute("aria-current", "page");

  await tabs.getByRole("button", { name: "Members" }).click();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await expect(tabs.getByRole("button", { name: "Members" })).toHaveAttribute("aria-pressed", "true");
  await expect(side.getByRole("link", { name: "Members", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(side.getByRole("link", { name: "Feeds", exact: true })).not.toHaveAttribute("aria-current", "page");

  await page.goBack();
  await expect(page).toHaveURL(/\/community$/);
  await expect(tabs.getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
  await expect(side.getByRole("link", { name: "Feeds", exact: true })).toHaveAttribute("aria-current", "page");

  await page.goForward();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await expect(tabs.getByRole("button", { name: "Members" })).toHaveAttribute("aria-pressed", "true");

  await tabs.getByRole("button", { name: "Feed" }).click();
  await expect(page).toHaveURL(/\/community$/);
  await expect(tabs.getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
});

test("a direct Members link opens the directory, and Back leaves it", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Members", exact: true }).click();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await expect(page.getByRole("searchbox", { name: "Search members" })).toBeVisible();

  await page.goto("/community?tab=members&sort=new");
  await expect(page.getByRole("navigation", { name: "Community sections" }).getByRole("button", { name: "Members" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Members", exact: true })).toHaveAttribute("aria-current", "page");

  await page.goBack();
  await expect(page).toHaveURL(/\/community\?tab=members$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
});
