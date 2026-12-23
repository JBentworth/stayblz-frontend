import { expect, test, type Page } from "@playwright/test";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDaGlyaW5nbyIsImJyZWVkIjoiIiwidHJhaW5lciI6IiIsInN0YXJ0cyI6bnVsbCwid2lucyI6bnVsbCwicGxhY2VzIjpudWxsLCJsb2ciOm51bGx9";
const ME = "11111111-1111-4111-8111-111111111111";
const TRACKED = "virtual-chiringo";

const member = {
  id: ME,
  username: "rita",
  displayName: "Rita Owner",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "rita@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Rita", lastName: "Owner", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function mockGuest(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" },
      });
    }
    if (path === "/api/search/catalog") {
      return route.fulfill({
        json: { results: [{ displayName: "Chiringo", hipIndexId: "hip-chiringo" }] },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function mockMember(page: Page, { following = false, failFollow = false } = {}) {
  const state = { added: following, id: following ? TRACKED : null };
  const posts: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" },
      });
    }
    if (path === "/api/search/catalog") {
      return route.fulfill({
        json: { results: [{ displayName: "Chiringo", hipIndexId: "hip-chiringo" }] },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: state.added, id: state.id } });
    if (path === "/api/my-racing/virtual" && method === "POST") {
      const body = request.postDataJSON();
      posts.push({ path, body });
      if (failFollow) return route.fulfill({ status: 503, json: { error: "Your follow could not be saved. Please try again." } });
      state.added = true;
      state.id = TRACKED;
      return route.fulfill({ json: { horse: { id: TRACKED, name: "Chiringo", source: "formfav" } } });
    }
    if (path === `/api/my-racing/virtual/${TRACKED}/remove` && method === "POST") {
      posts.push({ path, body: request.postDataJSON() });
      state.added = false;
      state.id = null;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  return { posts, state };
}

async function noOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
}

test("a signed-out ff_ horse page puts Follow in the hero beside catalog and Share", async ({ page }) => {
  await mockGuest(page);
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  const actions = page.locator(".ph-actions");
  const follow = actions.getByRole("link", { name: "Follow", exact: true });
  const catalog = actions.getByRole("link", { name: "Pedigree catalog page" });
  const share = actions.getByRole("button", { name: "Share Chiringo" });
  await expect(follow).toBeVisible();
  await expect(catalog).toBeVisible();
  await expect(share).toBeVisible();
  await expect(follow).toHaveAttribute("href", /\/login\?/);
  await expect(follow).toHaveAttribute("href", /returnTo=/);
  await expect(follow).toHaveAttribute("href", /promptFollow/);

  const followBox = await follow.boundingBox();
  const catalogBox = await catalog.boundingBox();
  const shareBox = await share.boundingBox();
  expect(followBox && catalogBox && shareBox).toBeTruthy();
  expect(followBox!.x).toBeLessThan(catalogBox!.x);
  expect(catalogBox!.x).toBeLessThan(shareBox!.x);
  expect(Math.abs(followBox!.y - catalogBox!.y)).toBeLessThan(8);
  expect(Math.abs(catalogBox!.y - shareBox!.y)).toBeLessThan(8);

  await follow.click();
  await expect(page).toHaveURL(/\/login\?/);
  await expect(page).toHaveURL(/returnTo=/);
  await expect(page).toHaveURL(/promptFollow/);
});

test("a signed-in member can follow and unfollow Chiringo from the hero", async ({ page }) => {
  const { posts } = await mockMember(page);
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  const follow = page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true });
  await expect(follow).toBeVisible();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".ph-actions").getByRole("link", { name: "Pedigree catalog page" })).toBeVisible();
  await follow.click();
  const following = page.locator(".ph-actions").getByRole("button", { name: "Following", exact: true });
  await expect(following).toHaveAttribute("aria-pressed", "true");
  expect(posts[0]).toEqual({
    path: "/api/my-racing/virtual",
    body: { source: "formfav", formfavName: "Chiringo", formfavCode: "gallops" },
  });
  await following.click();
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true })).toHaveAttribute("aria-pressed", "false");
  expect(posts.at(-1)?.path).toBe(`/api/my-racing/virtual/${TRACKED}/remove`);
});

test("returning with promptFollow follows the horse once", async ({ page }) => {
  const { posts } = await mockMember(page);
  await page.goto(`/h/${ID}?promptFollow=1`);
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Following", exact: true })).toBeVisible();
  expect(posts).toHaveLength(1);
  await expect(page).not.toHaveURL(/promptFollow/);
});

test("a failed hero follow stays on Follow and says so", async ({ page }) => {
  await mockMember(page, { failFollow: true });
  await page.goto(`/h/${ID}`);
  await page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your follow could not be saved. Please try again." })).toBeVisible();
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("the hero Follow control fits phone and desktop in light and dark", async ({ page }) => {
  await mockGuest(page);
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    await page.goto(`/h/${ID}`);
    await expect(page.locator(".ph-actions").getByRole("link", { name: "Follow", exact: true })).toBeVisible();
    for (const width of [390, 768, 1280, 1440]) {
      await noOverflow(page, width);
      const box = await page.locator(".ph-actions").getByRole("link", { name: "Follow", exact: true }).boundingBox();
      expect(box && box.height >= 44 && box.width >= 44, `${theme} ${width}px follow`).toBeTruthy();
      const colors = await page.locator(".ph-actions .ph-follow-btn").evaluate((el) => {
        const style = getComputedStyle(el);
        return { color: style.color, background: style.backgroundImage };
      });
      expect(colors.background, `${theme} ${width}px gradient`).toContain("linear-gradient");
      if (theme === "dark") expect(colors.color, `${theme} ${width}px follow ink`).toBe("rgb(6, 32, 22)");
    }
  }
});
