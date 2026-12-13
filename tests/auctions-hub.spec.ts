import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";

const sellerPhoto = readFileSync(new URL("../src/assets/horses/h1.jpg", import.meta.url));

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

const TB_SALE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TB_NEXT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const QH_SALE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const HIP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function hubSale(id: string, name: string, breed: "TB" | "QH", status: string, start: string, end: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    company: breed === "TB" ? "example-tb" : "example-qh",
    companyName: breed === "TB" ? "Example Thoroughbred House" : "Example Quarter Horse House",
    name,
    breed,
    startDate: start,
    endDate: end,
    location: breed === "TB" ? "Example Park" : "Example Arena",
    format: status === "bidding_open" ? "digital" : "live",
    catalogUrl: `https://example.test/catalog/${id}`,
    hipCount: 3,
    status,
    sourceUrl: `https://example.test/source/${id}`,
    ...extra,
  };
}

/** Answers in the shape of stayblz-backend pull request 62. */
async function mockHubApi(page: Page) {
  const posts: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.auctionsHub", "1");
    document.addEventListener("click", () => {
      const w = window as unknown as { __taps: number };
      w.__taps = (w.__taps || 0) + 1;
    }, true);
  });
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/auctions" && request.method() === "GET") {
      const breed = url.searchParams.get("breed");
      const tb = [
        hubSale(TB_SALE, "Example September Yearling Sale", "TB", "bidding_open", "2026-12-12", "2026-12-16"),
        hubSale(TB_NEXT, "Example International Yearling Sale of the Very Long Named Example Consignment", "TB", "upcoming", "2026-12-31", "2027-01-03"),
        hubSale("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", "Example April Two-Year-Old Sale", "TB", "upcoming", "2027-04-10", "2027-04-12"),
      ];
      const qh = [
        hubSale(QH_SALE, "Example Western Yearling Sale", "QH", "bidding_open", "2026-12-12", "2026-12-15", { format: "live" }),
        hubSale("ffffffff-ffff-4fff-8fff-ffffffffffff", "Example Summer Mixed Sale", "QH", "upcoming", "2027-06-01", "2027-06-03", { format: "digital" }),
        hubSale("99999999-9999-4999-8999-999999999999", "Example Ranch Reduction Sale", "QH", "upcoming", "2027-08-01", "2027-08-02"),
      ];
      const sales = breed === "QH" ? qh : breed === "TB" ? tb : [...tb, ...qh];
      return route.fulfill({ json: { auctionsHub: true, sales } });
    }
    if (path === "/api/auctions/featured") {
      return route.fulfill({
        json: {
          auctionsHub: true,
          featured: [
            {
              id: HIP,
              saleId: TB_SALE,
              hip: 214,
              horseName: "Example Star",
              sex: "colt",
              sire: "Example Sire",
              dam: "Example Dam",
              consignor: "Example Consignor",
              photos: [{ id: "photo-1", url: "https://stayblz-app.com/api/auctions/hips/" + HIP + "/photos/photo-1" }],
            },
            {
              id: "12121212-1212-4121-8121-121212121212",
              saleId: QH_SALE,
              hip: 7,
              horseName: "Example Dash",
              sex: "filly",
              sire: "Example Dash Sire",
              dam: "Example Melody",
              consignor: "Example Western Barn",
              photos: [],
            },
          ],
        },
      });
    }
    if (path === `/api/auctions/hips/${HIP}/photos/photo-1`) {
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: sellerPhoto });
    }
    if (path === `/api/auctions/${TB_SALE}` && request.method() === "GET") {
      return route.fulfill({
        json: {
          auctionsHub: true,
          sale: hubSale(TB_SALE, "Example September Yearling Sale", "TB", "bidding_open", "2026-12-12", "2026-12-16"),
          og: { title: "Example September Yearling Sale", description: "Stayblz", url: `/auctions/${TB_SALE}` },
        },
      });
    }
    if (path === `/api/auctions/${TB_NEXT}` && request.method() === "GET") {
      return route.fulfill({
        json: {
          auctionsHub: true,
          sale: hubSale(TB_NEXT, "Example International Yearling Sale of the Very Long Named Example Consignment", "TB", "upcoming", "2026-12-31", "2027-01-03"),
        },
      });
    }
    if (path === `/api/auctions/${TB_NEXT}/hips`) {
      return route.fulfill({
        json: {
          auctionsHub: true,
          hips: [
            { id: HIP, saleId: TB_NEXT, hip: 18, horseName: "Example Ledger", sex: "colt", sire: "Example Sire", dam: "Example Ledger Dam", consignor: "Very Long Named Example Consignment Company", horseId: "h0000001-0000-4000-8000-0000000000aa" },
            { id: "abababab-abab-4aba-8aba-abababababab", saleId: TB_NEXT, hip: 19, horseName: "Example Verse", sex: "filly", sire: "Example Verse Sire", dam: "Example Verse Dam", consignor: "Example Moon Barn" },
          ],
        },
      });
    }
    if (path === `/api/auctions/${TB_SALE}/watch` && request.method() === "POST") {
      posts.push(path);
      return route.fulfill({ status: 201, json: { auctionsHub: true, watching: true } });
    }
    if (path === `/api/auctions/hips/${HIP}/watch` && request.method() === "POST") {
      posts.push(path);
      return route.fulfill({ status: 201, json: { auctionsHub: true, watching: true } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return posts;
}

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
  const date = await page.locator(".hub-date").first().boundingBox();
  expect(date?.width).toBeLessThanOrEqual(60);
  expect(date?.height).toBeLessThanOrEqual(60);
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
  await expect(page.locator(".hub-photo img").first()).toBeVisible();
  await expect(page.getByText("Seller photo coming").first()).toBeVisible();
});

test("the hub follows the backend calendar and one tap watches that sale", async ({ page }) => {
  const posts = await mockHubApi(page);
  await page.goto("/auctions?breed=thoroughbred");
  await expect(page.getByText("Happening now / Bidding open")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Example September Yearling Sale" })).toBeVisible();
  await expect(page.getByText("Example Western Yearling Sale")).toHaveCount(0);
  await expect(page.locator(".hub-photo img").first()).toBeVisible();
  const alert = page.getByRole("button", { name: "Alert me about Example September Yearling Sale" });
  const before = await taps(page);
  await alert.click();
  expect(await taps(page)).toBe(before + 1);
  await expect.poll(() => posts.includes(`/api/auctions/${TB_SALE}/watch`)).toBe(true);
  await page.getByRole("link", { name: LONG }).click();
  await expect(page.getByRole("link", { name: "View official catalog" })).toHaveAttribute("href", `https://example.test/catalog/${TB_NEXT}`);
  const watch = page.getByRole("button", { name: "Watch hip 18" });
  const beforeWatch = await taps(page);
  await watch.click();
  expect(await taps(page)).toBe(beforeWatch + 1);
  await expect.poll(() => posts.includes(`/api/auctions/hips/${HIP}/watch`)).toBe(true);
  await expect(page.getByRole("link", { name: /On Stayblz: Example Ledger/ })).toHaveAttribute("href", "/racing/horses/h0000001-0000-4000-8000-0000000000aa");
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
  await expect(page.getByRole("button", { name: "Auctions" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "All auctions" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Colt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Filly" })).toBeVisible();
  const saleAlert = page.getByRole("button", { name: `Alert me about ${LONG}` });
  const beforeAlert = await taps(page);
  await saleAlert.click();
  expect(await taps(page)).toBe(beforeAlert + 1);
  await expect(saleAlert).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: "View official catalog" })).toHaveAttribute("href", "https://example.test/long-sale");
  await expect(page.getByRole("link", { name: "On Stayblz: Example Harbor" })).toHaveAttribute("href", "/racing/horses/h0000001-0000-4000-8000-0000000000aa");

  const watch = page.getByRole("button", { name: "Watch hip 18" });
  const watchBox = await watch.boundingBox();
  expect(watchBox?.width).toBeGreaterThanOrEqual(44);
  expect(watchBox?.height).toBeGreaterThanOrEqual(44);
  const matchBox = await page.getByRole("link", { name: /On Stayblz: Example Harbor/ }).boundingBox();
  expect(matchBox?.height).toBeGreaterThanOrEqual(44);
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
  await mockHubApi(page);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  const { readdir, unlink } = await import("node:fs/promises");
  for (const name of await readdir("/opt/cursor/artifacts")) {
    if (name.startsWith("auction-") && name.endsWith(".png")) await unlink(`/opt/cursor/artifacts/${name}`);
  }
  const widths = [390, 768, 1280, 1440];
  const screens = [
    { name: "tb", path: "/auctions?breed=thoroughbred" },
    { name: "qh", path: "/auctions?breed=quarter_horse" },
    { name: "sale", path: `/auctions/${TB_NEXT}` },
  ];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    for (const screen of screens) {
      await page.goto(screen.path);
      await expect(page.getByText("Example").first()).toBeVisible();
      await noOverflow(page);
      await page.screenshot({
        path: `/opt/cursor/artifacts/auction-hub-${screen.name}-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
    await page.goto(`/auctions/${TB_NEXT}`);
    await page.getByRole("button", { name: "Share this sale" }).click();
    await expect(page.getByRole("dialog", { name: "Share on Stayblz" })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({
      path: `/opt/cursor/artifacts/auction-hub-share-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
  }
});
