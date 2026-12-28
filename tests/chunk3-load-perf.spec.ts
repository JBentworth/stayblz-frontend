import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const GROUP = "33333333-3333-4333-8333-333333333333";
const POST = "44444444-4444-4444-8444-444444444444";

const member = {
  id: ME,
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const person = {
  id: ME,
  name: "Member User",
  headline: "Owner",
  me: true,
  horses: 1,
  starts: 0,
  wins: 0,
  places: 0,
  shows: 0,
  earningsCents: 0,
  followers: 2,
  followingCount: 1,
  posts: 1,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
  lastActive: null,
  joinedAt: "2026-01-01T00:00:00Z",
};

const post = {
  id: POST,
  kind: "update",
  body: "Morning gallop went well.",
  result: null,
  visibility: "members",
  createdAt: "2026-12-20T12:00:00Z",
  editedAt: null,
  mine: true,
  author: { id: ME, name: "Member User", headline: "Owner" },
  horse: null,
  images: [],
  likes: 0,
  liked: false,
  comments: 0,
};

async function shell(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
}

test("feed posts appear while sidebar people and horses are still pending", async ({ page }) => {
  await shell(page);
  let releaseSide: (() => void) | undefined;
  const sideGate = new Promise<void>((resolve) => {
    releaseSide = resolve;
  });
  const started = { feed: 0, people: 0, horses: 0 };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/community/feed") {
      started.feed += 1;
      return route.fulfill({ json: { posts: [post], next: null } });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { settings: { headline: "Owner", inventoryVisibility: "members", showEarnings: true, listed: true }, person } });
    }
    if (path === "/api/community/people") {
      started.people += 1;
      await sideGate;
      return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      started.horses += 1;
      await sideGate;
      return route.fulfill({ json: { horses: [], restricted: false } });
    }
    if (path === "/api/community/feed/new") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/community");
  await expect(page.getByText("Morning gallop went well.")).toBeVisible();
  await expect(page.getByText("Loading the feed…")).toHaveCount(0);
  expect(started.feed).toBeGreaterThan(0);
  releaseSide?.();
  await expect.poll(() => started.people).toBeGreaterThan(0);
});

test("sidebar people and horses wait until the feed request has answered", async ({ page }) => {
  await shell(page);
  let releaseFeed: (() => void) | undefined;
  const feedGate = new Promise<void>((resolve) => {
    releaseFeed = resolve;
  });
  const started = { people: 0, horses: 0 };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/community/feed") {
      await feedGate;
      return route.fulfill({ json: { posts: [post], next: null } });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { settings: { headline: "Owner", inventoryVisibility: "members", showEarnings: true, listed: true }, person } });
    }
    if (path === "/api/community/people") {
      started.people += 1;
      return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      started.horses += 1;
      return route.fulfill({ json: { horses: [], restricted: false } });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto("/community");
  await expect(page.getByText("Loading the feed…")).toBeVisible();
  expect(started.people).toBe(0);
  expect(started.horses).toBe(0);
  releaseFeed?.();
  await expect(page.getByText("Morning gallop went well.")).toBeVisible();
});

test("chat list, profile, and folders start together and photos do not hide the list", async ({ page }) => {
  await shell(page);
  const starts: Record<string, number> = {};
  let releasePhotos: (() => void) | undefined;
  const photoGate = new Promise<void>((resolve) => {
    releasePhotos = resolve;
  });
  const mark = (path: string) => {
    if (!(path in starts)) starts[path] = Date.now();
  };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/messages") {
      mark(path);
      return route.fulfill({
        json: {
          conversations: [
            {
              id: GROUP,
              kind: "group",
              title: "Barn crew",
              participants: ["Member User", "Alex"],
              lastMessage: "See you at the track",
              lastMessageAt: "2026-12-20T12:00:00Z",
              unread: false,
              photo: "v1",
            },
            {
              id: "55555555-5555-4555-8555-555555555555",
              kind: "direct",
              title: "Alex Rider",
              otherId: OTHER,
              participants: ["Alex Rider"],
              lastMessage: "On my way",
              lastMessageAt: "2026-12-20T11:00:00Z",
              unread: false,
            },
          ],
        },
      });
    }
    if (path === "/api/messages/people/profile") {
      mark(path);
      return route.fulfill({ json: { profile: { discoverable: true, showActive: true, storageUsed: 0 } } });
    }
    if (path === "/api/messages/folders") {
      mark(path);
      return route.fulfill({ json: { folders: [] } });
    }
    if (path === `/api/messages/${GROUP}/photo/v1`) {
      mark(path);
      await photoGate;
      return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
    }
    if (path.startsWith("/api/avatars/")) {
      mark("/api/avatars");
      return route.fulfill({ json: { avatars: {} } });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto("/messages");
  await expect(page.getByRole("heading", { name: "Stayblz Chat" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Barn crew/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Alex Rider/ })).toBeVisible();
  expect(starts["/api/messages"]).toBeTruthy();
  expect(starts["/api/messages/people/profile"]).toBeTruthy();
  expect(starts["/api/messages/folders"]).toBeTruthy();
  const times = [starts["/api/messages"], starts["/api/messages/people/profile"], starts["/api/messages/folders"]];
  expect(Math.max(...times) - Math.min(...times)).toBeLessThan(1500);
  releasePhotos?.();
});

test("auctions browse, stallions home, TV, and paddock still open", async ({ page }) => {
  await shell(page);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0 } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [] } });
    if (path === "/api/stallions" || path.startsWith("/api/stallions") || path.startsWith("/api/public/stallions")) {
      return route.fulfill({ json: { stallions: [], total: 0, page: 0, hasNext: false, facets: { breeds: [], regions: [] } } });
    }
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/paddock") return route.fulfill({ json: { meetings: [] } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/auctions");
  await expect(page.getByRole("heading", { name: "Auctions" })).toBeVisible();
  await page.goto("/stallions");
  await expect(page.getByRole("heading", { name: /Stallions/i })).toBeVisible();
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: /Stayblz TV|TV/i })).toBeVisible();
  await page.goto("/paddock");
  await expect(page.getByRole("heading", { name: /Paddock/i })).toBeVisible();
});
