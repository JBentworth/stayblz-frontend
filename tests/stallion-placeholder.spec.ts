import { test, expect, type Page } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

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
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/public/stallions") {
      return route.fulfill({
        json: {
          stallions: [
            card(ID, "No Photo King"),
            card(PHOTO, "Has Photo King", { cover: { id: "p1", kind: "photo", poster: false }, photoCount: 1 }),
          ],
          total: 2,
          page: 0,
          more: false,
          facets: { total: 2, breeds: [{ value: "thoroughbred", count: 2 }], regions: [{ value: "US-KY", count: 2 }] },
        },
      });
    }
    if (path === `/api/public/stallions/${ID}`) {
      return route.fulfill({
        json: {
          stallion: {
            ...card(ID, "No Photo King"),
            pedigree: { s: "Northern Ledger", d: "Quiet Line" },
            description: "",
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
    if (/^\/api\/public\/stallions\/media\//.test(path)) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("a stallion with no photo shows initials and a silhouette, not a broken image", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/thoroughbreds");
  const bare = page.locator(".st-card").filter({ hasText: "No Photo King" });
  await expect(bare.locator(".st-photo-placeholder")).toBeVisible();
  await expect(bare.locator(".st-photo-initials")).toHaveText("NK");
  await expect(bare.locator("img")).toHaveCount(0);
  const pictured = page.locator(".st-card").filter({ hasText: "Has Photo King" });
  await expect(pictured.locator("img")).toHaveCount(1);

  await page.goto(`/stallions/${ID}`);
  await expect(page.locator(".st-gallery.is-empty .st-photo-placeholder")).toBeVisible();
  await expect(page.locator(".st-gallery.is-empty .st-photo-initials")).toHaveText("NK");
  await expect(page.getByText("No photos or videos yet.")).toBeVisible();
});
