/**
 * SB-076: /dashboard section numbers stay put while /api/features is in flight,
 * and race overview starts without waiting for FormFav status.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const overview = {
  today: "2026-12-25",
  building: false,
  updatedAt: null,
  tracks: [],
  upcoming: [],
  results: [],
  stakes: { upcoming: [], results: [] },
  leaders: { horses: [], jockeys: [], trainers: [] },
  inForm: [],
};

const JUMPS_WITH_STAKES = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"];

async function jumpNumbers(page: Page) {
  return page.locator(".gd-jumps .gd-jump-num").allTextContents();
}

async function mockDashboard(
  page: Page,
  options: {
    features?: Record<string, unknown>;
    holdFeatures?: Promise<void>;
    holdStatus?: Promise<void>;
    onRequest?: (path: string) => void;
  } = {},
) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.ai.orb-welcome", "1");
    sessionStorage.removeItem("stayblz.features.last");
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    options.onRequest?.(path);
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      if (options.holdFeatures) await options.holdFeatures;
      return json(options.features ?? { nominationsCalendar: true });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/stayblz-data/formfav/status") {
      if (options.holdStatus) await options.holdStatus;
      return json({ enabled: true });
    }
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/race-watch") return json({ horses: [], building: false, updatedAt: null });
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] }, fetchedAt: "2026-12-25T06:00:00Z" });
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/claim-game/status") return json({ available: false });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    return json({});
  });
}

test("delaying /api/features on /dashboard keeps section jump numbers 01–11", async ({ page }) => {
  let releaseFeatures!: () => void;
  const holdFeatures = new Promise<void>((resolve) => {
    releaseFeatures = resolve;
  });
  await mockDashboard(page, { holdFeatures, features: { nominationsCalendar: true } });
  await page.goto("/dashboard");

  const jumps = page.getByRole("navigation", { name: "Overview sections" });
  await expect(jumps).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stakes deadlines/ })).toBeVisible();
  await expect(page.locator("#nominations").getByRole("heading", { name: "Stakes deadlines" })).toBeVisible();
  expect(await jumpNumbers(page)).toEqual(JUMPS_WITH_STAKES);

  releaseFeatures();
  await expect(page.locator("#nominations").getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stakes deadlines/ })).toBeVisible();
  expect(await jumpNumbers(page)).toEqual(JUMPS_WITH_STAKES);
});

test("formFav.overview() starts without waiting for formFav.status() to resolve", async ({ page }) => {
  let releaseStatus!: () => void;
  const holdStatus = new Promise<void>((resolve) => {
    releaseStatus = resolve;
  });
  const seen: string[] = [];
  await mockDashboard(page, {
    holdStatus,
    onRequest: (path) => {
      if (path === "/api/stayblz-data/formfav/status" || path === "/api/stayblz-data/formfav/overview") seen.push(path);
    },
  });
  await page.goto("/dashboard");

  await expect.poll(() => seen.includes("/api/stayblz-data/formfav/overview")).toBe(true);
  expect(seen).toContain("/api/stayblz-data/formfav/status");
  await expect(page.locator(".gd-toolbar")).toContainText("Loading US & Canada race data…");

  releaseStatus();
  await expect(page.locator(".gd-toolbar")).toContainText("US & Canada race data");
});

test("disabled FormFav status still shows that race data isn't available", async ({ page }) => {
  await mockDashboard(page);
  await page.route("**/api/stayblz-data/formfav/status", (route) => route.fulfill({ json: { enabled: false } }));
  await page.goto("/dashboard");
  await expect(page.locator(".gd-toolbar")).toContainText("Race data isn't available right now.");
});
