import { expect, test, type Page } from "@playwright/test";
import {
  STALLION_PRICING_DISCLAIMER,
  STALLION_PRICING_DISCLAIMER_COMPACT,
} from "../src/components/stallions/stallionPricingDisclaimerRules.ts";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ID_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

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
  raceRecord: { starts: 12, wins: 5, places: 3, shows: 1, earnings: 85000000, currency: "USD" },
  featured: false,
  saves: 3,
  saved: false,
  mine: false,
  status: "published",
  cover: { id: "p1", kind: "photo", poster: false },
  photoCount: 2,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  runners: 2,
  ...extra,
});

const profile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  ...card(id, name),
  registry: "The Jockey Club",
  registration: "TJC123",
  feeNote: "Payable September 1",
  bookingFee: 50000,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Northern Ledger", d: "Quiet Line", ss: "Old Ledger", sd: "Old Mare", ds: "Big Sire", dd: "Line Dam" },
  highlights: ["Won a 9-furlong stakes on dirt"],
  genetics: {},
  fertilityRate: 82,
  fertilityNote: "",
  description: "A sound, kind horse.",
  inquiriesOpen: true,
  racingHorseId: null,
  racing: null,
  hiddenReason: "",
  media: [{ id: "p1", kind: "photo", width: 1, height: 1, duration: null, poster: false }],
  documents: [],
  offspring: null,
  owner: null,
  ...extra,
});

async function mockApp(page: Page, { signedIn = true, theme = "light" as "light" | "dark" } = {}) {
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (path === "/api/auth/me")
      return signedIn
        ? route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Bree Breeder", role: "member" } } })
        : route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (/^\/api\/public\/stallions\/media\//.test(path)) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (path === "/api/public/stallions" && method === "GET") {
      const breed = url.searchParams.get("breed");
      const all = [
        card(ID_A, "Ledger Line"),
        card(ID_C, "Night Watch"),
        card(ID_B, "Quick Sprinter", { breed: "quarter_horse", discipline: "racing", fee: null, region: "US-TX", location: "Weatherford, Texas", farm: "", methods: ["cooled"] }),
      ];
      const list = all.filter((s) => !breed || s.breed === breed);
      return route.fulfill({
        json: {
          stallions: list,
          total: list.length,
          page: 0,
          more: false,
          facets: {
            total: 3,
            breeds: [
              { value: "thoroughbred", count: 2 },
              { value: "quarter_horse", count: 1 },
            ],
            regions: [
              { value: "US-KY", count: 2 },
              { value: "US-TX", count: 1 },
            ],
          },
        },
      });
    }
    if (path === "/api/public/stallions/compare") {
      const ids = new Set((url.searchParams.get("ids") ?? "").split(","));
      return route.fulfill({
        json: {
          stallions: [profile(ID_A, "Ledger Line"), profile(ID_C, "Night Watch")].filter((s) => ids.has(s.id)),
        },
      });
    }
    const one = path.match(/^\/api\/public\/stallions\/([0-9a-f-]{36})$/);
    if (one) {
      if (one[1] === ID_A) return route.fulfill({ json: { stallion: profile(ID_A, "Ledger Line") } });
      if (one[1] === ID_B) return route.fulfill({ json: { stallion: profile(ID_B, "Quick Sprinter", { breed: "quarter_horse", fee: null, methods: ["cooled"] }) } });
      return route.fulfill({ status: 404, json: { error: "This stallion isn't listed any more." } });
    }
    if (!signedIn) return route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/stallions/mares") return route.fulfill({ json: { mares: [] } });
    const ask = path.match(/^\/api\/stallions\/([^/]+)\/request$/);
    if (ask) return route.fulfill({ status: 201, json: { conversationId: "c0ffee00-0000-4000-8000-000000000001", requestId: "r1" } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function noOverflow(page: Page, path: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, path).toBeLessThanOrEqual(1);
}

test("the shared disclaimer copy is informational and tells people to verify with the farm", async () => {
  expect(STALLION_PRICING_DISCLAIMER).toMatch(/informational purposes only/i);
  expect(STALLION_PRICING_DISCLAIMER).toMatch(/may change without notice/i);
  expect(STALLION_PRICING_DISCLAIMER).toMatch(/verify current pricing/i);
  expect(STALLION_PRICING_DISCLAIMER).toMatch(/directly with the farm/i);
  expect(STALLION_PRICING_DISCLAIMER_COMPACT).toMatch(/verify pricing with farm/i);
});

test("/stallions and the breed directory show the pricing notice, and priced cards keep a compact hint", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions");
  await expect(page.getByRole("heading", { name: "Stallions", level: 1 })).toBeVisible();
  await expect(page.getByRole("note").filter({ hasText: STALLION_PRICING_DISCLAIMER })).toBeVisible();

  await page.goto("/stallions/thoroughbreds");
  await expect(page.locator(".st-card")).toHaveCount(2);
  await expect(page.getByRole("note").filter({ hasText: STALLION_PRICING_DISCLAIMER })).toBeVisible();
  const priced = page.locator(".st-card").filter({ hasText: "Ledger Line" });
  await expect(priced).toContainText("$7,500");
  await expect(priced.getByText(STALLION_PRICING_DISCLAIMER_COMPACT)).toBeVisible();

  await page.goto("/stallions/quarter-horses");
  const privateFee = page.locator(".st-card").filter({ hasText: "Quick Sprinter" });
  await expect(privateFee).toContainText("Private fee");
  await expect(privateFee.getByText(STALLION_PRICING_DISCLAIMER_COMPACT)).toHaveCount(0);
  await expect(page.getByRole("note").filter({ hasText: STALLION_PRICING_DISCLAIMER })).toBeVisible();
});

test("a stallion page shows the pricing notice beside the stud fee, including a private fee", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/stallions/${ID_A}`);
  const feeCard = page.locator(".st-fee-card");
  await expect(feeCard).toContainText("$7,500");
  await expect(feeCard.getByRole("note")).toHaveText(STALLION_PRICING_DISCLAIMER);

  await page.goto(`/stallions/${ID_B}`);
  await expect(page.locator(".st-fee-card")).toContainText("Private fee");
  await expect(page.locator(".st-fee-card").getByRole("note")).toHaveText(STALLION_PRICING_DISCLAIMER);
});

test("the breeding inquiry modal shows the pricing notice before a request is sent", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/stallions/${ID_A}`);
  await page.locator(".st-fee-card").getByRole("button", { name: "Ask about a breeding" }).click();
  const dialog = page.getByRole("dialog", { name: "Ask about breeding to Ledger Line" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("note")).toHaveText(STALLION_PRICING_DISCLAIMER);
});

test("compare keeps the pricing notice next to listed fees", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/stallions/compare?breed=thoroughbred&ids=${ID_A},${ID_C}`);
  await expect(page.locator(".st-compare")).toContainText("$7,500");
  await expect(page.getByRole("note").filter({ hasText: STALLION_PRICING_DISCLAIMER })).toBeVisible();
});

test("phones and dark mode keep the pricing notice readable without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await mockApp(page, { theme: "dark" });
  for (const path of ["/stallions", "/stallions/thoroughbreds", `/stallions/${ID_A}`]) {
    await page.goto(path);
    await expect(page.getByRole("note").filter({ hasText: STALLION_PRICING_DISCLAIMER }).first()).toBeVisible();
    await noOverflow(page, path);
  }
  await page.goto(`/stallions/${ID_A}`);
  await page.locator(".st-fee-card").getByRole("button", { name: "Ask about a breeding" }).click();
  await expect(page.getByRole("dialog").getByRole("note")).toHaveText(STALLION_PRICING_DISCLAIMER);
  await noOverflow(page, "inquiry");
});
