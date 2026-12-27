import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";

const member = {
  id: ME,
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const snapshot = {
  id: member.id,
  username: member.username,
  displayName: member.displayName,
  role: member.role,
  platformRole: member.platformRole,
};

function json(route: { fulfill: (body: { json: unknown; status?: number }) => Promise<void> }, body: unknown, status = 200) {
  return route.fulfill({ status, json: body });
}

async function seedSignedIn(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  }, snapshot);
}

test("catalog built landing paints without a self-reload and does not wait on hanging features", async ({ page }) => {
  await seedSignedIn(page);
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  let featuresStarted = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return json(route, { user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") {
      featuresStarted += 1;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return json(route, { catalogLookup: true, catalogAnyHorse: true });
    }
    if (path === "/api/workspaces") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return json(route, { stables: [] });
    }
    if (path === "/api/catalog/recent") {
      return json(route, {
        recent: [{ catalogPageId: "p1", displayName: "Recent Horse", hip: "12", sale: "Keeneland", sire: "Tapit", dam: "Dam", foalingYear: 2014, breed: "TB" }],
      });
    }
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  const opened = Date.now();
  await page.goto("/auction/catalog/built");
  await expect(page.getByRole("heading", { name: "Sale catalogs" })).toBeVisible({ timeout: 2000 });
  await expect(page.getByLabel("Horse, sire, or dam")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent catalog pages" })).toBeVisible();
  await expect(page.getByText("Recent Horse")).toBeVisible();
  expect(Date.now() - opened).toBeLessThan(2000);
  await page.waitForTimeout(1200);
  expect(loads).toBe(1);
  expect(featuresStarted).toBeGreaterThan(0);
  await expect(page.getByText("This is taking too long to load.")).toHaveCount(0);
  await expect(page).toHaveURL(/\/auction\/catalog\/built/);
});

test("marketplace paints public listings while /api/auth/session is still pending", async ({ page }) => {
  let sessionDone = 0;
  const started: { path: string; at: number }[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    started.push({ path, at: Date.now() });
    if (path === "/api/auth/session") {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      sessionDone = Date.now();
      return json(route, { user: member, passSeconds: 3600 });
    }
    if (path === "/api/auth/me") return json(route, { user: member });
    if (path === "/api/public/marketplace") {
      return json(route, {
        listings: [{ id: "abadfd80-83ac-4712-95d0-4f54cac3807c", name: "Foal In Utero", price: 100000, breed: "quarter-horse", discipline: "flat-racing", type: "foal", gender: "colt", color: "chestnut", age: 1, heightIn: 80, location: "Evanston Wyoming", createdAt: "2026-12-03T22:22:10.558Z" }],
        more: false,
      });
    }
    if (path === "/api/marketplace/listings") {
      return json(route, {
        listings: [{
          id: "abadfd80-83ac-4712-95d0-4f54cac3807c",
          name: "Foal In Utero",
          price: 100000,
          breed: "quarter-horse",
          discipline: "flat-racing",
          type: "foal",
          gender: "colt",
          color: "chestnut",
          age: 1,
          heightIn: 80,
          location: "Evanston Wyoming",
          sellerName: "Seller",
          mine: false,
          createdAt: "2026-12-03T22:22:10.558Z",
          updatedAt: "2026-12-03T22:22:10.558Z",
          cover: null,
          photoCount: 0,
          videoCount: 0,
          documentCount: 0,
        }],
        more: false,
      });
    }
    if (path === "/api/features") return json(route, {});
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  const opened = Date.now();
  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { name: "Marketplace." })).toBeVisible({ timeout: 2000 });
  await expect(page.getByRole("article", { name: /Foal In Utero/ })).toBeVisible({ timeout: 2000 });
  expect(Date.now() - opened).toBeLessThan(2000);
  expect(sessionDone).toBe(0);
  await expect.poll(() => started.some((row) => row.path === "/api/marketplace/listings" || row.path === "/api/public/marketplace")).toBe(true);
  const listingsAt = started.find((row) => row.path === "/api/marketplace/listings")?.at ?? started.find((row) => row.path === "/api/public/marketplace")!.at;
  expect(listingsAt - opened).toBeLessThan(1500);
});

test("stallions paints the public directory without waiting on a slow avatar lookup", async ({ page }) => {
  await seedSignedIn(page);
  let avatarStarted = 0;
  let stallionsDone = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return json(route, { user: member, passSeconds: 3600 });
    }
    if (path === "/api/workspaces") {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return json(route, { stables: [] });
    }
    if (path === "/api/public/stallions") {
      stallionsDone = Date.now();
      return json(route, {
        stallions: [],
        total: 2,
        page: 0,
        more: false,
        facets: { total: 2, breeds: [{ value: "thoroughbred", count: 1 }, { value: "quarter_horse", count: 1 }], regions: [] },
      });
    }
    if (path === "/api/avatars/lookup") {
      avatarStarted = Date.now();
      await new Promise((resolve) => setTimeout(resolve, 3000));
      return json(route, { avatars: {} });
    }
    if (path === "/api/features") return json(route, {});
    if (path.startsWith("/api/messages/unread")) return json(route, { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json(route, { updates: [] });
    return json(route, {});
  });

  const opened = Date.now();
  await page.goto("/stallions");
  await expect(page.getByRole("heading", { name: "Stallions" })).toBeVisible({ timeout: 2000 });
  await expect(page.getByRole("link", { name: /Quarter Horse/ })).toBeVisible();
  expect(Date.now() - opened).toBeLessThan(2000);
  expect(stallionsDone).toBeGreaterThan(0);
  expect(avatarStarted === 0 || avatarStarted > stallionsDone).toBe(true);
});
