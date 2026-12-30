import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";
const WIDTHS = [390, 768, 1280, 1440] as const;

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };
const catalogPage = {
  id: "page-124",
  horseId: HORSE,
  hip: "124",
  consignor: "James Layden, Agent",
  title: "Dark Bay or Brown Colt",
  provenance: {
    company: "Fasig-Tipton",
    sale: "Kentucky October Yearlings",
    hip: "124",
    fetchedAt: "2026-12-13",
    url: "https://www.fasigtipton.com/catalogs/2020/1026/124.pdf",
  },
  dateCode: "1-21",
  footerFlags: ["Breeders' Cup nominated", "KTDF"],
  emphasis: "known",
  sireParagraph: { indentLevel: 0, runs: [{ text: "By SPEIGHTSTOWN", bold: true, caps: true }] },
  dams: [
    { label: "1st dam", paragraphs: [{ indentLevel: 0, runs: [{ text: "HOLIDAY BLUES", caps: true }] }] },
    { label: "2nd dam", paragraphs: [{ indentLevel: 0, updatedMarker: true, runs: [{ text: "DEPUTY CURES BLUES", bold: true, caps: true }] }] },
    { label: "3rd dam", paragraphs: [{ indentLevel: 0, runs: [{ text: "MAY TIME", caps: true }] }] },
  ],
  pedigree: {
    subject: "Dark Bay or Brown Colt",
    sire: { name: "Speightstown" },
    dam: { name: "Holiday Blues", year: "2013" },
  },
};

const horse = {
  id: HORSE, ownerId: ME, name: "Panther Island", breed: "Thoroughbred", sex: "colt", foaledYear: 2019,
  color: "Dark Bay", sire: "Speightstown", dam: "Holiday Blues", status: "racing", trainer: "", location: "Kentucky",
  description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
  coverImageId: "", stats: { starts: 4, wins: 1, places: 0, shows: 1, earningsCents: 42000, lastRace: null },
  images: [], records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
};

async function install(page: Page, signedIn: boolean, recent: "list" | "missing" = "list") {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return signedIn ? json({ user, passSeconds: 3600 }) : json({ error: "Sign in." }, 401);
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, workoutVideos: false, registryDocumentCenter: false, registryFilings: false, filingWizard: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/notifications/settings") return json({ settings: { enabled: false }, categories: [], push: { available: false } });
    if (path.startsWith("/api/notifications/alerts")) return json({ items: [], unread: 0 });
    if (path === `/api/horses/${HORSE}/catalog-pages`) return json({ pages: [catalogPage], suggested: [] });
    if (path === "/api/catalog/recent") {
      if (recent === "missing") return route.fulfill({ status: 404, json: { error: "Not found" } });
      return json({
        recent: [{
          catalogPageId: "page-124",
          horseId: HORSE,
          displayName: "Panther Island",
          hip: "98",
          sale: "Kentucky October Yearlings",
          saleDate: "2020-10-26",
          sire: "Speightstown",
          dam: "Holiday Blues",
          foalingYear: "2019",
          source: "stayblz",
        }],
      });
    }
    if (path === "/api/search/catalog") {
      return json({
        q: "panther",
        results: [{
          catalogPageId: "page-124",
          horseId: HORSE,
          displayName: "Panther Island",
          hip: "124",
          sale: "Kentucky October Yearlings",
          saleDate: "2020-10-26",
          sire: "Speightstown",
          dam: "Holiday Blues",
          matchReason: "name",
          source: "stayblz",
          identity: "exact",
        }],
        suggestions: [],
      });
    }
    if (path === "/api/community/search") return json({ people: [], horses: [] });
    if (path === `/api/community/horses/${HORSE}`) return json({ horse });
    if (path.includes("/posts") || path.includes("/sales-history")) return json(path.includes("sales") ? { rows: [] } : { posts: [], next: null });
    if (path === "/api/auction/sales") {
      return json({
        sales: [{ id: "sale-1", name: "Kentucky October Yearlings", house: "Fasig-Tipton", breed: "thoroughbred", year: 2025, start_date: "2025-10-20", hip_count: 12 }],
        more: false,
      });
    }
    return json({});
  });
}

async function shot(page: Page, name: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, name).toBeLessThanOrEqual(1);
  await page.addStyleTag({ content: ".gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after,.sc-tools{position:static !important}" });
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: true, animations: "disabled" });
}

test("catalog legend, provenance, landing, menu, and auctions link", async ({ page }) => {
  test.setTimeout(180_000);
  await mkdir(ART, { recursive: true });
  await install(page, true);

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto(`/auction/catalog/${HORSE}/page-124`);
    await expect(page.getByRole("heading", { name: "Dark Bay or Brown Colt" })).toBeVisible();
    await expect(page.getByText("Fasig-Tipton")).toBeVisible();
    await expect(page.getByText(/Hip 124/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Source", exact: true })).toHaveAttribute("href", /fasigtipton\.com/);
    await page.getByText("How to read this page").click();
    const legend = page.locator(".sc-legend");
    await expect(legend.getByText("Winner", { exact: true })).toBeVisible();
    await expect(legend.getByText("Stakes winner")).toBeVisible();
    await expect(legend.getByText("Placed", { exact: true })).toBeVisible();
    await expect(legend.getByText("Stakes placed")).toBeVisible();
    await expect(legend.getByText("[G1]")).toBeVisible();
    await expect(legend.getByText("Grade 1")).toBeVisible();
    await expect(legend.getByText("Updated since the sale")).toBeVisible();
    await expect(legend.locator(".sc-legend-mark")).toBeVisible();
    await expect(legend.locator(".sc-legend-updated")).not.toContainText("▸");
    await expect(page.getByText("arrow — updated since the sale")).toHaveCount(0);
    await expect(legend.locator(".sc-arrow")).toHaveCount(0);
    if (width === 390) {
      await expect(page.locator(".sc-stack")).toBeVisible();
      await page.getByText("Full family · 2nd & 3rd dam").click();
      await expect(page.locator(".sc-family").getByText("DEPUTY CURES BLUES")).toBeVisible();
      await expect(page.locator(".sc-stack")).toBeVisible();
      await expect(page.locator(".sc-ped-scroll")).toBeHidden();
    } else if (width >= 1280) {
      await expect(page.locator(".sc-ped-scroll")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Auctions & Catalogs", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sale catalogs" })).toHaveCount(0);
    }
    if (width <= 900) {
      await expect(page.locator(".gx-pagebar")).toBeHidden();
      await expect(page.locator(".gx-mobile-back")).toBeVisible();
    } else {
      await expect(page.locator(".gx-pagebar")).toBeVisible();
      await expect(page.locator(".gx-mobile-back")).toBeHidden();
    }
    await shot(page, `catalog-sheet-${width}`);

    await page.goto("/auction/catalog/built");
    await expect(page.getByRole("heading", { name: "Sale catalogs" })).toBeVisible();
    await expect(page.getByLabel("Horse, sire, or dam")).toBeVisible();
    await expect(page.getByText("That catalog page isn't on file.")).toHaveCount(0);
    await expect(page.getByText("No results")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Recent catalog pages" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Panther Island/ })).toBeVisible();
    await expect(page.getByText("Hip 98")).toBeVisible();
    await expect(page.getByText("Hip 124")).toHaveCount(0);
    await shot(page, `catalog-landing-${width}`);

    await page.goto(`/community/horses/${HORSE}`);
    const panel = page.getByRole("region", { name: "Sale catalog" });
    await expect(panel).toBeVisible();
    await panel.scrollIntoViewIfNeeded();
    await shot(page, `catalog-profile-${width}`);

    await page.goto("/auctions");
    const catalogLink = page.getByRole("link", { name: /Look up a horse's catalog page/ });
    await expect(catalogLink).toBeVisible();
    await expect(catalogLink).toHaveAttribute("href", "/auction/catalog/built");
    await expect(catalogLink.getByText("Open")).toBeVisible();
    const linkBox = await catalogLink.boundingBox();
    expect(linkBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await shot(page, `catalog-auctions-${width}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link", { name: "Sale catalogs" })).toHaveCount(0);
  await menu.getByRole("link", { name: "Auctions & Catalogs", exact: true }).click();
  await expect(page).toHaveURL(/\/auctions$/);
  const catalogLink = page.getByRole("link", { name: /Look up a horse's catalog page/ });
  await expect(catalogLink).toBeVisible();
  await catalogLink.click();
  await expect(page).toHaveURL(/\/auction\/catalog\/built/);
  await expect(page.getByRole("heading", { name: "Sale catalogs" })).toBeVisible();
});

test("recent catalog pages stay empty when the server has none", async ({ page }) => {
  await install(page, true, "missing");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  await expect(page.getByRole("heading", { name: "Recent catalog pages" })).toHaveCount(0);
  await expect(page.getByText("Pages you open will be listed here.")).toHaveCount(0);
  await expect(page.getByText("Panther Island")).toHaveCount(0);
  await expect(page.getByText(/Hip 98|Hip 124|Hip 155/)).toHaveCount(0);
  await expect(page.getByText("Omaha Beach")).toHaveCount(0);
});

test("a signed-out visit does not show member catalog lists", async ({ page }) => {
  await install(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  await expect(page.getByRole("heading", { name: "Sale catalogs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Horse, sire, or dam")).toHaveCount(0);
  await expect(page.getByText("Recent catalog pages")).toHaveCount(0);
  await expect(page.getByText("That catalog page isn't on file.")).toHaveCount(0);
});

test("one failed unread check does not raise the connection notice", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  let unread = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path.startsWith("/api/messages/unread") || path.startsWith("/api/notifications/alerts")) {
      unread += 1;
      return route.fulfill({ status: 502, contentType: "text/plain", body: "bad gateway" });
    }
    if (path === "/api/notifications/settings") return json({ settings: { enabled: false }, categories: [], push: { available: false } });
    if (path === "/api/community/search") return route.fulfill({ status: 502, contentType: "text/plain", body: "bad gateway" });
    return json({});
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.waitForTimeout(1600);
  expect(unread).toBeGreaterThan(0);
  await expect(page.getByRole("status", { name: "Connection status" })).toHaveCount(0);

  await page.getByRole("button", { name: "Open search" }).click();
  await page.getByRole("combobox", { name: "Search members, horses and racing records" }).fill("panther");
  await expect(page.getByRole("status", { name: "Connection status" })).toContainText("Can't reach Stayblz", { timeout: 8000 });
});
