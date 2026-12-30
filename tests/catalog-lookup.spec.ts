import { test, expect, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const HORSE = "h0000001-0000-4000-8000-0000000000aa";
const HIP = "hip-idx-155";
const OFFICIAL = "https://www.fasigtipton.com/catalogs";
const SHOTS = "/opt/cursor/artifacts";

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

const preview = {
  id: HIP,
  status: "suggested" as "suggested" | "confirmed",
  saleName: "Fasig-Tipton Kentucky October Yearlings",
  hip: "155",
  sire: "Omaha Beach",
  dam: "Blenheim Palace",
  year: "2022",
  officialCatalogUrl: OFFICIAL,
  priceCents: 1500,
  currency: "usd",
  cardFeeCents: 89,
  purchased: false,
  canConfirm: true,
};

const parsed = {
  id: HIP,
  hip: "155",
  title: "Dark Bay or Brown Filly",
  saleName: preview.saleName,
  saleDate: "2023-10-23",
  consignor: "Consigned by Indian Creek, Agent",
  officialCatalogUrl: OFFICIAL,
  sireParagraph: "By OMAHA BEACH.",
  dams: [],
  pedigree: {
    subject: "Dark Bay/Br. Filly",
    sire: { name: "Omaha Beach" },
    dam: { name: "Blenheim Palace", year: "2013" },
  },
};

const settleWaiters: Array<() => void> = [];
const pageWaiters: Array<() => void> = [];
const script = {
  paywall: true,
  status: "suggested" as "suggested" | "confirmed",
  pageMiss: false,
  holdSettle: false,
  holdPage: false,
  freePage: false,
  purchased: false,
};

function releaseSettle() {
  script.holdSettle = false;
  while (settleWaiters.length) settleWaiters.shift()?.();
}

function releasePage() {
  script.holdPage = false;
  while (pageWaiters.length) pageWaiters.shift()?.();
}

function waitUntil(hold: () => boolean, queue: Array<() => void>) {
  if (!hold()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    queue.push(resolve);
    if (!hold()) resolve();
  });
}

async function fullPageShot(page: Page, name: string) {
  const width = page.viewportSize()?.width ?? 390;
  const restore = page.viewportSize()?.height ?? 844;
  const height = await page.evaluate(() => Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 844));
  await page.setViewportSize({ width, height: Math.min(height, 8000) });
  await page.screenshot({ path: `${SHOTS}/${name}`, animations: "disabled" });
  await page.setViewportSize({ width, height: restore });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") {
      return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: script.paywall, workoutVideos: false } });
    }
    if (path === `/api/public/racing/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: { id: HORSE, name: "Sota Summers", country: "US", foaled: 2022, sex: "filly", color: "bay", sire: "Omaha Beach", dam: "Blenheim Palace", damSire: "Medaglia d'Oro", breeder: "", breed: "thoroughbred" },
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earnings: 0, currency: "USD" },
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === `/api/community/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: {
            id: HORSE, ownerId: member.id, name: "Sota Summers", breed: "Thoroughbred", sex: "filly", foaledYear: 2022,
            color: "Bay", sire: "Omaha Beach", dam: "Blenheim Palace", status: "active", trainer: "", location: "",
            description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
            coverImageId: "", stats: null, images: [], records: [],
            owner: { id: member.id, name: "Member User", headline: "Owner", isFollowing: false, me: true },
          },
        },
      });
    }
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === `/api/horses/${HORSE}/catalog-pages`) {
      return route.fulfill({
        json: {
          pages: [],
          canConfirm: true,
          suggestions: [
            { ...preview, status: script.status },
            { ...preview, id: "hip-self", hip: "999", sire: "Tapit", dam: "Sota Summers", saleName: "Not this mare" },
          ],
        },
      });
    }
    if ((path === `/api/horses/${HORSE}/catalog-hips/${HIP}/confirm` || path === `/api/catalog-hips/${HIP}/confirm`) && request.method() === "POST") {
      script.status = "confirmed";
      return route.fulfill({ json: { ok: true } });
    }
    if ((path === `/api/horses/${HORSE}/catalog-hips/${HIP}/unlink` || path === `/api/catalog-hips/${HIP}/unlink`) && request.method() === "POST") {
      script.status = "suggested";
      return route.fulfill({ json: { ok: true } });
    }
    if (path === `/api/catalog-hips/${HIP}` && request.method() === "GET") {
      return route.fulfill({ json: { ...preview, status: script.status, purchased: false } });
    }
    if (path === `/api/catalog-hips/${HIP}/unlock` && request.method() === "POST") {
      return route.fulfill({ json: { state: "quote", clientSecret: "mock_cs_test", publishableKey: "", priceCents: 1500, currency: "usd", cardFeeCents: 89 } });
    }
    if (path === `/api/catalog-hips/${HIP}/settle` && request.method() === "POST") {
      await waitUntil(() => script.holdSettle, settleWaiters);
      script.purchased = true;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      await waitUntil(() => script.holdPage, pageWaiters);
      if (script.pageMiss && (!script.paywall || script.purchased)) return route.fulfill({ status: 404, json: { error: "That catalog page was not found.", officialCatalogUrl: OFFICIAL, charged: false } });
      if (script.paywall && !script.freePage && !script.purchased) {
        return route.fulfill({
          json: {
            state: "preview",
            preview: true,
            sale: preview.saleName,
            hip: "155",
            sire: preview.sire,
            dam: preview.dam,
            foalingYear: 2022,
            officialUrl: OFFICIAL,
            priceCents: 1500,
            feeCents: 89,
            cardFeeCents: 89,
            totalCents: 1589,
            currency: "USD",
          },
        });
      }
      return route.fulfill({ json: { state: "page", page: parsed, charged: false } });
    }
    if (path === "/api/search/catalog") {
      const q = new URL(request.url()).searchParams.get("q") ?? "";
      if (/zzzz/i.test(q)) return route.fulfill({ json: { q, results: [], suggestions: ["Blenheim Palace"] } });
      return route.fulfill({
        json: {
          q,
          results: [{
            id: HIP,
            source: "index",
            saleName: preview.saleName,
            hip: "155",
            sire: "Omaha Beach",
            dam: "Blenheim Palace",
            year: "2022",
            officialCatalogUrl: OFFICIAL,
            matchReason: "sire_dam",
            identity: "exact",
            catalogPageId: HIP,
            priceCents: 1500,
          }],
          suggestions: [],
        },
      });
    }
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/search/alerts" && request.method() === "POST") return route.fulfill({ status: 201, json: { ok: true } });
    return route.fulfill({ json: {} });
  });
}

test("catalog lookup cards, on-demand pages, and the paywall", async ({ page }) => {
  test.setTimeout(120000);
  await mkdir(SHOTS, { recursive: true });
  await mockApi(page);

  async function profile(width: number) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto(`/community/horses/${HORSE}`);
    await expect(page.getByRole("region", { name: "Sale catalog" })).toBeVisible();
    await noOverflow(page);
  }

  script.paywall = true;
  script.status = "suggested";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Sota Summers", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sale catalog" })).toHaveCount(0);
  await expect(page.getByText("Possible catalog match")).toHaveCount(0);
  await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
  await expect(page.getByText("didn't open")).toHaveCount(0);
  await fullPageShot(page, "catalog-lookup-suggested-390.png");

  script.status = "confirmed";
  await profile(390);
  await expect(page.getByText("Fasig-Tipton Kentucky October Yearlings")).toBeVisible();
  await expect(page.getByRole("region", { name: "Sale catalog" }).getByText("Omaha Beach x Blenheim Palace")).toBeVisible();
  await expect(page.getByText("Hip 999")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", OFFICIAL);
  await expect(page.locator("select")).toHaveCount(0);
  await fullPageShot(page, "catalog-lookup-confirmed-390.png");

  await profile(768);
  await profile(1280);
  await fullPageShot(page, "catalog-lookup-confirmed-1280.png");
  await profile(1440);

  script.paywall = false;
  script.holdPage = true;
  script.pageMiss = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await expect(page.getByRole("status")).toHaveText("Finding catalog page…");
  await expect(page.getByText("Fasig-Tipton Kentucky October Yearlings")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  releasePage();

  script.pageMiss = true;
  script.holdPage = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await expect(page.getByRole("heading", { name: "This catalog page didn't open" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Official catalog" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Source" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Back", exact: true })).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await fullPageShot(page, "catalog-lookup-failure-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await fullPageShot(page, "catalog-lookup-failure-1280.png");

  script.paywall = true;
  script.pageMiss = false;
  script.holdSettle = false;
  script.holdPage = false;
  script.purchased = false;
  script.freePage = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await expect(page.getByRole("button", { name: "Unlock catalog page · $15" })).toBeVisible();
  await expect(page.getByText("You're only charged if the page is found.")).toBeVisible();
  await fullPageShot(page, "catalog-lookup-unlock-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await fullPageShot(page, "catalog-lookup-unlock-1280.png");
  await page.setViewportSize({ width: 768, height: 900 });
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await noOverflow(page);
  await fullPageShot(page, "catalog-lookup-unlock-1440.png");

  script.holdSettle = true;
  script.holdPage = true;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Unlock catalog page · $15" }).click();
  await expect(page.getByRole("dialog", { name: "Unlock catalog page" })).toBeVisible();
  await fullPageShot(page, "catalog-lookup-checkout-390.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await fullPageShot(page, "catalog-lookup-checkout-1440.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText("Card fee", { exact: true })).toBeVisible();
  await expect(page.getByText("$0.89", { exact: true })).toBeVisible();
  await expect(page.locator(".is-total")).toContainText("$15.89");
  await expect(page.getByText("Apple Pay and Google Pay appear here when this device offers them.")).toBeVisible();
  await page.getByRole("button", { name: "Pay $15.89" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Authorizing…" })).toBeVisible();
  await fullPageShot(page, "catalog-lookup-authorizing-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await fullPageShot(page, "catalog-lookup-authorizing-1280.png");

  releaseSettle();
  await expect(page.getByRole("status").filter({ hasText: "Finding catalog page…" })).toBeVisible();
  await fullPageShot(page, "catalog-lookup-finding-1280.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await fullPageShot(page, "catalog-lookup-finding-390.png");
  releasePage();
  await expect(page.getByRole("region", { name: "My purchases" })).toBeVisible();
  await expect(page.getByText("Yours to keep")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });

  script.pageMiss = true;
  script.holdSettle = false;
  script.holdPage = false;
  script.purchased = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await page.getByRole("button", { name: "Unlock catalog page · $15" }).click();
  await page.getByRole("button", { name: "Pay $15.89" }).click();
  await expect(page.getByText("No charge. This catalog page didn't open.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Official catalog" })).toHaveCount(0);
  await fullPageShot(page, "catalog-lookup-not-found-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await fullPageShot(page, "catalog-lookup-not-found-1280.png");

  async function searchAt(width: number) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/dashboard");
    if (width < 900) await page.getByRole("button", { name: "Open search" }).click();
    const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
    await box.click();
    await box.fill("omaha beach");
    const catalogs = page.getByRole("group", { name: "Sale catalogs" });
    await expect(catalogs).toBeVisible();
    await expect(catalogs).toContainText("Fasig-Tipton Kentucky October Yearlings");
    await expect(catalogs).toContainText("Hip 155");
    await expect(catalogs).toContainText("Omaha Beach x Blenheim Palace");
    await noOverflow(page);
    return catalogs;
  }

  await searchAt(390);
  await searchAt(1280);
  await searchAt(768);
  await searchAt(1440);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open search" }).click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await box.fill("zzzz-no-such-horse");
  await expect(page.getByRole("region", { name: "Not found yet" })).toBeVisible();
  await expect(page.getByText("Did you mean")).toBeVisible();
  await expect(page.getByRole("button", { name: /Add zzzz-no-such-horse/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Alert me when it's added" })).toBeVisible();
  await expect(page.getByText("Try sire and dam, e.g. Omaha Beach Blenheim Palace")).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);

  script.paywall = true;
  script.freePage = true;
  script.pageMiss = false;
  script.purchased = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await expect(page.getByText("By OMAHA BEACH.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Unlock catalog page/ })).toHaveCount(0);
  await expect(page.getByText("Stayblz could not start this unlock.")).toHaveCount(0);
  await fullPageShot(page, "catalog-lookup-free-page-390.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await fullPageShot(page, "catalog-lookup-free-page-1440.png");
});
