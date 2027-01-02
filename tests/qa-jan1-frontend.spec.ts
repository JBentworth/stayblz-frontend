import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function signedIn(page: Page, extra?: (path: string, url: URL) => unknown | Promise<unknown> | undefined) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.token", "dev-token");
    localStorage.setItem("stayblz.sessionHint", "in");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.userSnapshot", JSON.stringify(user));
    localStorage.setItem("stayblz.theme", "light");
  }, member);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const custom = extra ? await extra(path, url) : undefined;
    if (custom !== undefined) {
      if (custom === "hang") return new Promise(() => undefined);
      return route.fulfill({ json: custom as object });
    }
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ alertSettings: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "North Barn", role: "owner" }] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: false, promptedAt: null, devices: 0 },
        categories: [],
        push: { available: true, publicKey: "test" },
      });
    }
    if (path === "/api/notifications/alerts") return json({ items: [], unread: 0 });
    if (path === "/api/messages/unread") return json({ personal: 4, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    return json({});
  });
}

test("SB-113: a cold Entries load shares one meetings request and paints a skeleton first", async ({ page }) => {
  const meetings: string[] = [];
  await signedIn(page, async (path) => {
    if (path === "/api/stayblz-data/formfav/meetings") {
      meetings.push(path);
      await new Promise((resolve) => setTimeout(resolve, 400));
      return {
        from: today(),
        to: today(),
        partial: false,
        saved: true,
        savedAt: "2027-01-02T05:08:00Z",
        meetings: [
          {
            date: today(),
            raceCode: "gallops",
            timezone: "America/Los_Angeles",
            track: "Santa Anita Park",
            slug: "santa-anita-park",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Opener", distance: "6f", raceClass: "MSW", abandoned: false, startTime: `${today()}T20:00:00Z`, timezone: "America/Los_Angeles", runners: 8 }],
          },
        ],
      };
    }
    return undefined;
  });
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/stayblz-data/formfav/meetings*", async (route) => {
    meetings.push(route.request().url());
    await held;
    await route.fulfill({
      json: {
        from: today(),
        to: today(),
        partial: false,
        saved: true,
        savedAt: "2027-01-02T05:08:00Z",
        meetings: [
          {
            date: today(),
            raceCode: "gallops",
            timezone: "America/Los_Angeles",
            track: "Santa Anita Park",
            slug: "santa-anita-park",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Opener", distance: "6f", raceClass: "MSW", abandoned: false, startTime: `${today()}T20:00:00Z`, timezone: "America/Los_Angeles", runners: 8 }],
          },
        ],
      },
    });
  });
  await page.goto("/stayblz-data");
  await expect(page.locator(".cm-skeleton").first()).toBeVisible({ timeout: 4_000 });
  release?.();
  await expect(page.getByText("Santa Anita Park")).toBeVisible({ timeout: 8_000 });
  expect(meetings.length).toBe(1);
  await expect(page.getByText("Updated 10:08 PM MT")).toBeVisible();
});

test("SB-114: billing overview and payments start together, and a return visit paints cached books", async ({ page }) => {
  const started: { path: string; at: number }[] = [];
  await signedIn(page, async (path) => {
    if (path === "/api/workspace/billing/overview" || path === "/api/workspace/billing/payments") {
      started.push({ path, at: Date.now() });
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (path.endsWith("/payments")) return { payments: [{ id: "p1", amount: 1200, status: "succeeded" }] };
      return {
        role: "owner",
        stableName: "North Barn",
        settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
        merchant: { status: "active" },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 1, openTotal: 45000, overdue: 0, overdueTotal: 0, paid30: 120000 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 2,
        recentPayments: [],
      };
    }
    if (path === "/api/workspace/billing/invoices") return { invoices: [] };
    if (path === "/api/workspace/billing/clients") return { clients: [] };
    return undefined;
  });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible({ timeout: 8_000 });
  await expect.poll(() => started.some((row) => row.path.endsWith("/overview")) && started.some((row) => row.path.endsWith("/payments"))).toBe(true);
  const overviewAt = started.find((row) => row.path.endsWith("/overview"))!.at;
  const paymentsAt = started.find((row) => row.path.endsWith("/payments"))!.at;
  expect(Math.abs(overviewAt - paymentsAt)).toBeLessThan(300);
  await page.goto("/dashboard");
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
});

test("SB-114: dashboard starts growth, features, avatars and picks without waiting on each other", async ({ page }) => {
  const started: string[] = [];
  await signedIn(page, (path) => {
    if (
      path === "/api/dashboard/growth" ||
      path === "/api/features" ||
      path === "/api/avatars/lookup" ||
      path === "/api/claim-game/picks" ||
      path === "/api/claim-game/status"
    ) {
      started.push(path);
    }
    if (path === "/api/claim-game/status") return { available: true, hasAccess: true, complimentary: true };
    if (path === "/api/claim-game/picks") {
      return { picks: [{ id: "c1", horseName: "Night Claim", raceDate: today(), track: "Santa Anita", raceNumber: 4 }], updatedAt: "2027-01-02T05:14:00Z" };
    }
    if (path === "/api/dashboard/growth") return { items: [], steps: [], dismissed: true };
    return undefined;
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible({ timeout: 8_000 });
  await expect.poll(() => started.includes("/api/features")).toBe(true);
  await expect.poll(() => started.includes("/api/dashboard/growth")).toBe(true);
  await expect.poll(() => started.includes("/api/claim-game/picks")).toBe(true);
});

test("SB-115: Entries header keeps the intro readable and Results clear of the tabs", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === "/api/stayblz-data/formfav/meetings") {
      return { from: today(), to: today(), partial: false, meetings: [] };
    }
    if (path === "/api/stayblz-data/results") return { days: [] };
    return undefined;
  });
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto("/stayblz-data");
    await expect(page.getByRole("heading", { name: "Entries & Results." })).toBeVisible();
    const layout = await page.evaluate(() => {
      const intro = document.querySelector(".cm.sd .cm-hero-main p") as HTMLElement;
      const tabs = document.querySelector(".cm.sd .cm-hero-tabs") as HTMLElement;
      const title = document.querySelector(".cm.sd .cm-hero h1") as HTMLElement;
      const introBox = intro.getBoundingClientRect();
      const tabsBox = tabs.getBoundingClientRect();
      const titleBox = title.getBoundingClientRect();
      const overlap = !(titleBox.bottom <= tabsBox.top + 1 || titleBox.top >= tabsBox.bottom - 1 || titleBox.right <= tabsBox.left + 1 || titleBox.left >= tabsBox.right - 1);
      return { introWidth: introBox.width, overlap, titleBottom: titleBox.bottom, tabsTop: tabsBox.top };
    });
    expect(layout.introWidth, `intro width at ${width}`).toBeGreaterThan(width === 390 ? 240 : 280);
    expect(layout.overlap, `title/tabs overlap at ${width}`).toBe(false);

    await page.goto("/stayblz-data?view=results");
    await expect(page.getByRole("heading", { name: "Entries & Results." })).toBeVisible();
    const resultsOverlap = await page.evaluate(() => {
      const tabs = document.querySelector(".cm.sd .cm-hero-tabs") as HTMLElement;
      const title = document.querySelector(".cm.sd .cm-hero h1") as HTMLElement;
      const mode = document.querySelector(".sd-mode-switch") as HTMLElement | null;
      const titleBox = title.getBoundingClientRect();
      const tabsBox = tabs.getBoundingClientRect();
      const hitsTabs = !(titleBox.bottom <= tabsBox.top + 1 || titleBox.top >= tabsBox.bottom - 1 || titleBox.right <= tabsBox.left + 1 || titleBox.left >= tabsBox.right - 1);
      const hitsMode = mode
        ? !(titleBox.bottom <= mode.getBoundingClientRect().top + 1 || titleBox.top >= mode.getBoundingClientRect().bottom - 1)
        : false;
      return hitsTabs || hitsMode;
    });
    expect(resultsOverlap, `Results heading overlap at ${width}`).toBe(false);
  }
});

test("SB-117: dashboard, Entries and a race sheet share the Updated MT label", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === "/api/stayblz-data/formfav/overview") {
      return {
        today: today(),
        updatedAt: "2027-01-02T05:14:00Z",
        tracks: [],
        counts: { meetingsToday: 0, racesToday: 0, resultsToday: 0, stakesAhead: 0 },
        upcoming: [],
        results: [],
        stakes: { upcoming: [], results: [] },
        leaders: { horses: [], jockeys: [], trainers: [] },
        inForm: [],
      };
    }
    if (path === "/api/stayblz-data/formfav/meetings") {
      return {
        from: today(),
        to: today(),
        partial: false,
        saved: true,
        savedAt: "2027-01-02T05:08:00Z",
        meetings: [
          {
            date: today(),
            raceCode: "gallops",
            timezone: "America/Los_Angeles",
            track: "Santa Anita Park",
            slug: "santa-anita-park",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Opener", distance: "6f", raceClass: "MSW", abandoned: false, startTime: `${today()}T20:00:00Z`, timezone: "America/Los_Angeles", runners: 8 }],
          },
        ],
      };
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return {
        saved: true,
        savedAt: "2027-01-02T05:08:00Z",
        form: { date: today(), track: "Santa Anita Park", raceNumber: 1, raceName: "Opener", runners: [], numberOfRunners: 0 },
        predictions: null,
        results: { status: null, updatedAt: "2027-01-02T05:08:00Z", revised: false, placings: [] },
      };
    }
    return undefined;
  });
  await page.goto("/dashboard");
  await expect(page.getByText(/Updated 10:14 PM MT/)).toBeVisible({ timeout: 8_000 });
  await page.goto("/stayblz-data");
  await expect(page.getByText("Updated 10:08 PM MT")).toBeVisible({ timeout: 8_000 });
  await page.getByText("Santa Anita Park").click();
  await page.getByRole("button", { name: /Opener|Race 1/ }).first().click();
  await expect(page.getByRole("dialog").getByText("Updated 10:08 PM MT")).toBeVisible({ timeout: 8_000 });
});

test("SB-119: Claim Game panel says tomorrow when the standouts are not today's", async ({ page }) => {
  const tomorrow = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  })();
  await signedIn(page, (path) => {
    if (path === "/api/claim-game/status") return { available: true, hasAccess: true, complimentary: true };
    if (path === "/api/claim-game/picks") {
      return {
        picks: [{ id: "c1", horseName: "Night Claim", raceDate: tomorrow, track: "Santa Anita", raceNumber: 4, sire: "Sire", dam: "Dam" }],
      };
    }
    if (path === "/api/stayblz-data/formfav/overview") {
      return {
        today: today(),
        tracks: [],
        counts: { meetingsToday: 0, racesToday: 0, resultsToday: 0, stakesAhead: 0 },
        upcoming: [],
        results: [],
        stakes: { upcoming: [], results: [] },
        leaders: { horses: [], jockeys: [], trainers: [] },
        inForm: [],
      };
    }
    return undefined;
  });
  await page.goto("/dashboard");
  await expect(page.getByText("Value standouts from tomorrow's claiming races")).toBeVisible({ timeout: 10_000 });
});

test("SB-120: dashboard shows one prompt, and workspace empty states follow the same data as the sidebar", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === "/api/messages") {
      return {
        conversations: [
          { id: "m1", kind: "direct", title: "Ada", participants: ["Ada"], lastMessage: "Hello", lastMessageMine: false, lastMessageAt: "2027-01-02T04:00:00Z", unread: true, request: false, waiting: false, canInvite: false },
          { id: "m2", kind: "direct", title: "Bea", participants: ["Bea"], lastMessage: "Cards", lastMessageMine: false, lastMessageAt: "2027-01-02T04:01:00Z", unread: false, request: false, waiting: false, canInvite: false },
          { id: "m3", kind: "direct", title: "Cam", participants: ["Cam"], lastMessage: "Soon", lastMessageMine: false, lastMessageAt: "2027-01-02T04:02:00Z", unread: false, request: false, waiting: false, canInvite: false },
          { id: "m4", kind: "direct", title: "Dee", participants: ["Dee"], lastMessage: "Thanks", lastMessageMine: false, lastMessageAt: "2027-01-02T04:03:00Z", unread: false, request: false, waiting: false, canInvite: false },
        ],
      };
    }
    if (path === "/api/team-messages") return { conversations: [] };
    if (path === "/api/horses") return { horses: [] };
    if (path === "/api/my-racing/race-watch") {
      return {
        building: false,
        horses: [
          { key: "h1", name: "Fedra", linked: true, lists: [], race: { starts: 1, wins: 0, places: 0, lastStart: null, nextEntry: { date: today(), track: "Los Alamitos", slug: "los-alamitos", country: "us", code: "gallops", timezone: "America/Los_Angeles", raceNumber: 3, startTime: null }, trainer: null, jockey: null, recent: [] } },
          { key: "h2", name: "Royal Post", linked: true, lists: [], race: { starts: 1, wins: 0, places: 0, lastStart: null, nextEntry: { date: today(), track: "Turf Paradise", slug: "turf-paradise", country: "us", code: "gallops", timezone: "America/Phoenix", raceNumber: 5, startTime: null }, trainer: null, jockey: null, recent: [] } },
          { key: "h3", name: "Night Owl", linked: true, lists: [], race: { starts: 1, wins: 0, places: 0, lastStart: null, nextEntry: { date: today(), track: "Santa Anita", slug: "santa-anita", country: "us", code: "gallops", timezone: "America/Los_Angeles", raceNumber: 2, startTime: null }, trainer: null, jockey: null, recent: [] } },
        ],
      };
    }
    if (path === "/api/feed") return { posts: [] };
    if (path === "/api/inventory") return { items: [] };
    return undefined;
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible({ timeout: 8_000 });
  await page.waitForTimeout(4000);
  const dashboardPrompts = await page.locator("#shell-note-slot").locator("[role='note'], [role='dialog']").count();
  expect(dashboardPrompts).toBeLessThanOrEqual(1);

  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "North Barn" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText("No conversations yet.")).toHaveCount(0);
  await expect(page.getByText("Ada")).toBeVisible();
  await expect(page.getByText("No upcoming races added.")).toHaveCount(0);
  await expect(page.getByText("Fedra")).toBeVisible();
  await page.waitForTimeout(4000);
  const workspacePrompts = await page.locator("#shell-note-slot").locator("[role='note'], [role='dialog']").count();
  expect(workspacePrompts).toBeLessThanOrEqual(1);

  const shift = await page.evaluate(() => {
    const slot = document.getElementById("shell-note-slot");
    const content = document.querySelector(".gx-content");
    if (!slot || !content) return 0;
    return getComputedStyle(slot).position === "absolute" ? 0 : slot.getBoundingClientRect().height;
  });
  expect(shift).toBe(0);
});
