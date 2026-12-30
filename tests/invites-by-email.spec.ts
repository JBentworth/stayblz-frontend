import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const INVITE = "33333333-3333-4333-8333-333333333333";
const TOKEN = "ab".repeat(32);
const member = {
  id: ME,
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  email: "jason.berry@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry", country: "US", racingRole: "owner" },
};

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Dad's Dream",
  breed: "Thoroughbred",
  sex: "colt",
  foaledYear: 2022,
  color: "Bay",
  sire: "",
  dam: "",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  visibility: "members",
  coverImageId: null,
  imageCount: 0,
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  mine: true,
  role: "lead",
  requireApproval: true,
  coOwners: 0,
  pendingChanges: 0,
  raceData: null,
  createdAt: "2026-11-01T12:00:00Z",
  updatedAt: "2026-11-01T12:00:00Z",
};

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function mockSignedIn(page: Page, opts: { flag?: boolean; invites?: unknown[]; owners?: unknown[] } = {}) {
  const state = {
    invites: (opts.invites as { id: string; email: string; role: string; expires_at: string }[]) ?? [],
    owners: (opts.owners as Record<string, unknown>[]) ?? [
      { id: ME, name: "Jason Berry", lead: true, status: "accepted", shareBps: 10000, me: true },
    ],
    posted: [] as unknown[],
    resent: [] as string[],
    cancelled: [] as string[],
  };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: member });
    if (path === "/api/features") return json({ invitesByEmail: opts.flag !== false });
    if (path === "/api/tv/status") return json({ state: "off_air", title: null, startsAt: null });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Berry Barn", role: "owner" }] });
    if (path === "/api/workspaces/members") return json({ members: [{ id: ME, displayName: "Jason Berry", role: "owner" }] });
    if (path === "/api/workspaces/invitations" && method === "GET") return json({ invitations: state.invites });
    if (path === "/api/workspaces/invitations" && method === "POST") {
      const body = request.postDataJSON();
      state.posted.push(body);
      const invitation = { id: INVITE, email: body.email, role: body.role, expires_at: "2027-01-06T00:00:00Z", phone: body.phone ?? null };
      state.invites = [invitation];
      return json({ invitation, token: TOKEN, delivery: { email: "sent", text: body.phone ? "texting_unavailable" : "skipped" } }, 201);
    }
    if (path === `/api/workspaces/invitations/${INVITE}/resend`) {
      state.resent.push(INVITE);
      return json({ invitation: state.invites[0], token: "cd".repeat(32), delivery: { email: "sent", text: "skipped" } });
    }
    if (path === `/api/workspaces/invitations/${INVITE}/revoke`) {
      state.cancelled.push(INVITE);
      state.invites = [];
      return json({ ok: true });
    }
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/community/me")
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: ME, name: "Jason Berry", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    if (path === `/api/community/people/${ME}/horses`) return json({ horses: [horse], restricted: false });
    if (path === `/api/community/horses/${HORSE}`)
      return json({ horse: { ...horse, images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "", isFollowing: false, me: true }, owners: state.owners } });
    if (path === `/api/community/horses/${HORSE}/owners` && method === "GET") return json({ owners: state.owners, role: "lead", requireApproval: true });
    if (path === `/api/community/horses/${HORSE}/owners/email` && method === "POST") {
      const body = request.postDataJSON();
      state.posted.push(body);
      state.owners = [
        ...state.owners,
        { id: INVITE, inviteId: INVITE, email: body.email, name: `Invited · ${body.email}`, lead: false, status: "pending", shareBps: body.shareBps ?? null, kind: "email", me: false },
      ];
      return json({ invited: true, delivery: { email: "sent", text: "skipped" } }, 201);
    }
    if (path === `/api/community/horses/${HORSE}/owner-invites/${INVITE}/resend`) {
      state.resent.push(INVITE);
      return json({ invited: true, delivery: { email: "sent", text: "skipped" } });
    }
    if (path === `/api/community/horses/${HORSE}/owner-invites/${INVITE}/cancel`) {
      state.cancelled.push(INVITE);
      state.owners = state.owners.filter((row) => row.inviteId !== INVITE);
      return json({ owners: state.owners });
    }
    if (path === `/api/community/horses/${HORSE}/changes`) return json({ changes: [] });
    if (path === "/api/community/search") return json({ people: [], horses: [] });
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    if (path.startsWith("/api/community/media/horse/")) return json({ error: "none" }, 404);
    return json({}, 200);
  });
  return state;
}

test("barn team: flag off keeps today's invite form", async ({ page }) => {
  await mockSignedIn(page, { flag: false });
  await page.goto("/stables");
  await expect(page.getByRole("heading", { name: "Invite a teammate" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create invitation" })).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Text invites coming soon")).toHaveCount(0);
});

test("barn team: send an email invite and manage the pending list", async ({ page }) => {
  const state = await mockSignedIn(page);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/stables");
  await expect(page.getByRole("heading", { name: "Invite", exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Jason Hall");
  await page.getByLabel("Email", { exact: true }).fill("jason.hall@example.test");
  await page.getByLabel("Phone (optional)").fill("5055550100");
  await expect(page.getByText("Text invites coming soon")).toBeVisible();
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(/Jason Hall was invited/).first()).toBeVisible();
  expect(state.posted).toEqual([{ email: "jason.hall@example.test", role: "member", phone: "+15055550100" }]);
  const pending = page.getByRole("heading", { name: "Pending invites" });
  await expect(pending).toBeVisible();
  await expect(page.getByText("jason.hall@example.test")).toBeVisible();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Resend" }).click();
  await expect(page.getByText(/Invite resent/).first()).toBeVisible();
  expect(state.resent).toEqual([INVITE]);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Invite link copied.").first()).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("No pending invites.")).toBeVisible();
  expect(state.cancelled).toEqual([INVITE]);
});

test("Owners tab: invite a missing member by email, then resend and cancel", async ({ page }) => {
  const state = await mockSignedIn(page);
  await page.goto(`/account/horses?edit=${HORSE}&tab=owners`);
  const editor = page.getByRole("dialog", { name: "Dad's Dream" });
  await expect(editor.getByRole("checkbox", { name: /Changes need approval/ })).toBeChecked();
  await editor.getByPlaceholder("Search members by name").fill("Jason Hall");
  await expect(editor.getByText("Invite Jason Hall by email")).toBeVisible();
  await editor.getByPlaceholder("jason@example.com").fill("jason.hall@example.test");
  await editor.getByPlaceholder("50").fill("25");
  await editor.getByRole("button", { name: "Send invite" }).click();
  await expect(editor.getByText("jason.hall@example.test")).toBeVisible();
  await expect(editor.getByText("Invited · email")).toBeVisible();
  expect(state.posted).toEqual([{ email: "jason.hall@example.test", phone: null, shareBps: 2500 }]);
  await editor.getByRole("button", { name: "Resend" }).click();
  expect(state.resent).toEqual([INVITE]);
  await editor.getByRole("button", { name: "Cancel" }).click();
  await expect(editor.getByText("Invited · email")).toHaveCount(0);
  expect(state.cancelled).toEqual([INVITE]);
});

test("Owners tab: flag off still says no members found", async ({ page }) => {
  await mockSignedIn(page, { flag: false });
  await page.goto(`/account/horses?edit=${HORSE}&tab=owners`);
  const editor = page.getByRole("dialog", { name: "Dad's Dream" });
  await editor.getByPlaceholder("Search members by name").fill("Jason Hall");
  await expect(editor.getByText("No members found by that name.")).toBeVisible();
  await expect(editor.getByText("Invite Jason Hall by email")).toHaveCount(0);
});

test("invite landing: horse preview, expired, and signed-in accept", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: null });
    if (path === "/api/features") return json({ invitesByEmail: true });
    if (path === `/api/public/horse-owner-invites/${TOKEN}`)
      return json({ valid: true, horse: { id: HORSE, name: "Dad's Dream", breed: "Thoroughbred" }, invitedBy: "Jason Berry", shareBps: 2500 });
    if (path === `/api/public/horse-owner-invites/${"ee".repeat(32)}`) return json({ valid: false });
    if (path.startsWith("/api/public/horses/")) return json({}, 404);
    return json({}, 200);
  });
  await page.goto(`/join?horseInvite=${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Jason Berry invited you to co-own Dad's Dream" })).toBeVisible();
  await expect(page.getByText("25% share")).toBeVisible();
  await expect(page.getByText("Free to join. No card needed.")).toBeVisible();

  await page.goto(`/join?horseInvite=${"ee".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "This invite link isn't valid or has expired" })).toBeVisible();
});

test("invite landing: barn invite shows the team offer and signup", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: null });
    if (path === "/api/features") return json({ invitesByEmail: true });
    return json({}, 200);
  });
  await page.goto(`/join?stableInvite=${TOKEN}`);
  await expect(page.getByRole("heading", { name: "You're invited to join a barn on Stayblz" })).toBeVisible();
  await expect(page.getByText("See the barn's horses, updates and team messages")).toBeVisible();
  await expect(page.getByRole("button", { name: /Sign up|Create/i }).first()).toBeVisible();
});

test("invite landing: signed-in horse accept lands on the horse", async ({ page }) => {
  await mockSignedIn(page);
  await page.route("**/api/public/horse-owner-invites/**", (route) =>
    route.fulfill({ json: { valid: true, horse: { id: HORSE, name: "Dad's Dream", breed: "Thoroughbred" }, invitedBy: "Jason Berry", shareBps: 2500 } }),
  );
  await page.route("**/api/community/horse-owner-invites/accept", (route) =>
    route.fulfill({ json: { horse: { ...horse, role: "coowner" }, shareBps: 2500 } }),
  );
  await page.route(`**/api/community/horses/${HORSE}`, (route) =>
    route.fulfill({
      json: { horse: { ...horse, role: "coowner", images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "", isFollowing: false, me: true } } },
    }),
  );
  await page.goto(`/join?horseInvite=${TOKEN}`);
  await expect(page).toHaveURL(new RegExp(`/community/horses/${HORSE}`));
});

test("invite landing: wrong account stays on the invite", async ({ page }) => {
  await mockSignedIn(page);
  await page.route("**/api/public/horse-owner-invites/**", (route) =>
    route.fulfill({ json: { valid: true, horse: { id: HORSE, name: "Dad's Dream", breed: "Thoroughbred" }, invitedBy: "Jason Berry", shareBps: null } }),
  );
  await page.route("**/api/community/horse-owner-invites/accept", (route) =>
    route.fulfill({ status: 400, json: { error: "This invitation is expired, already used, revoked, or addressed to a different email.", code: "invalid_invitation" } }),
  );
  await page.goto(`/join?horseInvite=${TOKEN}`);
  await expect(page.getByRole("heading", { name: "This invite can't be accepted with this account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with another account" })).toBeVisible();
});

test("invite pages stay inside the viewport at phone and desktop widths", async ({ page }) => {
  await mockSignedIn(page, {
    invites: [{ id: INVITE, email: "jason.hall@example.test", role: "member", expires_at: "2027-01-06T00:00:00Z" }],
  });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/stables");
    await expect(page.getByRole("heading", { name: "Invite", exact: true })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/barn-team-${width}.png`, fullPage: true });
    await page.goto(`/account/horses?edit=${HORSE}&tab=owners`);
    const editor = page.getByRole("dialog", { name: "Dad's Dream" });
    await expect(editor).toBeVisible();
    await editor.getByPlaceholder("Search members by name").fill("Jason Hall");
    await expect(editor.getByText("Invite Jason Hall by email")).toBeVisible();
    await editor.getByRole("button", { name: "Send invite" }).scrollIntoViewIfNeeded();
    await expect(editor.getByRole("button", { name: "Send invite" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/owners-tab-${width}.png`, fullPage: true });
  }
});

test("invite landing screenshots at four widths", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: null });
    if (path === "/api/features") return json({ invitesByEmail: true });
    if (path === `/api/public/horse-owner-invites/${TOKEN}`)
      return json({ valid: true, horse: { id: HORSE, name: "Dad's Dream", breed: "Thoroughbred" }, invitedBy: "Jason Berry", shareBps: 2500 });
    if (path.startsWith("/api/public/horses/")) return json({}, 404);
    return json({}, 200);
  });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/join?horseInvite=${TOKEN}`);
    await expect(page.getByRole("heading", { name: "Jason Berry invited you to co-own Dad's Dream" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/horse-invite-landing-${width}.png`, fullPage: true });
    await page.goto(`/join?stableInvite=${TOKEN}`);
    await expect(page.getByRole("heading", { name: "You're invited to join a barn on Stayblz" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/barn-invite-landing-${width}.png`, fullPage: true });
  }
});
