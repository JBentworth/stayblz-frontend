import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const cameraId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const owner = { id: "11111111-1111-4111-8111-111111111111", displayName: "Jason Berry", role: "member" };
const manager = { id: "55555555-5555-4555-8555-555555555555", displayName: "Melissa Klatt", role: "member" };
const groom = { id: "f6666666-6666-4666-8666-666666666666", displayName: "Steve Berry", role: "member" };
const memberInviteId = "44444444-4444-4444-8444-444444444450";
const guestInviteId = "44444444-4444-4444-8444-444444444451";
const emailInviteId = "44444444-4444-4444-8444-444444444452";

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

type InviteRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  invitedUserId: string | null;
  status: string;
  acceptedUserId?: string | null;
};

type MockState = {
  invites: InviteRow[];
  posts: { path: string; body: unknown }[];
  deletes: string[];
  accepted: boolean;
  declined: boolean;
};

async function mockApp(
  page: Page,
  opts: {
    user?: typeof owner;
    role?: "owner" | "manager" | "member";
    stables?: { id: string; name: string; role: string }[];
    alarm?: boolean;
    notifiedEventId?: string;
  } = {},
) {
  const user = opts.user ?? owner;
  const role = opts.role ?? "owner";
  const stables = opts.stables ?? (role === "member" ? [] : [{ id: stable, name: "Supreme Q Racing", role }]);
  const state: MockState = { invites: [], posts: [], deletes: [], accepted: false, declined: false };
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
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
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [], blocked: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/avatars/lookup") return json({ avatars: {} });
    if (path === `/api/barns/${stable}/cameras`) return json(cameras);
    if (path === `/api/barns/${stable}/watch-invites` && method === "GET") {
      const pending = state.invites.filter((row) => row.status === "pending");
      return json({
        owner: { id: owner.id, name: "Jason Berry", displayName: "Jason Berry", role: "owner" },
        managers: [{ id: manager.id, name: "Melissa Klatt", displayName: "Melissa Klatt", role: "manager" }],
        viewers: state.accepted
          ? [{ id: groom.id, name: "Steve Berry", displayName: "Steve Berry", role: "viewer", status: "accepted", sourceInviteId: memberInviteId }]
          : [],
        invites: state.invites,
        pending,
      });
    }
    if (path === `/api/barns/${stable}/watch-invites` && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      state.posts.push({ path, body });
      if (body.userId) {
        state.invites = [
          ...state.invites.filter((row) => row.id !== memberInviteId),
          { id: memberInviteId, name: "Steve Berry", email: null, phone: null, invitedUserId: groom.id, status: "pending" },
        ];
        return json(
          {
            id: memberInviteId,
            userId: groom.id,
            invitedUserId: groom.id,
            name: "Steve Berry",
            status: "pending",
            emailSent: false,
            smsSent: false,
            notified: true,
            invitePath: `/barn-watch/invite/member/${memberInviteId}`,
          },
          201,
        );
      }
      const name = typeof body.name === "string" ? body.name : "";
      const email = typeof body.email === "string" ? body.email : "";
      const phone = typeof body.phone === "string" ? body.phone : "";
      const id = email || phone ? emailInviteId : guestInviteId;
      state.invites = [
        ...state.invites.filter((row) => row.id !== id),
        { id, name, email: email || null, phone: phone || null, invitedUserId: null, status: "pending" },
      ];
      return json(
        {
          id,
          name,
          email: email || null,
          phone: phone || null,
          status: "pending",
          emailSent: !!email,
          smsSent: !!phone,
          copyableLink: `http://127.0.0.1:5178/barn-watch/invite/inviteTokShare`,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokShare`,
        },
        201,
      );
    }
    if (path.startsWith(`/api/barns/${stable}/watch-invites/`) && path.endsWith("/link") && method === "POST") {
      state.posts.push({ path, body: {} });
      return json({
        id: path.split("/").at(-2),
        copyableLink: `http://127.0.0.1:5178/barn-watch/invite/inviteTokShare`,
        inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokShare`,
      });
    }
    if (path.startsWith(`/api/barns/${stable}/watch-invites/`) && method === "DELETE") {
      const id = path.split("/").pop() ?? "";
      state.deletes.push(id);
      state.invites = state.invites.map((row) => (row.id === id ? { ...row, status: "revoked" } : row));
      return json({ revoked: true, id });
    }
    if (path === `/api/barns/${stable}/watch-people`) {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      if (q.length < 2) return json({ error: "Type at least 2 characters of a name or the full email.", code: "barn_watch_search_query" }, 400);
      const invited = state.invites.some((row) => row.invitedUserId === groom.id && row.status === "pending");
      const people = "steve berry".includes(q) || q.includes("steve") || q.includes("berry")
        ? [{ id: groom.id, displayName: "Steve Berry", username: null, handle: null, avatarUrl: null, avatar: null, status: invited ? "invited" : "none", canInvite: !invited }]
        : [];
      state.posts.push({ path: `${path}?q=${q}`, body: null });
      return json({ people });
    }
    if (path === `/api/barns/${stable}/watch-oncall`) {
      if (method === "PUT") return json(route.request().postDataJSON());
      return json({ userIds: [owner.id, manager.id] });
    }
    if (path === `/api/barns/${stable}/watch-alerts/me`) return json({ inApp: true, sms: true, email: true, call: true });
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
    if (path.startsWith(`/api/barns/${stable}/cameras/`) && path.endsWith("/token")) {
      return json({
        token: "tok-1",
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        playbackPath: `/api/barns/${stable}/cameras/${cameraId}/hls/index.m3u8?t=tok-1`,
      });
    }
    if (path.startsWith("/api/public/barn-watch/invites/")) {
      return json({ barnName: "Supreme Q Racing", inviterName: "Jason Berry", status: state.accepted ? "accepted" : "pending" });
    }
    if (path === `/api/barns/watch-invites/inviteTokShare/accept` && method === "POST") {
      state.posts.push({ path, body: {} });
      state.accepted = true;
      return json({ barnId: stable, livePath: `/barn-watch/${stable}`, access: "viewer" });
    }
    if (path === `/api/barns/watch-invites/id/${memberInviteId}` && method === "GET") {
      return json({
        id: memberInviteId,
        barnId: stable,
        barnName: "Supreme Q Racing",
        inviterName: "Jason Berry",
        status: state.declined ? "declined" : state.accepted ? "accepted" : "pending",
      });
    }
    if (path === `/api/barns/watch-invites/id/${memberInviteId}/accept` && method === "POST") {
      state.posts.push({ path, body: {} });
      state.accepted = true;
      return json({ barnId: stable, livePath: `/barn-watch/${stable}`, access: "viewer" });
    }
    if (path === `/api/barns/watch-invites/id/${memberInviteId}/decline` && method === "POST") {
      state.posts.push({ path, body: {} });
      state.declined = true;
      return json({ declined: true, id: memberInviteId });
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
    if (path === "/api/barn-watch/invite-targets") {
      return json({
        user: { id: groom.id, displayName: "Steve Berry", handle: null, avatarUrl: null },
        barns: [{ barnId: stable, barnName: "Supreme Q Racing", role: "owner", status: "none", canInvite: true, inviteId: null }],
      });
    }
    if (path.startsWith("/api/community/")) return json({ horses: [], posts: [], people: [], person: { id: groom.id, name: "Steve Berry", me: false } });
    return json({});
  });
  return state;
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const width of [390, 1440] as const) {
  test(`owner can search, invite, revoke, and share a camera link at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const state = await mockApp(page);
    await page.goto("/workspace/barn-watch?tab=people");
    await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-people").getByText("Jason Berry")).toBeVisible();
    await expect(page.locator(".bw-people").getByText("Melissa Klatt")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
    await page.getByLabel("Find someone on Stayblz").fill("Steve Berry");
    const results = page.getByRole("list", { name: "Stayblz members" });
    await expect(results.getByText("Steve Berry")).toBeVisible();
    expect(state.posts.some((row) => row.path.includes("/watch-people?q=steve berry"))).toBe(true);
    await results.getByRole("button", { name: "Invite" }).click();
    await expect(page.getByText("Invite Steve Berry to watch Supreme Q Racing cameras?")).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).first().click();
    await expect(page.getByText("Invite Steve Berry to watch Supreme Q Racing cameras?")).toHaveCount(0);
    await results.getByRole("button", { name: "Invite" }).click();
    await page.getByRole("button", { name: "Send", exact: true }).first().click();
    await expect(page.getByText("Invite sent.")).toBeVisible();
    await expect(page.locator(".bw-people").getByText("Steve Berry")).toBeVisible();
    expect(state.posts.some((row) => row.path === `/api/barns/${stable}/watch-invites` && (row.body as { userId?: string }).userId === groom.id)).toBe(true);
    await page.locator(".bw-people li").filter({ hasText: "Steve Berry" }).getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Cancel invite" }).click();
    await expect(page.getByText("Invite cancelled.")).toBeVisible();
    expect(state.deletes).toContain(memberInviteId);

    await page.getByRole("textbox", { name: "Name" }).fill("Pat Guest");
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Share link created.")).toBeVisible();
    await expect(page.getByLabel("Invite link")).toHaveValue(/barn-watch\/invite\/inviteTokShare/);
    await page.locator(".bw-created").getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByText("Link copied.")).toBeVisible();
    await expect(page.locator(".bw-created").getByRole("button", { name: "Copied" })).toBeVisible();
    expect(state.posts.some((row) => row.path === `/api/barns/${stable}/watch-invites` && (row.body as { name?: string; channel?: string }).name === "Pat Guest")).toBe(true);

    await page.getByRole("textbox", { name: "Name" }).fill("Vet");
    await page.getByRole("textbox", { name: "Email" }).fill("vet@example.test");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Invite sent.")).toBeVisible();
    expect(state.posts.some((row) => (row.body as { email?: string } | null)?.email === "vet@example.test")).toBe(true);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-share-owner-${width}.png`, fullPage: true });
  });

  test(`recipient can accept or decline a camera invite at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const memberState = await mockApp(page, { user: groom, role: "member", stables: [] });
    await page.goto(`/barn-watch/invite/member/${memberInviteId}`);
    await expect(page.getByRole("button", { name: "Accept" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
    await page.getByRole("button", { name: "Decline" }).click();
    await expect(page.getByRole("heading", { name: "Invite declined" })).toBeVisible();
    expect(memberState.declined).toBe(true);

    const acceptState = await mockApp(page, { user: groom, role: "member", stables: [] });
    await page.goto(`/barn-watch/invite/member/${memberInviteId}`);
    await page.getByRole("button", { name: "Accept" }).click();
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("tab", { name: "People" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Pause alerts/ })).toHaveCount(0);
    expect(acceptState.accepted).toBe(true);

    const linkState = await mockApp(page, { user: groom, role: "member", stables: [] });
    await page.goto("/barn-watch/invite/inviteTokShare");
    await expect(page.getByRole("button", { name: "Accept" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Decline" }).click();
    await expect(page.getByRole("heading", { name: "Invite declined" })).toBeVisible();
    expect(linkState.accepted).toBe(false);
    await page.goto("/barn-watch/invite/inviteTokShare");
    await page.getByRole("button", { name: "Accept" }).click();
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    expect(linkState.accepted).toBe(true);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-share-recipient-${width}.png`, fullPage: true });
  });
}

test("an invited viewer cannot clear, pause, tune, or give alert feedback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page, { user: groom, role: "member", stables: [], alarm: true });
  await page.goto(`/workspace/barn-watch?barn=${stable}`);
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I've got it" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pause alerts/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Cameras" }).click();
  await page.getByRole("button", { name: /Foaling stall/ }).first().click();
  await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);
});

test("header Invite sheet keeps the site invite and offers Share cameras", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApp(page);
  await page.goto("/dashboard");
  await page.locator(".mi-invite-btn").click();
  const sheet = page.getByTestId("invite-sheet");
  await expect(sheet.getByRole("heading", { name: "Invite to Stayblz" })).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Share cameras" })).toHaveAttribute("href", "/workspace/barn-watch?tab=people");
  await expect(sheet.getByRole("button", { name: "Copy link" })).toBeVisible();
  await sheet.getByRole("link", { name: "Share cameras" }).click();
  await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible({ timeout: 20_000 });
});

test("a manager does not see People invite controls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApp(page, { user: manager, role: "manager" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("tab", { name: "Cameras" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tab", { name: "People" })).toHaveCount(0);
  await expect(page.getByLabel("Find someone on Stayblz")).toHaveCount(0);
});
