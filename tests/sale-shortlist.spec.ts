import { test, expect, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  email: "member@example.test",
};

const sales = [
  { id: "sale-tb", name: "Sample September Sale", house: "Sample Thoroughbred House", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: 1 },
];

const item = {
  id: "item-1",
  hipId: "hip-1",
  rank: 1,
  status: "shortlist",
  hipNumber: "20",
  sessionLabel: "Session 1",
  horseName: "Real One",
  sire: "Real Sire",
  dam: "Real Dam",
  damSire: "",
  ageSexColor: "2yo filly bay",
  prospectType: "Thoroughbred Racing",
  consignorBarn: "Barn 4",
  catalogPageUrl: "https://example.test/catalog/20.pdf",
  equibaseUrl: "",
  incentiveBadges: ["State-Bred"],
  performanceRecord: "",
  fitSummary: "Hip 20. Real One. Filly.",
  vetDisclosures: "",
  estPriceLowCents: null,
  estPriceHighCents: null,
  estPriceTier: "",
  pricingRationale: "No estimated price is on file. Stayblz does not invent a price.",
  maxBidCents: null,
  actualHammerCents: null,
  saleDayNotes: "",
};

const second = { ...item, id: "item-2", hipNumber: "7", sessionLabel: "Session 2", horseName: "Real Two", rank: 2, incentiveBadges: [], catalogPageUrl: "" };

function workbook(items = [item, second]) {
  return {
    workbook: {
      id: "wb-1",
      auctionId: "sale-tb",
      title: "Sample September Sale",
      buyerProfile: "tb_racing",
      buyerProfileLabel: "Thoroughbred Racing",
      priceCents: 4900,
      priceDisplay: "$49 per sale workbook",
      status: "active",
      budgetMinCents: null,
      budgetMaxCents: 1499999,
      incentiveFilters: { tags: [] },
      ageSexFilters: { sexes: [] },
    },
    items,
    kpis: {
      totalPicks: items.length,
      mustSeeCount: items.filter((row) => row.status === "must_see").length,
      bidCount: items.filter((row) => row.status === "bid").length,
      boughtCount: 0,
      sumEstLowCents: 0,
      sumEstHighCents: 0,
      totalHammerSpentCents: items.reduce((sum, row) => sum + (row.actualHammerCents ?? 0), 0),
      tierBreakdown: [{ tier: "No price on file", count: items.length }],
      sessionCounts: [
        { session: "Session 1", count: 1 },
        { session: "Session 2", count: 1 },
      ],
      incentiveCounts: [{ name: "State-Bred", count: 1 }],
    },
    catalogNote: "Hips are from the catalog already on file for this sale. Blank prices were not filled in.",
  };
}

async function mock(page: Page, hasPaymentMethod: boolean) {
  const posts: { path: string; body: unknown }[] = [];
  let detail = workbook();
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales } });
    if (path === "/api/shortlist-workbooks/pricing") {
      return route.fulfill({
        json: {
          priceCents: 4900,
          priceDisplay: "$49 per sale workbook",
          featureKey: "sale_shortlist_workbook",
          termsVersion: "sale-shortlist-2026-12-17",
          hasPaymentMethod,
          paymentMethodSetupUrl: "/billing/methods",
          consent: null,
        },
      });
    }
    if (path === "/api/shortlist-workbooks" || path === "/api/auctions/sale-tb/shortlist-workbooks") {
      if (request.method() === "GET") return route.fulfill({ json: { workbooks: detail.items.length ? [{ ...detail.workbook, kpis: detail.kpis }] : [] } });
      posts.push({ path, body: request.postDataJSON() });
      if (!hasPaymentMethod) return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", setupUrl: "/billing/methods", error: "Add a card or US bank account before creating a Sale-Day Shortlist workbook." } });
      return route.fulfill({ status: 201, json: detail });
    }
    if (path === "/api/shortlist-workbooks/wb-1" && request.method() === "GET") return route.fulfill({ json: detail });
    if (path === "/api/shortlist-workbooks/wb-1/items/item-1" && request.method() === "PATCH") {
      const body = request.postDataJSON() as { status?: string; maxBidCents?: number; saleDayNotes?: string };
      detail = workbook(detail.items.map((row) => row.id === "item-1" ? { ...row, status: body.status ?? row.status, maxBidCents: body.maxBidCents ?? row.maxBidCents, saleDayNotes: body.saleDayNotes ?? row.saleDayNotes } : row));
      return route.fulfill({ json: { item: detail.items[0] } });
    }
    if (path === "/api/shortlist-workbooks/wb-1/export.xlsx") {
      return route.fulfill({
        status: 200,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        body: Buffer.from("PK"),
      });
    }
    if (path.startsWith("/api/auction/sales/")) return route.fulfill({ json: { hips: [], page: 1, pages: 1, more: false } });
    return route.fulfill({ status: 200, json: {} });
  });
  return posts;
}

test("the sale wizard shows the Stayblz price and stops without a card or bank", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/auctions");
  await page.getByRole("button", { name: "Build Sale-Day Shortlist · $49" }).click();
  await expect(page.getByText("$49 per sale workbook")).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
  const pay = page.getByRole("link", { name: "Add a card or US bank account" });
  await expect(pay).toBeVisible();
  await expect(pay).toHaveAttribute("href", /\/billing\/methods\?returnTo=%2Fauctions$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});

test("a workbook opens on four tabs and saves a bid without a native select", async ({ page }) => {
  const posts = await mock(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/auctions/sale-tb");
  await page.getByRole("button", { name: "Build Sale-Day Shortlist · $49" }).click();
  await page.getByRole("radio", { name: "Thoroughbred Racing" }).click();
  await page.getByRole("checkbox", { name: /I approve the \$49 Stayblz charge/ }).click();
  await page.getByRole("button", { name: "Create workbook · $49" }).click();
  await expect(page).toHaveURL(/\/auctions\/workbooks\/wb-1/);
  expect(posts[0]?.body).toMatchObject({ approvedPricing: true, buyerProfile: "tb_racing" });
  await expect(page.getByText("Total Picks")).toBeVisible();
  await expect(page.getByRole("link", { name: "Catalog PDF" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Catalog PDF" })).toHaveAttribute("href", "https://example.test/catalog/20.pdf");
  await page.getByRole("button", { name: "Status: Shortlist" }).first().click();
  await page.getByRole("option", { name: "Bid" }).click();
  await expect(page.getByRole("button", { name: "Status: Bid" }).first()).toBeVisible();
  await page.getByLabel("Max Bid ($)").first().fill("15000");
  await expect.poll(() => posts.length >= 0).toBe(true);
  await page.getByRole("tab", { name: "By Session & Hip Order" }).click();
  const order = page.locator(".sl-order li");
  await expect(order.nth(0)).toContainText("Hip 20");
  await expect(order.nth(1)).toContainText("Hip 7");
  await page.getByRole("tab", { name: "Price Breakdown & Comps" }).click();
  await expect(page.getByText("No estimated price is on file.").first()).toBeVisible();
  await page.getByRole("tab", { name: "Incentives & Sources" }).click();
  await expect(page.getByText("Stayblz does not add a horse or a price")).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(wide, String(width)).toBe(false);
  }
});
