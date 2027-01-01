import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "admin",
  platformRole: "admin",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          accountDeletion: true,
          nominationsCalendar: true,
          nominationsHub: true,
          barnAssistant: true,
          auctionArchive: true,
          pps: true,
        },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: "barn-1", name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
          person: { id: member.id, name: "Member User", headline: "", me: true, horses: 0, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true, lastActive: null, joinedAt: null },
        },
      });
    }
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [], next: null } });
    if (path === "/api/billing/overview") {
      return route.fulfill({
        json: {
          settings: { mode: "test", enforcePaywalls: false },
          provider: { name: "test", live: false },
          profile: null,
          methods: [],
          subscriptions: [],
          features: [],
          trialUsed: [],
          bills: [],
          autopay: [],
          billers: [],
          catalog: [],
        },
      });
    }
    if (path === "/api/billing/consents") return route.fulfill({ json: { consents: [] } });
    if (path === "/api/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path.startsWith("/api/nominations/horses/") && path.endsWith("/suggestions")) {
      return route.fulfill({
        json: {
          eligible: [
            { raceId: "tb-1", raceName: "Derby Trial", trackName: "Churchill Downs", year: 2027, reasons: [], fixes: [] },
            { raceId: "tb-2", raceName: "Unknown State Derby", trackName: "Unknown", year: 2027, reasons: [], fixes: [] },
          ],
          unclear: [],
          eligibleCount: 2,
          breed: "thoroughbred",
        },
      });
    }
    if (path === "/api/nominations/races") {
      return route.fulfill({
        json: {
          races: [
            { id: "tb-1", name: "Derby Trial", breed: "thoroughbred", year: 2027, state: "KY", track: { id: "cd", name: "Churchill Downs", slug: "churchill-downs", state: "KY" } },
            { id: "tb-2", name: "Unknown State Derby", breed: "thoroughbred", year: 2027, state: "", track: { id: "xx", name: "Unknown", slug: "unknown", state: "" } },
            { id: "tb-3", name: "Not Eligible", breed: "thoroughbred", year: 2027, state: "NY", track: { id: "aqu", name: "Aqueduct", slug: "aqueduct", state: "NY" } },
          ],
          items: [],
          total: 3,
        },
      });
    }
    if (path === "/api/nominations/my-schedule") return route.fulfill({ json: { items: [] } });
    if (path === "/api/auction/sales/8a050299-ae96-44f5-a0b4-cd0e6296d0a2") {
      return route.fulfill({
        json: { sale: { id: "8a050299-ae96-44f5-a0b4-cd0e6296d0a2", name: "Sample Sale", breed: "thoroughbred", house: "Keeneland", hip_count: 1 } },
      });
    }
    if (path === "/api/auction/sales/8a050299-ae96-44f5-a0b4-cd0e6296d0a2/hips") {
      return route.fulfill({
        json: {
          hips: [{ id: "h1", hip: "1", horse_name: "Sample", consignor: "Taylor Made Sales Agency, Agent for Sample Farm LLC" }],
          total: 1,
          page: 0,
          pages: 1,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("feed copy names owners and trainers", async ({ page }) => {
  await signedIn(page);
  await page.goto("/community");
  await expect(page.getByText("owners and trainers")).toBeVisible();
});

test("billing admin stays aligned with the first card", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/billing");
  const admin = page.getByRole("link", { name: "Billing admin" });
  await expect(admin).toBeVisible();
  const card = page.locator(".bl-card").first();
  const adminBox = await admin.boundingBox();
  const cardBox = await card.boundingBox();
  expect(adminBox && cardBox).toBeTruthy();
  expect(Math.abs(adminBox!.x + adminBox!.width - (cardBox!.x + cardBox!.width))).toBeLessThanOrEqual(8);
});

test("eligible races list matches the horse count and includes unknown states", async ({ page }) => {
  await signedIn(page);
  await page.goto("/nominations?tab=shop&horse=horse-1&horseId=horse-1&breed=thoroughbred");
  await expect(page.getByRole("heading", { name: "Derby Trial" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Unknown State Derby" }).first()).toBeVisible();
  await expect(page.getByText("Not Eligible")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Other \/ unknown state · 1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Kentucky · 1/ })).toBeVisible();
});

test("auction sale keeps All auctions and drops the shared Back bar", async ({ page }) => {
  await signedIn(page);
  await page.goto("/auctions/8a050299-ae96-44f5-a0b4-cd0e6296d0a2");
  await expect(page.getByRole("link", { name: "All auctions" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back" })).toHaveCount(0);
  await expect(page.getByText("Taylor Made Sales Agency, Agent for Sample Farm LLC")).toBeVisible();
});

test("pps by-track Back meets contrast on the glass page", async ({ page }) => {
  await signedIn(page);
  await page.goto("/pps/by-track");
  const back = page.locator("a.pp-back");
  await expect(back).toBeVisible();
  const ratio = await back.evaluate((node) => {
    const style = getComputedStyle(node);
    const parse = (value: string) => {
      const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const fg = lum(parse(style.color));
    const bg = lum(parse(getComputedStyle(document.body).backgroundColor) || [255, 255, 255]);
    const lighter = Math.max(fg, bg);
    const darker = Math.min(fg, bg);
    return (lighter + 0.05) / (darker + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("stayblz-data and billing keep full width at 390px and Stats stays labeled", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: "Stats" })).toBeVisible();
  const stats = page.getByRole("button", { name: "Stats" });
  await expect(stats).toContainText("Stats");
  const mainPad = await page.locator(".gx-main").evaluate((node) => getComputedStyle(node).paddingRight);
  expect(Number.parseFloat(mainPad)).toBeLessThan(24);

  await page.goto("/billing");
  const billingPad = await page.locator(".bl-page").evaluate((node) => getComputedStyle(node).paddingRight);
  expect(Number.parseFloat(billingPad)).toBeLessThan(8);
});
