import { test, expect, type Page } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const FARM = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BROKEN = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FARM_PHOTO = "https://rockridgestud.com/messier/images/right-photo.jpg";
const BROKEN_PHOTO = "https://example.invalid/missing-stallion.jpg";

const card = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  breed: "thoroughbred",
  foaled: 2017,
  color: "Bay",
  heightIn: 65,
  country: "US",
  sire: "Northern Ledger",
  dam: "Quiet Line",
  damSire: "Big Sire",
  farm: "Hillcrest Farm",
  location: "Versailles, Kentucky",
  region: "US-KY",
  seasonYear: 2026,
  fee: 750000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2022,
  ownerName: "",
  unclaimed: true,
  listedBy: "stayblz",
  raceRecord: {},
  featured: false,
  saves: 0,
  saved: false,
  mine: false,
  status: "published",
  cover: null,
  photoCount: 0,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  runners: 0,
  ...extra,
});

async function mockApp(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("https://rockridgestud.com/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/png", body: PNG });
  });
  await page.route("https://example.invalid/**", async (route) => {
    await route.fulfill({ status: 404, body: "missing" });
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/public/stallions") {
      return route.fulfill({
        json: {
          stallions: [
            card(FARM, "Farm Photo King", {
              photoUrl: FARM_PHOTO,
              photo: { url: FARM_PHOTO, credit: "Photo: Rockridge Stud", licenseUrl: "", pageUrl: "https://rockridgestud.com/messier/", source: "farm" },
            }),
            card(BROKEN, "Broken Photo King", {
              photoUrl: BROKEN_PHOTO,
              photo: { url: BROKEN_PHOTO, credit: "Photo: Missing Farm", licenseUrl: "", pageUrl: "", source: "farm" },
            }),
          ],
          total: 2,
          page: 0,
          more: false,
          facets: { total: 2, breeds: [{ value: "thoroughbred", count: 2 }], regions: [{ value: "US-KY", count: 2 }] },
        },
      });
    }
    if (path === `/api/public/stallions/${FARM}`) {
      return route.fulfill({
        json: {
          stallion: {
            ...card(FARM, "Farm Photo King", {
              photoUrl: FARM_PHOTO,
              photo: { url: FARM_PHOTO, credit: "Photo: Rockridge Stud", licenseUrl: "", pageUrl: "https://rockridgestud.com/messier/", source: "farm" },
            }),
            pedigree: { s: "Northern Ledger", d: "Quiet Line" },
            description: "Stands in Kentucky.",
            media: [],
            documents: [],
            highlights: [],
            genetics: {},
            inquiriesOpen: true,
            claim: { pending: false, mine: null },
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("a farm https photo loads on the card, and a failed image falls back to the placeholder", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/thoroughbreds");

  const farm = page.locator(".st-card").filter({ hasText: "Farm Photo King" });
  await expect(farm.locator("img")).toHaveAttribute("src", FARM_PHOTO);
  await expect(farm.locator(".st-photo-placeholder")).toHaveCount(0);

  const broken = page.locator(".st-card").filter({ hasText: "Broken Photo King" });
  await expect(broken.locator(".st-photo-placeholder")).toBeVisible();
  await expect(broken.locator(".st-photo-initials")).toHaveText("BK");
  await expect(broken.locator("img")).toHaveCount(0);

  await page.goto(`/stallions/${FARM}`);
  await expect(page.locator(".st-gallery img")).toHaveAttribute("src", FARM_PHOTO);
});
