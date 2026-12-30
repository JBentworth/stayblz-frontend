import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const HIP = "hip-stable-1";
const OFFICIAL = "https://www.fasigtipton.com/catalogs/2024/sting.pdf";
const ART = "/opt/cursor/artifacts";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };
const profile = {
  id: HORSE, ownerId: ME, name: "Perfect Sting", breed: "Thoroughbred", sex: "mare", foaledYear: 1997,
  color: "Bay", sire: "Red Ransom", dam: "Valid Victress", status: "breeding", trainer: "", location: "Kentucky",
  description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
  coverImageId: "", stats: null, images: [], records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
};

const exactHit = {
  displayName: "Perfect Sting",
  hip: "88",
  sale: "Fasig-Tipton Kentucky November",
  saleDate: "2024-11-04",
  sire: "Red Ransom",
  dam: "Valid Victress",
  foalingYear: "1997",
  catalogPageId: OFFICIAL,
  hipIndexId: HIP,
  officialCatalogUrl: OFFICIAL,
  source: "index",
  identity: "exact",
  matchReason: "name",
};

function builtPage() {
  return {
    identity: "exact",
    note: "",
    title: "Perfect Sting",
    header: {
      name: "Perfect Sting", sex: "mare", color: "Bay", foaled: "1997", state: "",
      source: { sourceUrl: OFFICIAL, fetchedAt: "2026-12-14T12:00:00.000Z", from: "Perfect Sting", citation: "Fasig-Tipton" },
    },
    bracket: [
      { role: "sire", name: "", year: "" },
      { role: "dam", name: "", year: "" },
    ],
    profiles: { sire: "Red Ransom", dam: "Valid Victress" },
    sections: [{
      id: "produce",
      label: "Produce",
      text: "",
      lines: [{
        text: "PERFECT STING(f. by Red Ransom).",
        caps: true,
        kind: "entry",
        spans: [
          { text: "PERFECT STING", bold: true },
          { text: "(f. by Red Ransom).", bold: false },
        ],
      }],
      source: { sourceUrl: OFFICIAL, fetchedAt: "2026-12-14T12:00:00.000Z", from: "Perfect Sting" },
    }],
    sectionSources: [],
    sales: [{ sale: "Fasig-Tipton Kentucky November", hip: "88", date: "2024-11-04", price: "", buyer: "", consignor: "", inFoalTo: "", sourceUrl: OFFICIAL, fetchedAt: "2026-12-14T12:00:00.000Z" }],
  };
}

async function install(page: Page, mode: "page" | "recent" | "drop" | "note") {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  let builds = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: {
            enabled: false, chatMessages: true, chatRequests: true, paddockCalls: true,
            previews: true, sound: false, promptedAt: mode === "note" ? null : "2026-12-01T00:00:00.000Z", devices: 0,
          },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { alerts: [] } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: profile } });
    if (path === "/api/catalog/recent") {
      return route.fulfill({
        json: {
          recent: [
            { displayName: "Older Page", hip: "1", sale: "Earlier sale", saleDate: "2024-06-01", openedAt: "2026-12-01T00:00:00.000Z", catalogPageId: "page-old", sire: "A", dam: "B", source: "stayblz", matchReason: "name" },
            { displayName: "Newest Page", hip: "2", sale: "Later sale", saleDate: "2020-01-01", openedAt: "2026-12-14T18:00:00.000Z", catalogPageId: "page-new", sire: "C", dam: "D", source: "stayblz", matchReason: "name" },
          ],
        },
      });
    }
    if (path === "/api/search/catalog") {
      if (mode === "drop") return route.fulfill({ status: 502, json: { error: "upstream" } });
      return route.fulfill({ json: { results: [exactHit], suggestions: [], resolveStatus: "ready" } });
    }
    if (path === `/api/catalog-hips/${HIP}`) {
      return route.fulfill({
        json: { id: HIP, hipIndexId: HIP, saleName: "Fasig-Tipton Kentucky November", hip: "88", sire: "Red Ransom", dam: "Valid Victress", year: "1997", officialCatalogUrl: OFFICIAL, purchased: true },
      });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      builds += 1;
      if (builds === 1) return route.fulfill({ json: { status: "building" } });
      return route.fulfill({ json: { built: builtPage() } });
    }
    if (path === "/api/catalog/built") return route.fulfill({ json: { built: builtPage() } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path.includes("/catalog-pages")) {
      if (mode === "drop") return route.fulfill({ json: { pages: [], suggested: [] } });
      return route.fulfill({
        json: {
          pages: [],
          suggestions: [{
            hipIndexId: HIP,
            identity: "exact",
            status: "confirmed",
            name: exactHit.displayName,
            hip: exactHit.hip,
            sale: exactHit.sale,
            sire: exactHit.sire,
            dam: exactHit.dam,
            foalingYear: exactHit.foalingYear,
            officialUrl: exactHit.officialCatalogUrl,
          }],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
}

test("exact catalog hits open our generated page by id", async ({ page }) => {
  await install(page, "page");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  const open = page.getByRole("link", { name: "Open catalog page" });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute("href", `/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await expect(open).not.toHaveAttribute("href", new RegExp(encodeURIComponent(OFFICIAL)));

  await page.getByRole("button", { name: "Open search" }).click();
  const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await box.fill("perfect sting");
  const option = page.getByRole("group", { name: "Sale catalogs" }).getByRole("option", { name: /Hip 88/ });
  await expect(option).toBeVisible();
  await option.click();
  await expect(page).toHaveURL(new RegExp(`/auction/catalog/hip/${HIP}$`));
  await expect(page.getByRole("status")).toHaveText("Building catalog page…");
  await expect(page.getByRole("heading", { name: "Perfect Sting", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Source" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "All auctions" })).toHaveAttribute("href", "/auctions");
  await expect(page.getByRole("link", { name: "Official catalog" })).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(encodeURIComponent("https://")));
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
  await expect(page.locator(".gx-pagebar")).toBeHidden();
  await page.screenshot({ path: `${ART}/catalog-retest-page-open-390.png`, animations: "disabled" });

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to Overview" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Back", exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${ART}/catalog-retest-page-open-1280.png`, animations: "disabled" });
});

test("built catalog pages show the legend, a spaced produce line, and sire and dam when the bracket is empty", async ({ page }) => {
  await install(page, "page");
  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/auction/catalog/built?name=Perfect%20Sting&sire=Red%20Ransom&dam=Valid%20Victress&year=1997");
    const sheet = page.locator(".sc-built");
    await expect(sheet.getByRole("heading", { name: "Perfect Sting", exact: true })).toBeVisible();
    await expect(sheet.getByText("How to read this page")).toBeVisible();
    await expect(sheet.locator(".sc-key")).not.toContainText("▸");
    await expect(sheet.getByText("PERFECT STING (f. by Red Ransom).")).toBeVisible();
    await expect(sheet.locator(".sc-ped")).toHaveCount(0);
    await expect(sheet.getByText("Red Ransom × Valid Victress")).toBeVisible();
    await expect(sheet.getByText("Sire side")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
    if (width === 390) await expect(page.locator(".gx-pagebar")).toBeHidden();
    else await expect(page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true })).toBeVisible();
    await page.screenshot({ path: `${ART}/catalog-retest-page-${width}.png`, fullPage: true, animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".gx-pagebar").getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/auction\/catalog\/built$/);
});

test("recent catalog pages stay in last-opened order", async ({ page }) => {
  await install(page, "recent");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  const recent = page.getByRole("region", { name: "Recent catalog pages" });
  await expect(recent.getByRole("link").first()).toContainText("Newest Page");
  await expect(recent.getByRole("link").nth(1)).toContainText("Older Page");
  await page.screenshot({ path: `${ART}/catalog-retest-recent-390.png`, animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(recent.getByRole("link").first()).toContainText("Newest Page");
  await page.screenshot({ path: `${ART}/catalog-retest-recent-1280.png`, animations: "disabled" });
});

test("a profile with no confirmed catalog renders no catalog section", async ({ page }) => {
  await install(page, "drop");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Perfect Sting", exact: true })).toBeVisible();
  await expect(page.locator(".sc-catalog-block")).toHaveCount(0);
  await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
  await expect(page.getByText("didn't open")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/catalog-retest-checking-390.png`, animations: "disabled" });
});

test("the notification note stays in the page flow and clear of catalog content", async ({ page }) => {
  await page.addInitScript(() => {
    if (!("Notification" in window)) return;
    try {
      Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
    } catch {
      /* The browser permission stands. */
    }
  });
  await install(page, "note");
  for (const width of [390, 1280] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/auction/catalog/built");
    const note = page.getByRole("note", { name: "Turn on notifications" });
    await expect(note).toBeVisible({ timeout: 12_000 });
    await expect(page.locator("#shell-note-slot").getByRole("note", { name: "Turn on notifications" })).toBeVisible();
    await expect(page.locator(".brief-notice")).toHaveCount(0);
    expect(await note.evaluate((node) => getComputedStyle(node).position)).not.toBe("fixed");
    const clear = await page.evaluate(() => {
      const noteEl = document.querySelector("#shell-note-slot .page-note");
      const content = document.querySelector(".gx-content");
      const houses = document.querySelector(".sc-home-houses");
      if (!noteEl || !content) return false;
      const noteBox = noteEl.getBoundingClientRect();
      const contentBox = content.getBoundingClientRect();
      const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      if (overlaps(noteBox, contentBox)) return false;
      if (houses && overlaps(noteBox, houses.getBoundingClientRect())) return false;
      return noteBox.bottom <= contentBox.top + 1;
    });
    expect(clear).toBe(true);
    await page.screenshot({ path: `${ART}/catalog-retest-note-${width}.png`, animations: "disabled" });
  }
});
