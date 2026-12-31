import { test, expect, type Page } from "@playwright/test";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OWNED = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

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
  claimPending: false,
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

const profile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  ...card(id, name, extra),
  pedigree: { s: "Northern Ledger", d: "Quiet Line" },
  description: "",
  media: extra.cover ? [{ id: "p1", kind: "photo", width: 1, height: 1, duration: null, poster: false }] : [],
  documents: [],
  highlights: [],
  genetics: {},
  inquiriesOpen: true,
  claim: { pending: false, mine: null },
  ...extra,
});

async function mockApp(page: Page, { signedIn = true }: { signedIn?: boolean } = {}) {
  const state = { claims: [] as unknown[] };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return signedIn
        ? route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Bree Breeder", role: "member" } } })
        : route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/public/stallions") {
      return route.fulfill({
        json: {
          stallions: [
            card(ID, "No Photo King"),
            card(PHOTO, "Has Photo King", { cover: { id: "p1", kind: "photo", poster: false }, photoCount: 1 }),
            card(OWNED, "Owned Bare", { unclaimed: false, listedBy: "owner", ownerName: "Olive Owner" }),
          ],
          total: 3,
          page: 0,
          more: false,
          facets: { total: 3, breeds: [{ value: "thoroughbred", count: 3 }], regions: [{ value: "US-KY", count: 3 }] },
        },
      });
    }
    if (path === `/api/public/stallions/${ID}`) return route.fulfill({ json: { stallion: profile(ID, "No Photo King") } });
    if (path === `/api/public/stallions/${OWNED}`)
      return route.fulfill({ json: { stallion: profile(OWNED, "Owned Bare", { unclaimed: false, listedBy: "owner", ownerName: "Olive Owner", mine: true, owner: { views30: 1, requests: 0, newRequests: 0 } }) } });
    if (path === `/api/stallions/${ID}/claim` && request.method() === "POST") {
      state.claims.push(request.postDataJSON());
      return route.fulfill({ status: 201, json: { claim: { id: "claim-1", status: "pending", scope: "stallion" } } });
    }
    if (path === "/api/stallions/claims/mine")
      return route.fulfill({
        json: {
          claims: [
            {
              id: "claim-ok",
              scope: "stallion",
              status: "approved",
              farmId: null,
              farmName: null,
              stallionId: ID,
              stallionName: "No Photo King",
              contactName: "Bree Breeder",
              roleAtFarm: "Owner",
              phone: "405-555-0100",
              email: "",
              website: "",
              note: "",
              evidence: "",
              createdAt: "2026-12-01T12:00:00Z",
            },
          ],
        },
      });
    if (path === "/api/stallions/limits") return route.fulfill({ json: { videoBytes: 50 * 1024 * 1024, videoSeconds: 180, photos: 8, videos: 3, documents: 5 } });
    if (path === `/api/public/stallions/${ID}` || path === `/api/stallions/${ID}`) return route.fulfill({ json: { stallion: profile(ID, "No Photo King", { mine: true, unclaimed: false, listedBy: "owner" }) } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return state;
}

test("a photo-less unclaimed card offers Claim this stallion into the existing claim flow", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto("/stallions/thoroughbreds");
  const bare = page.locator(".st-card").filter({ hasText: "No Photo King" });
  await expect(bare.getByRole("link", { name: "Claim this stallion" })).toHaveAttribute("href", `/stallions/${ID}?claim=1`);
  await expect(page.locator(".st-card").filter({ hasText: "Has Photo King" }).getByRole("link", { name: "Claim this stallion" })).toHaveCount(0);
  await expect(page.locator(".st-card").filter({ hasText: "Owned Bare" }).getByRole("link", { name: "Claim this stallion" })).toHaveCount(0);

  await bare.getByRole("link", { name: "Claim this stallion" }).click();
  const dialog = page.getByRole("dialog", { name: "Claim No Photo King" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("upload photos and fill in missing details");
  await dialog.getByLabel("Your name").fill("Bree Breeder");
  await dialog.getByLabel("Your role at the farm").fill("Owner");
  await dialog.getByLabel("Phone", { exact: true }).fill("405-555-0177");
  await dialog.getByRole("checkbox", { name: /I represent this farm/ }).check();
  await dialog.getByRole("button", { name: "Send claim" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.claims).toHaveLength(1);
});

test("an approved claim links the owner to photo upload, and a claimed photo-less page offers Add photos and details", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/claims");
  await expect(page.getByRole("link", { name: "Add photos and details" })).toHaveAttribute("href", `/stallions/manage/${ID}`);

  await page.goto(`/stallions/${OWNED}`);
  await expect(page.getByRole("link", { name: "Add photos and details" })).toHaveAttribute("href", `/stallions/manage/${OWNED}`);
});
