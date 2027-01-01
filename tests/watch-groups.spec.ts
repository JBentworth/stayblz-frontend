import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "jason@example.test",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};
const partner = { id: "22222222-2222-4222-8222-222222222222", name: "George Partner" };
const groupId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const chatId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const inviteId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type State = {
  invites: { method: string; body: unknown }[];
  messages: { method: string; body: unknown }[];
  pending: boolean;
};

async function mock(page: Page, state: State) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ horseWatchGroups: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: member.id, name: "Jason Berry", headline: "", me: true, horses: 0, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true, lastActive: null, joinedAt: null },
      });
    }
    if (path === "/api/community/search") {
      return json({ people: [], horses: [{ id: "horse-1", name: "Cyber Courage", breed: "Thoroughbred", status: "racing", coverImageId: null, owner: { id: member.id, name: "Jason Berry" }, mine: true }] });
    }
    if (path === "/api/stayblz-data/formfav/horses") return json({ records: [], nextOffset: null, total: 0 });
    if (path === "/api/messages/people/search") return json({ people: [partner] });
    if (path === `/api/watch-groups/${groupId}/invite` && req.method() === "POST") {
      state.invites.push({ method: req.method(), body: req.postDataJSON() });
      state.pending = true;
      return json({ invite: { inviteUrl: "https://stayblz-app.com/watch-groups/join/dddddddddddddddddddddddddddddddddddddddddddddddd", pendingSignup: false } }, 201);
    }
    if (path === `/api/watch-groups/${groupId}/invites/${inviteId}` && req.method() === "DELETE") {
      state.pending = false;
      return json({ ok: true });
    }
    if (path === `/api/watch-groups/${groupId}/chat`) return json({ chat: { conversationId: chatId, title: "Pinhooking" } });
    if (path === `/api/messages/${chatId}` && req.method() === "GET") {
      return json({ conversation: { id: chatId, messages: [{ id: "m1", from: "Jason Berry", body: "Any news on the mare?", mine: true }] } });
    }
    if (path === `/api/messages/${chatId}/messages` && req.method() === "POST") {
      state.messages.push({ method: req.method(), body: req.postDataJSON() });
      return json({ message: { id: "m2" } }, 201);
    }
    if (path === `/api/watch-groups/${groupId}`) {
      return json({
        group: {
          id: groupId,
          name: "Pinhooking",
          ownerId: member.id,
          role: "owner",
          inviteUrl: "https://stayblz-app.com/watch-groups/join/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          members: [{ userId: member.id, name: "Jason Berry", role: "owner", joinedAt: "2026-12-31T00:00:00Z" }],
          pendingInvites: state.pending
            ? [{ id: inviteId, email: null, userId: partner.id, name: partner.name, inviteUrl: "https://stayblz-app.com/watch-groups/join/dddddddddddddddddddddddddddddddddddddddddddddddd", createdAt: "2027-01-01T00:00:00Z" }]
            : [],
          horses: [],
          salesNote: "Sale alerts use stored Stayblz auction catalog rows. A horse is matched by name.",
        },
      });
    }
    if (path === "/api/watch-groups") return json({ groups: [] });
    return json({});
  });
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("watch group page fits a 390px phone and keeps invite and chat sends explicit", async ({ page }) => {
  const state: State = { invites: [], messages: [], pending: false };
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, state);
  await page.goto(`/watch-groups/${groupId}`);
  await expect(page.getByRole("heading", { name: "Pinhooking" })).toBeVisible();
  await expect(page.getByRole("link", { name: "All groups" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Horses" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chat" })).toBeVisible();
  await expect(page.getByPlaceholder("Search Stayblz horses")).toBeVisible();
  await expect(page.getByLabel("Target max claim price")).toHaveValue("$20,000");
  expect(await overflow(page), "no sideways scroll at 390").toBeLessThanOrEqual(1);

  const addHorse = page.getByRole("button", { name: "Add horse" });
  const addBox = await addHorse.boundingBox();
  expect(addBox?.width ?? 0).toBeLessThanOrEqual(390);
  const inviteLink = page.getByLabel("Group invite link");
  const linkBox = await inviteLink.boundingBox();
  expect((linkBox?.x ?? 0) + (linkBox?.width ?? 0)).toBeLessThanOrEqual(390);

  await page.screenshot({ path: `${ART}/watch-group-after-390.png`, fullPage: true });

  await page.locator("#members").getByRole("button", { name: "Invite" }).click();
  await page.getByLabel("Search Stayblz members").fill("George");
  await page.getByRole("button", { name: /George Partner/ }).click();
  expect(state.invites).toHaveLength(0);
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect.poll(() => state.invites.length).toBe(1);
  expect(state.invites[0]?.body).toEqual({ userId: partner.id });
  await expect(page.getByText("George Partner")).toBeVisible();
  await expect(page.getByRole("button", { name: "Revoke" })).toBeVisible();

  await page.getByRole("textbox", { name: "Message" }).fill("Checking in");
  expect(state.messages).toHaveLength(0);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => state.messages.length).toBe(1);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test("watch group page fits 360px", async ({ page }) => {
  const state: State = { invites: [], messages: [], pending: false };
  await page.setViewportSize({ width: 360, height: 800 });
  await mock(page, state);
  await page.goto(`/watch-groups/${groupId}`);
  await expect(page.getByRole("heading", { name: "Pinhooking" })).toBeVisible();
  expect(await overflow(page), "no sideways scroll at 360").toBeLessThanOrEqual(1);
});
