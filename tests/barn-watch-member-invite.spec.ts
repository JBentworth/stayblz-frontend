import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherBarn = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const cameraId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const owner = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const groom = { id: "f6666666-6666-4666-8666-666666666666", displayName: "Eduardo Araujo", role: "member" };
const inviteId = "44444444-4444-4444-8444-444444444450";

const cameras = [
  {
    id: cameraId,
    name: "Foaling stall",
    hasMain: true,
    hasSnapshot: false,
    status: "test" as const,
    isTest: true,
    playbackPath: `/api/barns/${stable}/cameras/${cameraId}/hls/index.m3u8`,
    mainPlaybackPath: `/api/barns/${stable}/cameras/${cameraId}/hls/main/index.m3u8`,
    snapshotPath: null,
  },
];

type MockState = {
  invited: boolean;
  accepted: boolean;
  declined: boolean;
  posts: { path: string; body: unknown }[];
};

async function mockApp(
  page: Page,
  opts: {
    user?: typeof owner;
    role?: "owner" | "manager" | "member";
    stables?: { id: string; name: string; role: string }[];
    targets?: unknown;
    blocked?: boolean;
    theme?: "light" | "dark";
    notifiedEventId?: string;
    alarm?: boolean;
  } = {},
) {
  const user = opts.user ?? owner;
  const role = opts.role ?? "owner";
  const stables = opts.stables ?? [{ id: stable, name: "Supreme Q Racing", role }];
  const state: MockState = { invited: false, accepted: false, declined: false, posts: [] };
  await page.addInitScript((theme) => {
    localStorage.setItem("stayblz.theme", theme);
    sessionStorage.setItem("stayblz.screenshot", "1");
  }, opts.theme ?? "light");
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnWatch: true, barnWatchCalls: true });
    if (path === "/api/workspaces") return json({ stables });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [], blocked: opts.blocked ? [{ id: groom.id }] : [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/avatars/lookup") return json({ avatars: {} });
    if (path === `/api/barns/${stable}/cameras` || path === `/api/barns/${otherBarn}/cameras`) return json(cameras);
    if (path === `/api/barns/${stable}/watch-invites` && method === "GET") {
      return json({
        viewers: [],
        pending: state.invited
          ? [{ id: inviteId, name: "Eduardo Araujo", email: null, phone: null, invitedUserId: groom.id, status: "pending" }]
          : [],
        invites: state.invited
          ? [{ id: inviteId, name: "Eduardo Araujo", email: null, phone: null, invitedUserId: groom.id, status: "pending" }]
          : [],
      });
    }
    if (path === `/api/barns/${stable}/watch-invites` && method === "POST") {
      const body = route.request().postDataJSON();
      state.posts.push({ path, body });
      if (body && typeof body === "object" && "userId" in body) {
        state.invited = true;
        return json(
          {
            id: inviteId,
            userId: groom.id,
            invitedUserId: groom.id,
            name: "Eduardo Araujo",
            status: "pending",
            email: null,
            phone: null,
            emailSent: false,
            smsSent: false,
            notified: true,
            invitePath: `/barn-watch/invite/member/${inviteId}`,
          },
          201,
        );
      }
      return json({ error: "unexpected invite" }, 400);
    }
    if (path === `/api/barns/${stable}/watch-people`) {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      if (q.length < 2) return json({ error: "Type at least 2 characters of a name or the full email.", code: "barn_watch_search_query" }, 400);
      const people = [];
      if ("eduardo araujo".includes(q) || q.includes("eduardo") || q.includes("araujo")) {
        people.push({
          id: groom.id,
          displayName: "Eduardo Araujo",
          username: null,
          handle: null,
          avatarUrl: null,
          avatar: null,
          status: state.invited ? "invited" : "none",
          canInvite: !state.invited,
        });
      }
      if (q.includes("sam")) {
        people.push({
          id: "22222222-2222-4222-8222-222222222222",
          displayName: "Sam Watcher",
          username: null,
          handle: null,
          avatarUrl: null,
          status: "viewer",
          canInvite: false,
        });
      }
      if (q.includes("member")) {
        people.push({
          id: "33333333-3333-4333-8333-333333333333",
          displayName: "Barn Member",
          username: null,
          handle: null,
          avatarUrl: null,
          status: "member",
          canInvite: false,
        });
      }
      return json({ people });
    }
    if (path === `/api/barns/${stable}/watch-oncall`) return json({ userIds: [] });
    if (path === `/api/barns/${stable}/watch-alerts/me`) return json({ inApp: true, sms: false, email: false, call: false });
    if (path === `/api/barns/${stable}/watch-events`) {
      return json(
        opts.alarm
          ? [{ id: "event-viewer-1", cameraId, cameraName: "Foaling stall", type: "foaling", severity: "high", createdAt: "2027-01-02T08:05:00.000Z", acknowledged: false }]
          : [],
      );
    }
    if (path === `/api/barn-watch/${stable}/cameras/${cameraId}/pause`) {
      return json({ cameraId, pausedUntil: null, pausedBy: null });
    }
    if (path.startsWith(`/api/barns/${stable}/cameras/`) && path.endsWith("/monitoring")) {
      return json({ mode: "watch", sensitivity: "med", threshold: 0.65, timezone: "America/Denver", schedule: "always", zones: [], recipients: null });
    }
    if (path === "/api/barn-watch/invite-targets") {
      if (opts.targets) return json(opts.targets);
      return json({
        user: { id: groom.id, displayName: "Eduardo Araujo", username: null, handle: null, avatarUrl: null },
        barns: [{ barnId: stable, barnName: "Supreme Q Racing", role: "owner", status: state.invited ? "invited" : "none", canInvite: !state.invited, inviteId: state.invited ? inviteId : null }],
      });
    }
    if (path === `/api/community/people/${groom.id}`) {
      return json({
        person: {
          id: groom.id,
          name: "Eduardo Araujo",
          headline: "Groom",
          me: user.id === groom.id,
          horses: 0,
          starts: 0,
          wins: 0,
          earningsCents: null,
          followers: 0,
          followingCount: 0,
          posts: 0,
          isFollowing: false,
          followsYou: false,
          inventoryOpen: false,
          lastActive: null,
          joinedAt: "2026-11-01T00:00:00Z",
        },
      });
    }
    if (path === `/api/community/people/${groom.id}/horses`) return json({ horses: [], restricted: false });
    if (path === `/api/community/people/${owner.id}`) {
      return json({
        person: {
          id: owner.id,
          name: "Ada Owner",
          headline: "Owner",
          me: true,
          horses: 0,
          starts: 0,
          wins: 0,
          earningsCents: null,
          followers: 0,
          followingCount: 0,
          posts: 0,
          isFollowing: false,
          followsYou: false,
          inventoryOpen: false,
          lastActive: null,
          joinedAt: "2026-11-01T00:00:00Z",
        },
      });
    }
    if (path.startsWith("/api/community/")) return json({ horses: [], posts: [], people: [] });
    if (path === `/api/barns/watch-invites/id/${inviteId}` && method === "GET") {
      return json({
        id: inviteId,
        barnId: stable,
        barnName: "Supreme Q Racing",
        inviterName: "Ada Owner",
        status: state.declined ? "declined" : state.accepted ? "accepted" : "pending",
      });
    }
    if (path === `/api/barns/watch-invites/id/${inviteId}/accept` && method === "POST") {
      state.posts.push({ path, body: {} });
      state.accepted = true;
      return json({ barnId: stable, livePath: `/barn-watch/${stable}`, access: "viewer" });
    }
    if (path === `/api/barns/watch-invites/id/${inviteId}/decline` && method === "POST") {
      state.posts.push({ path, body: {} });
      state.declined = true;
      return json({ declined: true, id: inviteId });
    }
    if (path.startsWith("/api/notifications")) {
      return json({
        items: opts.notifiedEventId
          ? [{ id: "n1", kind: "reproduction", link: `/barn-watch/${stable}?camera=${cameraId}&event=${opts.notifiedEventId}`, title: "Foaling", body: "Open the live view.", at: "2027-01-02T08:05:00.000Z", read: false }]
          : [],
        unread: 0,
        settings: {},
        categories: [],
      });
    }
    return json({});
  });
  return state;
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("People tab finds a Stayblz member, confirms, and lists the pending invite at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await mockApp(page);
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("tab", { name: "Cameras" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("tab", { name: "People" }).click();
  await expect(page.getByLabel("Find someone on Stayblz")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Not on Stayblz? Invite by email or phone" })).toBeVisible();
  await page.getByLabel("Find someone on Stayblz").fill("E");
  await page.waitForTimeout(400);
  await expect(page.getByRole("list", { name: "Stayblz members" })).toHaveCount(0);
  await page.getByLabel("Find someone on Stayblz").fill("Eduardo");
  const results = page.getByRole("list", { name: "Stayblz members" });
  await expect(results.getByText("Eduardo Araujo")).toBeVisible();
  await expect(results.getByRole("button", { name: "Invite" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-member-search-390.png`, fullPage: true });
  await results.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByText("Invite Eduardo Araujo to watch Supreme Q Racing cameras?")).toBeVisible();
  expect(state.posts).toEqual([]);
  await page.screenshot({ path: `${ART}/barn-watch-member-confirm-390.png`, fullPage: true });
  await page.getByRole("button", { name: "Send", exact: true }).first().click();
  await expect(page.locator(".bw-people").getByText("Eduardo Araujo")).toBeVisible();
  await expect(page.getByText("In-app invite")).toBeVisible();
  expect(state.posts).toEqual([{ path: `/api/barns/${stable}/watch-invites`, body: { userId: groom.id } }]);
  expect(JSON.stringify(state.posts[0]?.body)).not.toMatch(/email|phone|sms/i);
  await noHorizontalOverflow(page);
});

test("search chips cover invited, viewer, and member at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page);
  await page.goto("/workspace/barn-watch");
  await page.getByRole("tab", { name: "People" }).click();
  await page.getByLabel("Find someone on Stayblz").fill("Sam");
  const results = page.getByRole("list", { name: "Stayblz members" });
  await expect(results.getByText("Viewer", { exact: true })).toBeVisible();
  await expect(results.getByRole("button", { name: "Invite" })).toHaveCount(0);
  await page.getByLabel("Find someone on Stayblz").fill("Member");
  await expect(results.getByText("Member", { exact: true })).toBeVisible();
});

test("a manager cannot search or invite from People or a profile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page, { role: "manager" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("tab", { name: "Cameras" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tab", { name: "People" })).toHaveCount(0);
  await expect(page.getByLabel("Find someone on Stayblz")).toHaveCount(0);
  await page.goto(`/community/people/${groom.id}`);
  await expect(page.getByRole("heading", { name: "Eduardo Araujo" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Invite to Barn Watch" })).toHaveCount(0);
});

test("profile Invite to Barn Watch confirms one barn at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await mockApp(page);
  await page.goto(`/community/people/${groom.id}`);
  await expect(page.getByRole("button", { name: "Invite to Barn Watch" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Block" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-member-profile-390.png`, fullPage: true });
  await page.getByRole("button", { name: "Invite to Barn Watch" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Invite Eduardo Araujo to watch Supreme Q Racing cameras?");
  expect(state.posts).toEqual([]);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Invited")).toBeVisible();
  expect(state.posts[0]?.body).toEqual({ userId: groom.id });
  await noHorizontalOverflow(page);
});

test("profile invite hides for yourself and blocked members", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page, { user: groom, stables: [] });
  await page.goto(`/community/people/${groom.id}`);
  await expect(page.getByRole("heading", { name: "Eduardo Araujo" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Invite to Barn Watch" })).toHaveCount(0);

  await mockApp(page, { blocked: true, targets: { user: null, barns: [] } });
  await page.goto(`/community/people/${groom.id}`);
  await expect(page.getByRole("button", { name: "Block" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Invite to Barn Watch" })).toHaveCount(0);
});

test("profile invite asks for a barn when several barns can invite", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page, {
    stables: [
      { id: stable, name: "Supreme Q Racing", role: "owner" },
      { id: otherBarn, name: "Other Barn", role: "manager" },
    ],
    targets: {
      user: { id: groom.id, displayName: "Eduardo Araujo", handle: null, avatarUrl: null },
      barns: [
        { barnId: stable, barnName: "Supreme Q Racing", role: "owner", status: "none", canInvite: true, inviteId: null },
        { barnId: otherBarn, barnName: "Other Barn", role: "manager", status: "none", canInvite: true, inviteId: null },
      ],
    },
  });
  await page.goto(`/community/people/${groom.id}`);
  await page.getByRole("button", { name: "Invite to Barn Watch" }).click();
  await expect(page.getByRole("listbox", { name: "Choose a barn" })).toBeVisible();
  await page.getByRole("button", { name: "Other Barn" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Invite Eduardo Araujo to watch Other Barn cameras?");
});

test("invitee opens the notification link, accepts, and sees that barn's cameras", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await mockApp(page, { user: groom, stables: [] });
  await page.goto(`/barn-watch/invite/member/${inviteId}`);
  await expect(page.getByRole("heading", { name: /invited you to watch Supreme Q Racing cameras/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-member-accept-390.png`, fullPage: true });
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Foaling stall live view/ })).toBeVisible();
  await expect(page.getByText("Live cameras for Supreme Q Racing.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "People" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pause alerts/ })).toHaveCount(0);
  expect(state.accepted).toBe(true);
  await noHorizontalOverflow(page);
});

test("an invited viewer cannot clear, pause, or act on alerts unless notified on call", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page, { user: groom, stables: [], alarm: true });
  await page.goto(`/workspace/barn-watch?barn=${stable}`);
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I've got it" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pause alerts/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);

  await mockApp(page, { user: groom, stables: [], alarm: true, notifiedEventId: "event-viewer-1" });
  await page.goto(`/workspace/barn-watch?barn=${stable}`);
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
});

test("invitee can decline without opening cameras", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await mockApp(page, { user: groom, stables: [] });
  await page.goto(`/barn-watch/invite/member/${inviteId}`);
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(page.getByRole("heading", { name: "Invite declined" })).toBeVisible();
  expect(state.declined).toBe(true);
  expect(state.accepted).toBe(false);
});

for (const width of [375, 390, 430] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`member invite screens stay clear at ${width}px ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await mockApp(page, { theme });
      await page.goto("/workspace/barn-watch");
      await page.getByRole("tab", { name: "People" }).click();
      await page.getByLabel("Find someone on Stayblz").fill("Eduardo");
      const results = page.getByRole("list", { name: "Stayblz members" });
      await expect(results.getByText("Eduardo Araujo")).toBeVisible();
      await results.getByRole("button", { name: "Invite" }).click();
      await expect(page.getByText("Invite Eduardo Araujo to watch Supreme Q Racing cameras?")).toBeVisible();
      await noHorizontalOverflow(page);
      const send = page.getByRole("button", { name: "Send", exact: true }).first();
      await send.scrollIntoViewIfNeeded();
      const box = await send.boundingBox();
      const tabbar = page.locator(".gx-tabbar");
      const tabBox = await tabbar.boundingBox();
      expect(box).toBeTruthy();
      if (tabBox) expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(tabBox.y + 1);
    });
  }
}
