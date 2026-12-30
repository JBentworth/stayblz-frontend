import { test, expect, type Page } from "@playwright/test";
import { mkdir, unlink } from "node:fs/promises";

const HORSE = "h0000001-0000-4000-8000-0000000000aa";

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

const apiPage = {
  id: "page-api",
  hip: "88",
  barn: "Barn 9",
  consignor: "Consigned by Example Creek, Agent for a Very Long Named Example Partnership",
  title: "Bay Colt",
  foalingDate: "2024-03-02",
  saleName: "Example September Yearling Sale",
  saleDate: "2026-09-12",
  officialCatalogUrl: "https://example.test/catalog/88",
  dateCode: "9-26",
  footerFlags: ["Breeders' Cup nominated."],
  result: { status: "rna" },
  sireParagraph: "By EXAMPLE SIRE (2018), winner of the Example Stakes [G1].",
  pedigree: {
    subject: "Bay Colt",
    sire: { name: "Example Sire", href: "/auction/catalog/h0000001-0000-4000-8000-0000000000aa/page-api#sire" },
    dam: { name: "Example Dam", year: "2016" },
    ss: { name: "Example Grandsire" },
    sd: { name: "Example Granddam" },
    ds: { name: "Example Damsire" },
    dd: { name: "Example Second Dam" },
    sss: { name: "Example Third One" },
    ssd: { name: "Example Third Two" },
    sds: { name: "Example Third Three" },
    sdd: { name: "Example Third Four" },
    dss: { name: "Example Third Five" },
    dsd: { name: "Example Third Six" },
    dds: { name: "Example Third Seven" },
    ddd: { name: "Example Third Eight" },
  },
  dams: [
    {
      label: "1st dam",
      name: "Example Dam",
      by: "Example Damsire",
      blackType: false,
      detail: "Winner.",
      entries: [
        {
          name: "Example Update",
          sexSire: "f. by Example Sire",
          blackType: true,
          grades: ["G1"],
          indent: 1,
          updated: { old: "$10,000", new: "$12,500" },
          detail: "Winner of the Example Oaks [G1].",
        },
      ],
    },
  ],
};

async function mockHorse(page: Page, examples: boolean, catalog: "fixture" | "api") {
  await page.addInitScript((on) => {
    localStorage.setItem("stayblz.theme", "light");
    if (on) localStorage.setItem("stayblz.auction.examples", "1");
  }, examples);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, qhCatalogs: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/public/racing/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: { id: HORSE, name: "Alpha Fixture", country: "US", foaled: 2022, sex: "filly", color: "bay", sire: "Fixture Sire", dam: "Fixture Dam", damSire: "Fixture Damsire", breeder: "", breed: "thoroughbred" },
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earnings: 0, currency: "USD" },
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === `/api/horses/${HORSE}/catalog-pages` && catalog === "api") return route.fulfill({ json: { pages: [apiPage] } });
    if (path === "/api/auction/hips/hip-tb") {
      return route.fulfill({
        json: {
          hip: {
            id: "hip-tb",
            horse_id: HORSE,
            catalog_page_id: catalog === "api" ? "page-api" : "fixture-ft-155",
            sale: { id: "sale-tb", name: "Sample September Sale", breed: "thoroughbred", year: 2026 },
            hip: 12,
            horse_name: "Sample Star",
            sex: "colt",
            consignor: "Sample Consignor",
            barn: "4",
            result: { status: "sold", price: 180000, currency: "USD", buyer: "Sample Buyer" },
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

/** Viewport-tall capture so a long phone page is not clipped at 4000px. */
async function fullPageShot(page: Page, path: string) {
  const width = page.viewportSize()?.width ?? 390;
  const restore = page.viewportSize()?.height ?? 844;
  const height = await page.evaluate(() => Math.max(document.body.scrollHeight, document.documentElement.scrollHeight));
  await page.setViewportSize({ width, height });
  await page.screenshot({ path, animations: "disabled" });
  const { readFile } = await import("node:fs/promises");
  const shot = (await readFile(path)).readUInt32BE(20);
  expect(shot).toBeGreaterThanOrEqual(height - 2);
  await page.setViewportSize({ width, height: restore });
}

test("a horse profile lists sale catalogs and the page reads the catalog payload", async ({ page }) => {
  await mockHorse(page, false, "api");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/racing/horses/${HORSE}`);
  const section = page.getByRole("region", { name: "Sale catalog" });
  await expect(section).toBeVisible();
  await expect(section.getByText("Fixture catalog page")).toHaveCount(0);
  await section.getByRole("link", { name: /Bay Colt/ }).click();
  await expect(page.getByRole("heading", { name: "Bay Colt", level: 1 })).toBeVisible();
  await expect(page.getByText("Consigned by Example Creek, Agent for a Very Long Named Example Partnership")).toBeVisible();
  await expect(page.locator(".sc-sire")).toContainText("EXAMPLE SIRE");
  await expect(page.locator(".sc-old")).toHaveText("$10,000");
  await expect(page.locator(".sc-new")).toHaveText("$12,500");
  await expect(page.locator(".sc-under")).toHaveText("RNA");
  await expect(page.locator(".sc-result-top")).toBeHidden();
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", "https://example.test/catalog/88");
  await expect(page.getByRole("heading", { name: /Now racing as/ })).toHaveCount(0);
  await expect(page.locator(".sc-page select")).toHaveCount(0);
  await expect(page.locator(".sc-stack")).toBeVisible();
  await expect(page.getByText("Example Third One").first()).toBeVisible();
  await expect(page.locator(".sc-arrow").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("button", { name: "More actions" })).toBeVisible();
  await noOverflow(page);

  await page.goto("/auction/hips/hip-tb");
  await page.getByRole("link", { name: "Sale catalog" }).click();
  await expect(page).toHaveURL(`/auction/catalog/${HORSE}/page-api`);
});

test("the fixture catalog is the Hip 155 page and stays on the screen at every width", async ({ page }) => {
  await mockHorse(page, true, "fixture");
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  for (const name of ["sale-catalog-profile-390.png", "sale-catalog-page-390.png", "sale-catalog-page-768.png"]) {
    await unlink(`/opt/cursor/artifacts/${name}`).catch(() => undefined);
  }
  const widths = [390, 768, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto(`/racing/horses/${HORSE}`);
    await expect(page.getByRole("heading", { name: "Alpha Fixture" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Sale catalog" })).toHaveCount(0);
    await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
    await expect(page.getByText("didn't open")).toHaveCount(0);
    await noOverflow(page);
    if (width === 390) {
      const record = page.getByRole("heading", { name: "Record on Stayblz" });
      await expect(record).toBeVisible();
      const family = await record.evaluate((el) => getComputedStyle(el).fontFamily);
      expect(family.toLowerCase()).toContain("archivo");
      expect(family.toLowerCase()).not.toContain("georgia");
      await fullPageShot(page, `/opt/cursor/artifacts/sale-catalog-profile-${width}.png`);
    }
    await page.goto(`/auction/catalog/${HORSE}/fixture-ft-155`);
    await expect(page.getByRole("heading", { name: "Dark Bay or Brown Filly", level: 1 })).toBeVisible();
    await expect(page.locator(".sc-ped-subject strong, .sc-subject strong").locator("visible=true").first()).toHaveText("Dark Bay/Br. Filly");
    await expect(page.getByText("Barn 2")).toBeVisible();
    await expect(page.getByText("Consigned by Indian Creek, Agent")).toBeVisible();
    await expect(page.locator(".sc-paper").locator("text=Omaha Beach").locator("visible=true").first()).toBeVisible();
    await expect(page.locator(".sc-paper").locator("text=Blenheim Palace").locator("visible=true").first()).toBeVisible();
    await expect(page.getByText("Breeders' Cup nominated.")).toBeVisible();
    await expect(page.getByText("KTDF.")).toBeVisible();
    await expect(page.getByText("7-23")).toBeVisible();
    await expect(page.locator(".sc-sheet-mark")).toBeVisible();
    await expect(page.locator(".sc-sheet-mark")).toContainText("STAYBLZ");
    await expect(page.locator(".sc-site")).toHaveText("stayblz-app.com");
    await page.evaluate(() => document.fonts.ready);
    const markBox = await page.locator(".sc-sheet-mark").boundingBox();
    const barnBox = await page.locator(".sc-barn").boundingBox();
    expect((markBox?.y ?? 0) + (markBox?.height ?? 0)).toBeLessThanOrEqual((barnBox?.y ?? 0) + 1);
    await expect(page.getByText("Now racing as Fixture Palace")).toBeVisible();
    await expect(page.getByText("Stayblz does not load Equibase.")).toBeVisible();
    await expect(page.locator(".sc-page select")).toHaveCount(0);
    if (width < 768) {
      await expect(page.locator(".sc-stack")).toBeVisible();
      await expect(page.getByText("Danzig").first()).toBeVisible();
      await expect(page.getByText("Our Country Place").first()).toBeVisible();
      await expect(page.locator(".sc-ped-scroll")).toBeHidden();
      await expect(page.locator(".sc-family")).toBeVisible();
      await expect(page.locator(".sc-family-flag")).toBeVisible();
      await expect(page.locator(".sc-later").first()).toBeHidden();
      await expect(page.getByText("Fixture catalog page")).toBeHidden();
      const fit = await page.evaluate(() => {
        const tools = document.querySelector(".sc-tools")!.getBoundingClientRect();
        const paper = document.querySelector(".sc-paper")!.getBoundingClientRect();
        const under = document.querySelector(".sc-under")!.getBoundingClientRect();
        return { toolsTop: tools.top, paperBottom: paper.bottom, underTop: under.top, underBottom: under.bottom };
      });
      expect(fit.underTop).toBeGreaterThan(fit.paperBottom - 2);
      expect(fit.underBottom).toBeLessThanOrEqual(fit.toolsTop + 6);
      const more = page.getByRole("button", { name: "More actions" });
      await expect(more).toBeVisible();
      const moreBox = await more.boundingBox();
      expect(Math.round(moreBox?.width ?? 0)).toBeGreaterThanOrEqual(44);
      expect(Math.round(moreBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
    } else {
      await expect(page.locator(".sc-ped")).toBeVisible();
      await expect(page.locator(".sc-ped a")).toHaveCount(0);
      const ped = await page.locator(".sc-ped").boundingBox();
      expect(ped?.height ?? 999).toBeLessThan(160);
      await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
      await expect(page.getByRole("button", { name: "More actions" })).toBeVisible();
    }
    const palace = page.locator(".sc-run", { hasText: "Blenheim Palace" }).first();
    await expect(palace).toHaveAttribute("data-caps", "true");
    await expect(palace).toHaveAttribute("data-bold", "false");
    const home = page.locator(".sc-run", { hasText: "Pleasant Home" }).first();
    await expect(home).toHaveAttribute("data-bold", "true");
    await expect(home).toHaveAttribute("data-caps", "true");
    const orb = page.locator(".sc-run", { hasText: "Pleasant Orb" }).first();
    await expect(orb).toHaveAttribute("data-bold", "true");
    await expect(orb).toHaveAttribute("data-caps", "false");
    for (const name of ["Hurricane Cat", "Growl", "Quasar", "Boca Grande", "Vacation"]) {
      const winner = page.locator(".sc-run", { hasText: name }).first();
      await expect(winner).toHaveAttribute("data-bold", "true");
      await expect(winner).toHaveAttribute("data-caps", "true");
    }
    const forty = page.locator(".sc-run", { hasText: "Fortyfiveseventy" }).first();
    await expect(forty).toHaveAttribute("data-bold", "true");
    await expect(forty).toHaveAttribute("data-caps", "false");
    await noOverflow(page);
    if (width === 390) {
      await expect(page.locator(".sc-under")).toContainText("Sold $240,000 to Kindred Stables");
      await expect(page.locator(".sc-result-top")).toBeHidden();
      const dateDisplay = await page.locator(".sc-ped-subject span").evaluate((el) => getComputedStyle(el).display);
      expect(dateDisplay).toBe("block");
      await page.screenshot({ path: "/opt/cursor/artifacts/catalog-v3-390-top.png", animations: "disabled" });
      const pinned = await page.getByRole("button", { name: "More actions" }).boundingBox();
      expect(pinned!.y).toBeGreaterThan(80);
      expect(pinned!.y + pinned!.height).toBeLessThan(820);
    }
    if (width === 390) {
      await fullPageShot(page, "/opt/cursor/artifacts/catalog-v3-390.png");
      await page.getByText("Full family · 2nd & 3rd dam").click();
      await expect(page.locator(".sc-family .sc-run", { hasText: "Pleasant Home" }).first()).toBeVisible();
      await expect(page.locator(".sc-family .sc-arrow").first()).toBeVisible();
      await fullPageShot(page, "/opt/cursor/artifacts/catalog-v3-390-expanded.png");
      await page.getByText("Full family · 2nd & 3rd dam").click();
    } else {
      await fullPageShot(page, `/opt/cursor/artifacts/catalog-v2-${width}.png`);
      if (width === 1280) await fullPageShot(page, "/opt/cursor/artifacts/catalog-v3-1280.png");
    }
    if (width === 1280) {
      await page.emulateMedia({ media: "print" });
      await expect(page.locator(".sc-sheet-mark")).toBeVisible();
      await expect(page.locator(".sc-site")).toBeVisible();
      await expect(page.locator(".sc-brand")).toBeVisible();
      await expect(page.getByRole("button", { name: /Overview|Back/ })).toBeHidden();
      await expect(page.getByText("Fixture catalog page")).toBeHidden();
      await expect(page.getByText("Now racing as Fixture Palace")).toBeHidden();
      await expect(page.getByText("How to read this page")).toBeHidden();
      await page.screenshot({ path: "/opt/cursor/artifacts/catalog-v2-print.png", fullPage: true, animations: "disabled" });
      await page.emulateMedia({ media: "screen" });
    }
  }
  await page.getByRole("button", { name: "Share this catalog" }).click();
  const dialog = page.getByRole("dialog", { name: "Share on Stayblz" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: "The Stayblz horse crest" })).toBeVisible();
  await expect(dialog).toContainText("Dark Bay or Brown Filly, hip 155");
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /hip 155/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /icon-512\.png/);
  await expect(page.getByRole("button", { name: "Save as image" })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save as image" }).click();
  const download = await downloadPromise;
  await download.saveAs("/opt/cursor/artifacts/catalog-v3-share-image.png");
  const { readFile } = await import("node:fs/promises");
  const png = await readFile("/opt/cursor/artifacts/catalog-v3-share-image.png");
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1350);
});

test("search shows catalog matches, and an empty search can save a horse in three taps", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.auction.examples", "1");
    document.addEventListener("click", () => {
      const w = window as unknown as { __taps: number };
      w.__taps = (w.__taps || 0) + 1;
    }, true);
  });
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } });
    if (path === "/api/search/catalog") {
      const q = new URL(request.url()).searchParams.get("q") ?? "";
      if (/zephyr/i.test(q)) return route.fulfill({ json: { q, results: [], suggestions: ["Zephyr Moonbeam"] } });
      return route.fulfill({
        json: {
          q,
          results: [{
            catalogPageId: "fixture-ft-155",
            horseId: null,
            displayName: "Omaha Beach – Blenheim Palace filly, 2022",
            hip: "155",
            sale: "Kentucky October Yearlings",
            saleDate: "2023-10-23",
            sire: "Omaha Beach",
            dam: "Blenheim Palace",
            matchReason: "sire_dam",
            identity: "exact",
          }],
          suggestions: [],
        },
      });
    }
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/community/horses" && request.method() === "POST") {
      return route.fulfill({ json: { horse: { id: "new-horse", name: "Zephyr Moonbeam", ownerId: member.id }, shared: false } });
    }
    if (path === "/api/search/alerts" && request.method() === "POST") return route.fulfill({ status: 201, json: { ok: true } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  async function searchFor(width: number, term: string) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/dashboard");
    if (width < 900) await page.getByRole("button", { name: "Open search" }).click();
    const box = page.getByRole("combobox", { name: "Search members, horses and racing records" });
    await box.click();
    await box.fill(term);
  }

  await searchFor(390, "omaha beach blenheim");
  const catalogs = page.getByRole("group", { name: "Sale catalogs" });
  await expect(catalogs).toBeVisible();
  await expect(catalogs).toContainText("Omaha Beach – Blenheim Palace filly, 2022");
  await expect(catalogs).toContainText("Hip 155 · Kentucky October Yearlings 2023");
  await expect(catalogs).toContainText("Omaha Beach x Blenheim Palace");
  await expect(catalogs.getByText("Sire & dam")).toBeVisible();
  await expect(page.getByText("Searching members, horses and race data…")).toHaveCount(0);
  const row = catalogs.getByRole("option").first();
  const rowBox = await row.boundingBox();
  expect(rowBox?.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: "/opt/cursor/artifacts/sale-catalog-search-390.png", animations: "disabled" });
  await row.click();
  await expect(page).toHaveURL(/\/auction\/catalog\/hip\/fixture-ft-155/);

  await searchFor(1280, "omaha beach blenheim");
  await expect(page.getByRole("group", { name: "Sale catalogs" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/sale-catalog-search-1280.png", animations: "disabled" });

  await searchFor(390, "Zephyr Moonbem");
  await expect(page.getByRole("region", { name: "Not found yet" })).toBeVisible();
  await expect(page.getByText("Did you mean")).toBeVisible();
  await expect(page.getByRole("link", { name: "Zephyr Moonbeam" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Alert me when it's added" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/sale-catalog-miss-390.png", animations: "disabled" });
  const before = await page.evaluate(() => (window as unknown as { __taps: number }).__taps || 0);
  await page.getByRole("button", { name: "Add Zephyr Moonbem to Stayblz" }).click();
  await page.getByRole("button", { name: "Thoroughbred" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const after = await page.evaluate(() => (window as unknown as { __taps: number }).__taps || 0);
  expect(after - before).toBeLessThanOrEqual(3);

  await searchFor(1280, "Zephyr Moonbem");
  await expect(page.getByRole("region", { name: "Not found yet" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/sale-catalog-miss-1280.png", animations: "disabled" });

  await page.route("**/api/search/alerts", (route) => route.fulfill({ status: 409, json: { error: "You can watch up to 20 searches." } }));
  await page.getByRole("button", { name: "Alert me when it's added" }).click();
  await expect(page.locator(".sm-toast")).toHaveText("You can watch up to 20 searches.");
});

test("an unknown-emphasis catalog stays plain and points at the official page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, qhCatalogs: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/horses/${HORSE}/catalog-pages`) {
      return route.fulfill({
        json: {
          horseId: HORSE,
          pages: [{
            id: "page-unknown",
            horseId: HORSE,
            hip: "12",
            barn: "Barn 4",
            consignor: "Example Consignor",
            title: "Chestnut Filly",
            emphasis: "unknown",
            officialCatalogUrl: "https://example.test/keeneland/12",
            footerFlags: ["KTDF"],
            dateCode: "9-24",
            saleName: "Keeneland September",
            saleDate: "2024-09-10",
            sireParagraph: { indentLevel: 0, updatedMarker: false, runs: [{ text: "By Keeneland Star", bold: true, caps: true, emphasis: "unknown" }] },
            dams: [{ label: "1st dam", paragraphs: [{ indentLevel: 0, updatedMarker: false, runs: [{ text: "Plain Dam", bold: true, caps: true, emphasis: "unknown" }] }] }],
            pedigree: { subject: "Chestnut Filly", sire: { name: "Keeneland Star", year: 2018 }, dam: { name: "Plain Dam", year: 2014 }, grandparents: [], greatGrandparents: [] },
            paragraphs: [{ kind: "sire", emphasis: "unknown", indentLevel: 0, updatedMarker: false, runs: [{ text: "By Keeneland Star", emphasis: "unknown", bold: null, caps: false, strike: false, updated: false }] }],
          }],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/${HORSE}/page-unknown`);
  await expect(page.getByText("Black type styling isn't available for this catalog.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", "https://example.test/keeneland/12");
  await expect(page.getByText("How to read this page")).toBeVisible();
  await expect(page.locator(".sc-legend")).not.toContainText("▸");
  await expect(page.locator(".sc-run", { hasText: "Keeneland Star" })).toHaveAttribute("data-bold", "false");
  await expect(page.locator(".sc-run", { hasText: "Keeneland Star" })).toHaveAttribute("data-caps", "false");
  await expect(page.getByText("Consigned by Example Consignor")).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/catalog-v3-unknown-390.png", animations: "disabled" });
});

const SALE = "sale-filter-1";

type CatalogHip = {
  id: string;
  hip: string;
  horse_name: string;
  sex: string;
  sire: string;
  dam: string;
  damsire: string;
  coveringSire: string;
  consignor: string;
  session: string;
  foaling_year: number;
  status: string | null;
  price: number | null;
};

function catalogHips(): CatalogHip[] {
  return Array.from({ length: 45 }, (_, index) => {
    const hip = index + 1;
    const pharoah = hip === 3 || hip === 22 || hip === 41;
    const fawaarek = hip === 4 || hip === 30;
    return {
      id: `hip-${hip}`,
      hip: String(hip),
      horse_name: `Catalog Horse ${hip}`,
      sex: hip === 22 || hip === 4 ? "mare" : hip % 3 === 0 ? "filly" : hip % 3 === 1 ? "colt" : "gelding",
      sire: pharoah ? "American Pharoah" : hip % 2 === 0 ? "Into Mischief" : "Gun Runner",
      dam: fawaarek ? "Fawaarek" : `Dam ${hip}`,
      damsire: hip % 5 === 0 ? "Tapit" : "Medaglia d'Oro",
      coveringSire: hip === 4 || hip === 22 ? "Constitution" : "",
      consignor: hip % 2 === 0 ? "Taylor Made Sales Agency" : "Lane's End",
      session: hip <= 24 ? "Session 1" : "Session 2",
      foaling_year: hip <= 20 ? 2024 : 2023,
      status: hip === 3 ? "sold" : hip === 22 ? "rna" : hip === 41 ? "out" : null,
      price: hip === 3 ? 450000 : null,
    };
  });
}

async function mockSaleCatalog(page: Page) {
  const hips = catalogHips();
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.auction.hipsPageSize", "20");
  });
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/auction/sales") {
      return route.fulfill({
        json: { sales: [{ id: SALE, name: "Filter Catalog Sale", house: "Keeneland", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: hips.length }] },
      });
    }
    if (path === `/api/auction/sales/${SALE}`) {
      return route.fulfill({
        json: { sale: { id: SALE, name: "Filter Catalog Sale", house: "Keeneland", breed: "thoroughbred", year: 2026, start_date: "2026-09-12", hip_count: hips.length } },
      });
    }
    if (path === `/api/auction/sales/${SALE}/hips`) {
      const pageNo = Number(url.searchParams.get("page") ?? "0");
      const size = Math.min(200, Number(url.searchParams.get("pageSize") ?? "200") || 200);
      if (size > 200) return route.fulfill({ status: 400, json: { error: "pageSize too large" } });
      const index = pageNo <= 1 ? 0 : pageNo - 1;
      const start = index * size;
      const slice = hips.slice(start, start + size);
      return route.fulfill({ json: { hips: slice, page: pageNo, pageSize: size, total: hips.length, more: start + size < hips.length } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function openSaleCatalog(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
  await page.goto(`/auctions/${SALE}`);
  await expect(page.getByRole("heading", { name: "Filter Catalog Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("Showing 1–20 of 45")).toBeVisible();
}

async function openFilters(page: Page) {
  await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(page.getByRole("dialog", { name: "Filter catalog" })).toBeVisible();
}

test("sire and dam filters count every hip in the sale, not just the current page", async ({ page }) => {
  await mockSaleCatalog(page);
  await openSaleCatalog(page, 1280);
  await expect(page.locator(".lc-hip")).toHaveCount(20);
  await expect(page.getByText("Catalog Horse 41")).toHaveCount(0);

  await openFilters(page);
  const sheet = page.getByRole("dialog", { name: "Filter catalog" });
  await expect(sheet.getByRole("button", { name: "American Pharoah (3)" })).toBeVisible();
  await sheet.getByRole("button", { name: "American Pharoah (3)" }).click();
  await expect(sheet.getByRole("button", { name: "Show 3 hips" })).toBeVisible();
  await sheet.getByRole("button", { name: "Show 3 hips" }).click();
  await expect(page.getByText("Showing 1–3 of 3")).toBeVisible();
  await expect(page.getByText("Catalog Horse 3")).toBeVisible();
  await expect(page.getByText("Catalog Horse 22")).toBeVisible();
  await expect(page.getByText("Catalog Horse 41")).toBeVisible();
  await expect(page.getByRole("button", { name: "Filters · 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sire: American Pharoah ×" })).toBeVisible();

  await page.getByRole("button", { name: "Sire: American Pharoah ×" }).click();
  await expect(page.getByText("Showing 1–20 of 45")).toBeVisible();

  await openFilters(page);
  await page.getByRole("dialog", { name: "Filter catalog" }).getByPlaceholder("Search dam").fill("Fawaarek");
  await page.getByRole("dialog", { name: "Filter catalog" }).getByRole("button", { name: "Fawaarek (2)" }).click();
  await page.getByRole("button", { name: "Show 2 hips" }).click();
  await expect(page.getByText("Showing 1–2 of 2")).toBeVisible();
  await expect(page.getByText("Catalog Horse 4")).toBeVisible();
  await expect(page.getByText("Catalog Horse 30")).toBeVisible();
  await expect(page.getByRole("button", { name: "Dam: Fawaarek ×" })).toBeVisible();
  await noOverflow(page);
});

test("combined catalog filters, chips, and Clear all reset to page 1", async ({ page }) => {
  await mockSaleCatalog(page);
  await openSaleCatalog(page, 768);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();

  await openFilters(page);
  const sheet = page.getByRole("dialog", { name: "Filter catalog" });
  await sheet.getByRole("button", { name: "American Pharoah (3)" }).click();
  await sheet.getByRole("button", { name: "Mare", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "Show 1 hip" })).toBeVisible();
  await sheet.getByRole("button", { name: "Show 1 hip" }).click();
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible();
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await expect(page.getByText("Catalog Horse 22")).toBeVisible();
  await expect(page.getByRole("button", { name: "Filters · 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sire: American Pharoah ×" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sex: Mare ×" })).toBeVisible();

  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("Showing 1–20 of 45")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sire: American Pharoah ×" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Filters$/ })).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
  await noOverflow(page);
});

test("sale catalog filters stay usable at 390px with no sideways overflow", async ({ page }) => {
  await mockSaleCatalog(page);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await openSaleCatalog(page, 390);
  await expect(page.getByLabel("Search hips")).toBeVisible();
  await expect(page.getByRole("button", { name: "Shortlist (0)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sort: Hip #" })).toBeVisible();
  await noOverflow(page);

  await openFilters(page);
  const sheet = page.getByRole("dialog", { name: "Filter catalog" });
  await expect(sheet.getByRole("button", { name: "American Pharoah (3)" })).toBeVisible();
  await expect(sheet.getByText("Broodmare Sire")).toBeVisible();
  await expect(sheet.getByText("Covering Sire")).toBeVisible();
  await sheet.getByRole("button", { name: "American Pharoah (3)" }).click();
  await expect(sheet.getByRole("button", { name: "Show 3 hips" })).toBeVisible();
  const show = sheet.getByRole("button", { name: "Show 3 hips" });
  const box = await show.boundingBox();
  expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/sale-catalog-filters-390.png", animations: "disabled" });
  await show.click();
  await expect(page.getByRole("button", { name: "Sire: American Pharoah ×" })).toBeVisible();
  await expect(page.getByText("Catalog Horse 41")).toBeVisible();
  await page.getByLabel("Search hips").fill("Horse 41");
  await expect(page.getByRole("button", { name: "Clear search" })).toBeVisible();
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("Showing 1–3 of 3")).toBeVisible();
  await noOverflow(page);

  await page.getByRole("button", { name: "Star" }).first().click();
  await expect(page.getByRole("button", { name: "Shortlist (1)" })).toBeVisible();
  await page.locator(".lc-hip-main").first().click();
  await expect(page.getByRole("dialog", { name: /Catalog Horse/ })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await noOverflow(page);
});
