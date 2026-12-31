import { test, expect, type Page } from "@playwright/test";

const BARE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FULL = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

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
  ownerName: "Olive Owner",
  unclaimed: false,
  listedBy: "owner",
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
    if (/^\/api\/public\/stallions\/media\//.test(path)) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (path === "/api/public/stallions") {
      return route.fulfill({
        json: {
          stallions: [card(BARE, "Bare Profile"), card(FULL, "Full Profile", { cover: { id: "p1", kind: "photo", poster: false }, photoCount: 1 })],
          total: 2,
          page: 0,
          more: false,
          facets: { total: 2, breeds: [{ value: "thoroughbred", count: 2 }], regions: [{ value: "US-KY", count: 2 }] },
        },
      });
    }
    if (path === `/api/public/stallions/${BARE}`) {
      return route.fulfill({
        json: {
          stallion: {
            ...card(BARE, "Bare Profile"),
            pedigree: { s: "Northern Ledger", d: "Quiet Line" },
            description: "",
            media: [],
            documents: [],
            highlights: [],
            genetics: {},
            inquiriesOpen: true,
          },
        },
      });
    }
    if (path === `/api/public/stallions/${FULL}`) {
      return route.fulfill({
        json: {
          stallion: {
            ...card(FULL, "Full Profile", { cover: { id: "p1", kind: "photo", poster: false }, photoCount: 1 }),
            pedigree: { s: "Northern Ledger", d: "Quiet Line" },
            description: "A sound horse.",
            media: [{ id: "p1", kind: "photo", width: 1, height: 1, duration: null, poster: false }],
            documents: [],
            highlights: [],
            genetics: {},
            inquiriesOpen: true,
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("Profile incomplete appears on the detail page and not in the directory grid", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/thoroughbreds");
  await expect(page.locator(".st-card").filter({ hasText: "Bare Profile" })).toBeVisible();
  await expect(page.getByText("Profile incomplete")).toHaveCount(0);

  await page.goto(`/stallions/${BARE}`);
  await expect(page.getByRole("note").filter({ hasText: "Profile incomplete" })).toBeVisible();

  await page.goto(`/stallions/${FULL}`);
  await expect(page.getByRole("heading", { name: "Full Profile", level: 1 })).toBeVisible();
  await expect(page.getByText("Profile incomplete")).toHaveCount(0);
});
