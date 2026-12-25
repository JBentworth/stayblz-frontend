import { test, expect, type Page } from "@playwright/test";

// /stallions billing copy follows GET /api/pay/processor. Live Stripe must never be described as test mode.
const ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LIVE = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };
const TEST = { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true };
const FEATURE = {
  id: "stallion_feature_7",
  kind: "product",
  family: "stallions",
  name: "Featured stallion - 7 days",
  description: "Shows first in the directory.",
  amount: 999,
  currency: "usd",
  interval: null,
  trialDays: 0,
  features: [],
  effect: "stallion_feature",
  effectDays: 7,
};

const stallion = {
  id: ID,
  name: "New Star",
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
  raceRecord: { starts: 12, wins: 5, places: 3, shows: 1, earnings: 85000000, currency: "USD" },
  featured: false,
  saves: 3,
  saved: false,
  mine: true,
  status: "published",
  cover: { id: "p1", kind: "photo", poster: false },
  photoCount: 0,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  runners: 0,
  registry: "The Jockey Club",
  registration: "TJC123",
  feeNote: "",
  bookingFee: null,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Northern Ledger", d: "Quiet Line", ss: "Old Ledger", sd: "Old Mare", ds: "Big Sire", dd: "Line Dam" },
  highlights: [],
  genetics: {},
  fertilityRate: null,
  fertilityNote: "",
  description: "A sound, kind horse.",
  inquiriesOpen: true,
  racingHorseId: null,
  racing: null,
  hiddenReason: "",
  media: [],
  documents: [],
  offspring: null,
  owner: { views30: 9, requests: 1, newRequests: 1 },
};

async function mockApp(
  page: Page,
  {
    signedIn = true,
    processor = LIVE as typeof LIVE | typeof TEST | null,
  }: { signedIn?: boolean; processor?: typeof LIVE | typeof TEST | null } = {},
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me")
      return signedIn
        ? route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Bree Breeder", role: "member" } } })
        : route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/pay/processor") {
      if (!processor) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
      return route.fulfill({ json: { processor } });
    }
    if (path === "/api/public/stallions" && request.method() === "GET") {
      return route.fulfill({
        json: { stallions: [], total: 0, page: 0, more: false, facets: { total: 0, breeds: [], regions: [] } },
      });
    }
    if (path === `/api/public/stallions/${ID}`) return route.fulfill({ json: { stallion } });
    if (!signedIn) return route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/billing/overview")
      return route.fulfill({
        json: {
          settings: { mode: processor?.live ? "live" : "test", enforcePaywalls: false },
          provider: { name: processor?.provider ?? "test", live: !!processor?.live },
          processor: processor ?? undefined,
          profile: null,
          methods: [],
          subscriptions: [],
          features: [],
          trialUsed: [],
          bills: [],
          autopay: [],
          billers: [],
          catalog: [FEATURE],
        },
      });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("live Stripe: /stallions never claims test mode and names live billing", async ({ page }) => {
  await mockApp(page, { processor: LIVE });
  await page.goto("/stallions");
  const note = page.getByRole("note").filter({ hasText: "Under work" });
  await expect(note).toContainText("until US results arrive");
  await expect(note).toContainText("charged through Stayblz Billing with live Stripe");
  await expect(note).not.toContainText("test mode");
  await expect(note).not.toContainText("no real money");
  await page.goto("/stallions/thoroughbreds");
  await expect(page.getByRole("note").filter({ hasText: "Under work" })).toContainText("live Stripe");
  await expect(page.getByRole("note").filter({ hasText: "Under work" })).not.toContainText("test mode");
});

test("signed-out /stallions with live Stripe also skips test-mode wording", async ({ page }) => {
  await mockApp(page, { signedIn: false, processor: LIVE });
  await page.goto("/stallions");
  const note = page.getByRole("note").filter({ hasText: "Under work" });
  await expect(note).toContainText("live Stripe");
  await expect(note).not.toContainText("test mode");
  await expect(note).not.toContainText("no real money");
});

test("explicit test mode still shows the no-real-money featuring note", async ({ page }) => {
  await mockApp(page, { processor: TEST });
  await page.goto("/stallions");
  const note = page.getByRole("note").filter({ hasText: "Under work" });
  await expect(note).toContainText("Stayblz Billing's test mode (no real money)");
  await expect(note).not.toContainText("live Stripe");
});

test("if billing mode cannot be read, /stallions does not claim test mode", async ({ page }) => {
  await mockApp(page, { processor: null });
  await page.goto("/stallions");
  const note = page.getByRole("note").filter({ hasText: "Under work" });
  await expect(note).toContainText("until US results arrive");
  await expect(note).not.toContainText("test mode");
  await expect(note).not.toContainText("no real money");
});

test("live Stripe featuring checkout does not say test mode or no real money", async ({ page }) => {
  await mockApp(page, { processor: LIVE });
  await page.goto(`/stallions/${ID}`);
  await expect(page.getByRole("heading", { name: "New Star", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "7 days · $9.99" }).click();
  const dialog = page.getByRole("dialog", { name: "Buy Featured stallion - 7 days" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("One payment of $9.99");
  await expect(dialog).not.toContainText("test mode");
  await expect(dialog).not.toContainText("no real money");
  await expect(dialog).not.toContainText("Test mode");
});

test("test-mode featuring checkout still shows the test-mode notice", async ({ page }) => {
  await mockApp(page, { processor: TEST });
  await page.goto(`/stallions/${ID}`);
  await page.getByRole("button", { name: "7 days · $9.99" }).click();
  const dialog = page.getByRole("dialog", { name: "Buy Featured stallion - 7 days" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Test mode", { exact: true })).toBeVisible();
  await expect(dialog).toContainText("No real money moves");
});
