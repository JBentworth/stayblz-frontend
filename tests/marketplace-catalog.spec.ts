import { expect, test, type Page } from "@playwright/test";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VIDEO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ME = "11111111-1111-4111-8111-111111111111";

const listing = {
  id: ID,
  name: "Gold Furlong",
  sire: "Into Mischief",
  dam: "Leslie's Lady",
  damSire: "A.P. Indy",
  breed: "thoroughbred",
  discipline: "flat-racing",
  type: "yearling",
  gender: "colt",
  color: "chestnut",
  age: 2,
  foaledYear: 2024,
  heightIn: 62,
  location: "Lexington, Kentucky",
  stateBred: "KY",
  description: "A balanced colt with a quiet mind.",
  photoUrl: `/api/public/marketplace/photos/${PHOTO}`,
  photos: [
    { id: PHOTO, url: `/api/public/marketplace/photos/${PHOTO}` },
    { id: VIDEO, kind: "video", poster: false },
  ],
  documents: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Coggins.pdf", size: 12000 }],
  repository: { papersOnFile: true, coggins: true },
  price: 125000,
};

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function mockGuest(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path === `/api/share/marketplace/${ID}`) {
      return route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Open Graph preview</body></html>" });
    }
    if (path === `/api/public/marketplace/listings/${ID}`) {
      return route.fulfill({ json: { listing } });
    }
    if (path === `/api/public/marketplace/photos/${PHOTO}` || path === `/api/public/marketplace/photos/${VIDEO}`) {
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function mockSeller(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          subscribed: true,
          complimentary: true,
          hasConsent: true,
          hasPaymentMethod: true,
          usage: { used: 1, included: 100, remaining: 99, overage: 0, byFeature: [] },
        },
      });
    }
    if (path === "/api/ai/listing" && method === "POST") {
      return route.fulfill({
        json: {
          summary: "Gold Furlong is a 2024 Kentucky-bred colt by Into Mischief out of Leslie's Lady.",
          highlights: ["Kentucky-bred colt"],
          facts: [{ label: "Sire", value: "Into Mischief", source: "Stayblz" }],
          sources: ["Stayblz"],
        },
      });
    }
    if (path === "/api/marketplace/listings" && method === "GET") return route.fulfill({ json: { listings: [], more: false } });
    if (path === "/api/marketplace/limits") return route.fulfill({ json: { videoBytes: 100 * 1024 * 1024, videoSeconds: 180 } });
    if (path === `/api/marketplace/listings/${ID}` && method === "GET") {
      return route.fulfill({
        json: {
          listing: {
            ...listing,
            sellerName: "Demo Owner",
            mine: true,
            media: [
              { id: PHOTO, kind: "photo", width: 800, height: 600 },
              { id: VIDEO, kind: "video", width: 800, height: 600, poster: false, duration: 12 },
            ],
          },
        },
      });
    }
    if (path === `/api/marketplace/media/${PHOTO}` || path === `/api/marketplace/media/${VIDEO}/poster`) {
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
          person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
        },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      return route.fulfill({
        json: {
          horses: [{ id: HORSE, name: "Gold Furlong", breed: "Thoroughbred", sex: "colt", color: "Chestnut", location: "Lexington, Kentucky", mine: true }],
          restricted: false,
        },
      });
    }
    if (path === `/api/marketplace/prefill/${HORSE}`) return route.fulfill({ status: 404, json: { error: "missing" } });
    if (path === `/api/community/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: {
            id: HORSE,
            ownerId: ME,
            name: "Gold Furlong",
            breed: "Thoroughbred",
            sex: "colt",
            foaledYear: 2024,
            color: "Chestnut",
            sire: "Into Mischief",
            dam: "Leslie's Lady",
            damSire: "A.P. Indy",
            stateBred: "KY",
            status: "training",
            trainer: "Barn 4",
            location: "Lexington, Kentucky",
            description: "",
            coverImageId: null,
            stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
            mine: true,
            registryDocumented: true,
            images: [],
            records: [],
            owner: { id: ME, name: "Demo Owner", headline: "", isFollowing: false, me: true },
          },
        },
      });
    }
    if (path === `/api/horses/${HORSE}/workouts`) return route.fulfill({ json: { workouts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    return route.fulfill({ json: {} });
  });
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

test("public catalog page shows stored pedigree, papers copy, and a video fallback thumb", async ({ page }) => {
  await mockGuest(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/marketplace/${ID}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  await expect(page.getByText("Into Mischief × Leslie's Lady")).toBeVisible();
  await expect(page.getByText("Broodmare sire A.P. Indy")).toBeVisible();
  await expect(page.getByText("KY-bred")).toBeVisible();
  await expect(page.getByText("Registry papers on file").first()).toBeVisible();
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await expect(page.getByText("This horse is unraced or has no stored race record, past performances, or timed workouts on this listing yet.")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Video/ })).toBeVisible();
  await expect(page.getByText("Sign in to open the private document files. The listing stays open to read.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Coggins.pdf/ })).toHaveCount(0);
  await expect(page.getByText("$125,000")).toBeVisible();
  await expect(page.locator("a.mc-back")).toHaveAttribute("href", "/");
  const fit = await page.locator(".mc-stage img").evaluate((img) => getComputedStyle(img).objectFit);
  expect(fit).toBe("contain");
  await page.getByRole("button", { name: "Open Gold Furlong gallery" }).click();
  const lightbox = page.getByRole("dialog", { name: /Gold Furlong photo/ });
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByRole("button", { name: "Previous photo" })).toBeVisible();
  await lightbox.getByRole("button", { name: "Next photo" }).click();
  await expect(lightbox.getByText("2 / 2")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await page.getByRole("button", { name: "Share to Facebook" }).click();
  await expect(page.getByRole("dialog", { name: "Share to Facebook" })).toBeVisible();
});

test("signed-out gallery does not repeat the cover photo when the API sends an absolute photoUrl", async ({ page }) => {
  const flyer = "ff82ece5-4a81-4325-b768-1c135a5756d7";
  const pedigree = "552fa830-acba-42c1-9ca0-da555a353a72";
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path === `/api/public/marketplace/listings/${ID}`) {
      return route.fulfill({
        json: {
          listing: {
            ...listing,
            photoUrl: `https://stayblz-app.com/api/public/marketplace/photos/${flyer}`,
            photos: [
              { id: flyer, url: `https://stayblz-app.com/api/public/marketplace/photos/${flyer}` },
              { id: pedigree, url: `https://stayblz-app.com/api/public/marketplace/photos/${pedigree}` },
            ],
          },
        },
      });
    }
    if (path === `/api/public/marketplace/photos/${flyer}` || path === `/api/public/marketplace/photos/${pedigree}`) {
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/marketplace/${ID}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  await expect(page.locator(".mc-stage-count")).toHaveText("1 / 2");
  await expect(page.getByRole("tab")).toHaveCount(2);
});

test("signed-in catalog page keeps Message, Save, and Inquire", async ({ page }) => {
  await mockSeller(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/marketplace/${ID}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  await expect(page.getByText("$125,000")).toBeVisible();
  await expect(page.locator("a.mc-back")).toHaveAttribute("href", "/marketplace");
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share to Facebook" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Coggins.pdf" })).toBeVisible();
});

test("seller composer picks a horse and enhances the catalog description", async ({ page }) => {
  await mockSeller(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByRole("button", { name: "Gold Furlong Thoroughbred · colt · Chestnut" }).click();
  await expect(dialog.getByLabel("Horse name")).toHaveValue("Gold Furlong");
  await expect(dialog.getByText("Filled from this horse's Stayblz record. Review every field before you publish.")).toBeVisible();
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue(/Kentucky-bred colt by Into Mischief/);
  await dialog.getByRole("button", { name: "Coggins", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Coggins", exact: true })).toHaveAttribute("aria-pressed", "true");
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 1280] as const) {
    test(`catalog and composer fit ${width}px ${theme}`, async ({ page }) => {
      await mockGuest(page, theme);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/marketplace/${ID}`);
      await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
      await noOverflow(page);
      await mockSeller(page, theme);
      await page.goto("/marketplace");
      await page.getByRole("button", { name: "List a horse" }).first().click();
      await expect(page.getByRole("dialog", { name: "List a horse" })).toBeVisible();
      await noOverflow(page);
    });
  }
}
