/**
 * SB-076: /dashboard section numbers stay put while /api/features and
 * /api/ai/status are in flight, body numbers stay contiguous, and race
 * overview starts without waiting for FormFav status.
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

/** Admin order puts Claim Game at 03, Stakes deadlines at 04, and Workouts at 05. */
const admin = {
  ...member,
  username: "admin@example.test",
  displayName: "Admin User",
  role: "admin",
  platformRole: "admin",
  email: "admin@example.test",
  profile: { ...member.profile, firstName: "Admin", lastName: "User" },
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

const JUMPS_WITH_STAKES_AND_AI = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const ADMIN_SECTIONS = [
  "racing-desk",
  "your-horses",
  "claim-game",
  "nominations",
  "workouts",
  "ai-tools",
  "stakes",
  "breeding",
  "leaderboard",
  "in-form",
  "my-racing",
  "racing-notes",
];

async function jumpNumbers(page: Page) {
  return page.locator(".gd-jumps .gd-jump-num").allTextContents();
}

async function sectionNumber(page: Page, id: string) {
  const section = page.locator(`#${id}`);
  const numbered = section.locator(".gd-num");
  if (await numbered.count()) return ((await numbered.textContent()) ?? "").trim();
  const label = ((await section.locator(".ov-section-heading span").first().textContent()) ?? "").trim();
  return label.slice(0, 2);
}

async function bodyNumbers(page: Page) {
  const numbers: string[] = [];
  for (const id of ADMIN_SECTIONS) numbers.push(await sectionNumber(page, id));
  return numbers;
}

async function mockDashboard(
  page: Page,
  options: {
    user?: typeof member;
    features?: Record<string, unknown>;
    aiStatus?: Record<string, unknown>;
    holdFeatures?: Promise<void>;
    holdAiStatus?: Promise<void>;
    holdStatus?: Promise<void>;
    onRequest?: (path: string) => void;
  } = {},
) {
  const user = options.user ?? member;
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
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") {
      if (options.holdFeatures) await options.holdFeatures;
      return json(options.features ?? { nominationsCalendar: true });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status") {
      if (options.holdAiStatus) await options.holdAiStatus;
      return json(options.aiStatus ?? { available: false });
    }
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

test("delaying /api/features and /api/ai/status keeps jump numbers 01–12 and contiguous body numbers", async ({ page }) => {
  let releaseFeatures!: () => void;
  let releaseAi!: () => void;
  const holdFeatures = new Promise<void>((resolve) => {
    releaseFeatures = resolve;
  });
  const holdAiStatus = new Promise<void>((resolve) => {
    releaseAi = resolve;
  });
  await mockDashboard(page, {
    user: admin,
    holdFeatures,
    holdAiStatus,
    features: { nominationsCalendar: true },
    aiStatus: { available: true },
  });
  await page.goto("/dashboard");

  const jumps = page.getByRole("navigation", { name: "Overview sections" });
  await expect(jumps).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stakes deadlines/ })).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stayblz AI/ })).toBeVisible();
  await expect(page.locator("#nominations").getByRole("heading", { name: "Stakes deadlines" })).toBeVisible();
  await expect(page.locator("#nominations .gd-num")).toHaveText("04");
  await expect(page.locator("#ai-tools").getByRole("heading", { name: "Stayblz AI" })).toBeVisible();
  await expect(page.locator("#claim-game .gd-num")).toHaveText("03");
  await expect(page.locator("#workouts .gd-num")).toHaveText("05");
  expect(await jumpNumbers(page)).toEqual(JUMPS_WITH_STAKES_AND_AI);
  expect(await bodyNumbers(page)).toEqual(JUMPS_WITH_STAKES_AND_AI);

  releaseFeatures();
  releaseAi();
  await expect(page.locator("#nominations").getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
  await expect(page.locator("#nominations .gd-num")).toHaveText("04");
  await expect(page.locator("#ai-tools").getByRole("link", { name: /Open Stayblz AI/ })).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stakes deadlines/ })).toBeVisible();
  await expect(jumps.getByRole("link", { name: /Stayblz AI/ })).toBeVisible();
  expect(await jumpNumbers(page)).toEqual(JUMPS_WITH_STAKES_AND_AI);
  expect(await bodyNumbers(page)).toEqual(JUMPS_WITH_STAKES_AND_AI);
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
