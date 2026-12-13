import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false },
};

const LONG = "Example International Yearling Sale of the Very Long Named Example Consignment";

async function mockApp(page: Page, hub: boolean) {
  if (hub) {
    await page.addInitScript(() => {
      localStorage.setItem("stayblz.theme", "light");
      localStorage.setItem("stayblz.auctionsHub", "1");
      localStorage.setItem("stayblz.auction.examples", "1");
      document.addEventListener("click", () => {
        const w = window as unknown as { __taps: number };
        w.__taps = (w.__taps || 0) + 1;
      }, true);
    });
  } else {
    await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  }
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

const taps = (page: Page) => page.evaluate(() => (window as unknown as { __taps: number }).__taps || 0);

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("the hub stays off until the auctionsHub flag is set", async ({ page }) => {
  await mockApp(page, false);
  await page.goto("/auctions");
  await expect(page.getByRole("heading", { name: "Auctions", level: 1 })).toBeVisible();
  await expect(page.getByText("Public sale records")).toBeVisible();
  await expect(page.getByText("Happening now / Bidding open")).toHaveCount(0);
});

test("following a sale is one tap, and the hub keeps breeds apart", async ({ page }) => {
  await mockApp(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auctions?breed=thoroughbred");
  await expect(page.getByText("Happening now / Bidding open")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Example September Yearling Sale" })).toBeVisible();
  await expect(page.getByText(LONG)).toBeVisible();
  await expect(page.getByText("Example Western Yearling Sale")).toHaveCount(0);
  await expect(page.locator(".hub select")).toHaveCount(0);

  const alert = page.getByRole("button", { name: "Alert me about Example September Yearling Sale" });
  const before = await taps(page);
  await alert.click();
  expect(await taps(page)).toBe(before + 1);
  await expect(alert).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("tab", { name: "Quarter Horse" }).click();
  await expect(page.getByRole("heading", { name: "Example Western Yearling Sale" })).toBeVisible();
  await expect(page.getByText(LONG)).toHaveCount(0);
  await expect(page.getByText("Sponsored").first()).toBeVisible();
  await expect(page.getByText("Example Dash × Example Melody").first()).toBeVisible();
});

test("the sale page filters with chips, watches in one tap, and shares a Stayblz preview", async ({ page }) => {
  await mockApp(page, true);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auctions?breed=thoroughbred");
  const beforeOpen = await taps(page);
  await page.getByRole("link", { name: LONG }).click();
  expect(await taps(page)).toBe(beforeOpen + 1);
  await expect(page.getByRole("heading", { name: LONG, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "View official catalog" })).toHaveAttribute("href", "https://example.test/long-sale");
  await expect(page.getByRole("link", { name: "On Stayblz: Example Harbor" })).toHaveAttribute("href", "/racing/horses/h0000001-0000-4000-8000-0000000000aa");

  const watch = page.getByRole("button", { name: "Watch hip 18" });
  const beforeWatch = await taps(page);
  await watch.click();
  expect(await taps(page)).toBe(beforeWatch + 1);
  await expect(page.getByRole("button", { name: "Stop watching hip 18" })).toHaveAttribute("aria-pressed", "true");

  const beforeFilter = await taps(page);
  await page.getByRole("button", { name: "Example Verse Sire" }).click();
  expect(await taps(page)).toBe(beforeFilter + 1);
  await expect(page.getByRole("link", { name: /Example Ledger/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Example Verse/ })).toBeVisible();

  const beforeShare = await taps(page);
  await page.getByRole("button", { name: "Share this sale" }).click();
  expect(await taps(page)).toBe(beforeShare + 1);
  await expect(page.getByRole("dialog", { name: "Share on Stayblz" })).toBeVisible();
  await expect(page.locator(".hub-og")).toContainText("Stayblz");
  await expect(page.locator(".hub-og img")).toHaveCount(0);
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Stayblz");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", new RegExp(`${LONG} \\| Stayblz`));
  const beforeCopy = await taps(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  expect(await taps(page)).toBe(beforeCopy + 1);
  await expect(page.getByText("Link copied.")).toBeVisible();
});

test("hip share uses a Stayblz preview", async ({ page }) => {
  await mockApp(page, true);
  await page.goto("/auction/hips/example-tb-hip");
  await page.getByRole("button", { name: "Share this hip" }).click();
  await expect(page.locator(".hub-og strong")).toHaveText("Stayblz");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Example Star, hip catalog \| Stayblz/);
});

test("hub pages do not overflow at 390, 768, 1280, or 1440", async ({ page }) => {
  await mockApp(page, true);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  const pages = [
    { width: 390, path: "/auctions?breed=thoroughbred", shot: "hub-tb" },
    { width: 768, path: "/auctions?breed=thoroughbred", shot: "" },
    { width: 1280, path: "/auctions?breed=thoroughbred", shot: "hub-tb" },
    { width: 1440, path: "/auctions?breed=thoroughbred", shot: "" },
    { width: 390, path: "/auctions?breed=quarter_horse", shot: "hub-qh" },
    { width: 1280, path: "/auctions?breed=quarter_horse", shot: "hub-qh" },
    { width: 390, path: "/auctions/example-tb-long", shot: "sale" },
    { width: 768, path: "/auctions/example-tb-long", shot: "" },
    { width: 1280, path: "/auctions/example-tb-long", shot: "sale" },
    { width: 1440, path: "/auctions/example-tb-long", shot: "" },
  ];
  for (const item of pages) {
    await page.setViewportSize({ width: item.width, height: item.width < 700 ? 844 : 900 });
    await page.goto(item.path);
    await expect(page.getByText("Example").first()).toBeVisible();
    await noOverflow(page);
    if (item.shot && (item.width === 390 || item.width === 1280)) {
      if (item.shot.startsWith("hub")) {
        await page.locator(".hub-card").first().screenshot({ path: `/opt/cursor/artifacts/auction-hub-featured-${item.shot === "hub-tb" ? "tb" : "qh"}-${item.width}.png` });
      }
      const height = await page.evaluate(() => Math.min(document.documentElement.scrollHeight, 4200));
      await page.setViewportSize({ width: item.width, height });
      await page.screenshot({ path: `/opt/cursor/artifacts/auction-hub-${item.shot}-${item.width}.png`, animations: "disabled" });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auctions/example-tb-long");
  await page.getByRole("button", { name: "Share this sale" }).click();
  await page.locator(".modal").screenshot({ path: "/opt/cursor/artifacts/auction-hub-share-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".modal").screenshot({ path: "/opt/cursor/artifacts/auction-hub-share-1280.png" });
  await noOverflow(page);
});
