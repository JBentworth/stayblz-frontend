import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const HIP = "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8";
const OFFICIAL = "https://digital.fasigtipton.com/sales/entry/9147/anonymity";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };
const horse = {
  id: HORSE, ownerId: ME, name: "Anonymity", breed: "Thoroughbred", sex: "mare", foaledYear: 2014,
  color: "Chestnut", sire: "Tapit", dam: "Stormy Sunday", status: "breeding", trainer: "", location: "Kentucky",
  description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
  coverImageId: "", stats: null, images: [], records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
};

type Mode = "exact" | "possible" | "linked" | "dismissed" | "visitor";

async function mock(page: Page, mode: Mode, calls: string[]) {
  let status: "suggested" | "confirmed" | "dismissed" = mode === "linked" ? "confirmed" : mode === "dismissed" ? "dismissed" : "suggested";
  const mine = mode !== "visitor";
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, workoutVideos: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: { ...horse, mine } } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === `/api/horses/${HORSE}/catalog-pages`) {
      if (mode === "exact" || mode === "possible" || mode === "visitor") {
        return route.fulfill({ json: { pages: [], suggestions: [] } });
      }
      return route.fulfill({
        json: {
          pages: [],
          suggestions: [{
            hipIndexId: HIP,
            sale: "December Digital Sale 2026",
            hip: "659",
            sire: "Tapit",
            dam: "Stormy Sunday",
            foalingYear: 2014,
            name: mode === "linked" ? "Anonymity" : "Tapit – Stormy Sunday",
            officialUrl: OFFICIAL,
            status,
          }],
        },
      });
    }
    if (path === "/api/search/catalog") {
      const exact = mode === "exact" || mode === "visitor";
      return route.fulfill({
        json: {
          q: "Anonymity",
          results: [{
            hipIndexId: HIP,
            identity: exact ? "exact" : "suggested",
            displayName: exact ? "Anonymity" : "Tapit – Stormy Sunday, 2014",
            hip: "659",
            sale: "December Digital Sale 2026",
            sire: "Tapit",
            dam: "Stormy Sunday",
            foalingYear: 2014,
            officialCatalogUrl: OFFICIAL,
            source: "catalog",
            lines: [
              { label: "Price", value: "$11,000", sourceUrl: OFFICIAL, fetchedAt: "2026-12-13T23:45:00.000Z" },
              { label: "Buyer", value: "J Bentworth", sourceUrl: OFFICIAL, fetchedAt: "2026-12-13T23:45:00.000Z" },
            ],
          }],
          suggestions: [],
        },
      });
    }
    if (request.method() === "POST" && path.includes("/catalog-hips/")) {
      calls.push(`${request.method()} ${path} ${request.postData() ?? ""}`);
      if (path.endsWith("/confirm")) status = "confirmed";
      if (path.endsWith("/dismiss")) status = "dismissed";
      if (path.endsWith("/unlink")) status = "suggested";
      return route.fulfill({ json: { ok: true, horseId: HORSE } });
    }
    return route.fulfill({ json: {} });
  });
}

async function openProfile(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator(".sc-catalog-block")).toBeVisible();
}

async function noOverflow(page: Page, label: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, label).toBeLessThanOrEqual(1);
}

test("exact, possible, linked, dismissed, and visitor catalog match cards", async ({ page }) => {
  test.setTimeout(120_000);
  const calls: string[] = [];

  await mock(page, "exact", calls);
  for (const width of [390, 768, 1280, 1440]) {
    await openProfile(page, width);
    const catalog = page.locator(".sc-catalog-block");
    await expect(catalog.locator(".sc-match-kicker", { hasText: "Sale catalog" })).toBeVisible();
    await expect(catalog.getByRole("button", { name: /Is this / })).toHaveCount(0);
    await expect(catalog.getByText("Found", { exact: true })).toHaveCount(0);
    await expect(catalog.getByText("FOUND")).toHaveCount(0);
    await expect(catalog.getByText("December Digital Sale 2026")).toBeVisible();
    await expect(catalog.getByText("Hip 659")).toBeVisible();
    await expect(catalog.getByText("Tapit × Stormy Sunday")).toBeVisible();
    await expect(catalog.getByText("Foaled 2014")).toBeVisible();
    await expect(catalog.getByText("$11,000 · J Bentworth")).toBeVisible();
    await expect(catalog.getByRole("link", { name: "Open catalog page" })).toBeVisible();
    await expect(catalog.getByRole("link", { name: /Source:/ })).toBeVisible();
    await expect(catalog.getByRole("button", { name: "Not this horse" })).toBeVisible();
    await expect(catalog.getByRole("button", { name: "Search different catalog details" })).toHaveCount(0);
    await expect(catalog.locator("select")).toHaveCount(0);
    await expect(catalog.locator("input[type=checkbox]")).toHaveCount(0);
    const open = catalog.getByRole("link", { name: "Open catalog page" });
    expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await noOverflow(page, `exact ${width}`);
  }

  await page.getByRole("button", { name: "Not this horse" }).click();
  await expect(page.getByText("December Digital Sale 2026")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show hidden matches" })).toBeVisible();
  expect(calls.some((row) => row.includes(`/api/horses/${HORSE}/catalog-hips/${HIP}/dismiss`))).toBe(true);

  calls.length = 0;
  await mock(page, "possible", calls);
  await openProfile(page, 390);
  const possible = page.locator(".sc-catalog-block");
  await expect(possible.getByText("Possible catalog match")).toBeVisible();
  await expect(possible.getByRole("button", { name: "Link to Anonymity" })).toBeVisible();
  await expect(possible.getByRole("button", { name: "Not this horse" })).toBeVisible();
  await expect(possible.getByRole("button", { name: "Search different catalog details" })).toBeVisible();
  await possible.getByRole("button", { name: "Link to Anonymity" }).click();
  await expect(possible.getByText("Linked")).toBeVisible();
  expect(calls.some((row) => row.includes(`/api/horses/${HORSE}/catalog-hips/${HIP}/confirm`))).toBe(true);
  await possible.getByRole("button", { name: "Unlink" }).click();
  await expect(possible.getByText("Possible catalog match")).toBeVisible();
  expect(calls.some((row) => row.includes(`/api/horses/${HORSE}/catalog-hips/${HIP}/unlink`))).toBe(true);

  await mock(page, "linked", calls);
  await openProfile(page, 1280);
  const linked = page.locator(".sc-catalog-block");
  await expect(linked.locator(".sc-linked-badge")).toHaveText("Linked");
  await expect(linked.getByRole("button", { name: "Unlink" })).toBeVisible();
  await expect(linked.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  const badgeColor = await linked.locator(".sc-linked-badge").evaluate((el) => getComputedStyle(el).color);
  expect(badgeColor).not.toMatch(/rgb\(\s*\d+,\s*1[6-9]\d,\s*\d+\s*\)/);

  await mock(page, "dismissed", calls);
  await openProfile(page, 390);
  await expect(page.getByText("December Digital Sale 2026")).toHaveCount(0);
  await page.getByRole("button", { name: "Show hidden matches" }).click();
  await expect(page.getByText("December Digital Sale 2026")).toBeVisible();
  await expect(page.getByText("Hidden match", { exact: true })).toBeVisible();

  await mock(page, "visitor", calls);
  await openProfile(page, 390);
  const visitor = page.locator(".sc-catalog-block");
  await expect(visitor.getByRole("link", { name: "Open catalog page" })).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Not this horse" })).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: /Link to / })).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: "Unlink" })).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: "Show hidden matches" })).toHaveCount(0);

  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await mock(page, "exact", calls);
  await openProfile(page, 390);
  await expect(page.locator(".sc-match-card")).toBeVisible();
  await noOverflow(page, "exact dark 390");
  await openProfile(page, 1280);
  await noOverflow(page, "exact dark 1280");
});
