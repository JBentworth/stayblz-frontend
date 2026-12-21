import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const ART = "/opt/cursor/artifacts";
const NOTE = "Black type not verified, see official catalog.";
const SOURCE = "https://example.test/catalogs/anonymity.pdf";
const OTHER = "https://example.test/catalogs/other.pdf";

const header = {
  name: "Anonymity",
  sex: "mare",
  color: "Chestnut",
  foaled: "2014",
  state: "",
  printed: ["Chestnut mare;", "foaled 2014"],
  bookTitle: "",
  registration: "",
  breed: "TB",
  sire: "Tapit",
  dam: "Stormy Sunday",
  source: { sourceUrl: SOURCE, fetchedAt: "2026-12-14T00:00:00.000Z", from: "Anonymity", citation: "Anonymity · December Digital · Hip 659", date: "2026-12-09" },
};

const bracket = [
  { role: "sire", name: "Tapit", year: "" },
  { role: "dam", name: "Stormy Sunday", year: "1998" },
  { role: "ss", name: "Pulpit", year: "" },
  { role: "sd", name: "Tap Your Heels", year: "" },
  { role: "ds", name: "Sir Cat", year: "" },
  { role: "dd", name: "Thinkin'strait", year: "" },
  { role: "sss", name: "A.P. Indy", year: "" },
  { role: "ssd", name: "Preach", year: "" },
  { role: "sds", name: "Unbridled", year: "" },
  { role: "sdd", name: "Ruby Slippers", year: "" },
  { role: "dss", name: "Storm Cat", year: "" },
  { role: "dsd", name: "Desert Run", year: "" },
  { role: "dds", name: "Highland Park", year: "" },
  { role: "ddd", name: "Tescudera", year: "" },
];

function section(id: string, label: string, bold: boolean) {
  return {
    id,
    label,
    text: "HANSEN (c. by Tapit). Winner.",
    lines: [{
      text: "HANSEN (c. by Tapit). Winner.",
      caps: true,
      kind: "entry" as const,
      spans: [
        { text: "HANSEN", bold, italic: false },
        { text: " (c. by Tapit). Winner.", bold: false, italic: false },
      ],
    }],
    missing: "",
    asOf: "2026-12-09",
    asOfLabel: "current as of December 9, 2026",
    dates: ["2024-08", "2026-12-09"],
    source: {
      sourceUrl: SOURCE,
      date: "2026-12-09",
      fetchedAt: "2026-12-14T00:00:00.000Z",
      from: "Anonymity, 1st dam, December Digital, Hip 659",
      citation: "Anonymity, 1st dam, December Digital, Hip 659",
    },
  };
}

const sales = [{
  sale: "December Digital",
  hip: "659",
  date: "2026-12-09",
  price: "$11,000",
  buyer: "Test Buyer",
  consignor: "Test Farm",
  inFoalTo: "",
  sourceUrl: SOURCE,
  fetchedAt: "2026-12-14T00:00:00.000Z",
}];

const okPage = {
  identity: "exact",
  note: "",
  title: "Anonymity",
  status: "ok",
  emphasisKnown: true,
  chargeable: false,
  blockedReason: "",
  official: [{ url: SOURCE, sale: "December Digital", hip: "659" }],
  officialCatalogUrl: SOURCE,
  header,
  bracket,
  sections: [section("dam-1", "1st dam", true), section("sire", "Sire", true)],
  sectionSources: [{ section: "1st dam", relative: "Anonymity · December Digital · Hip 659", sourceUrl: SOURCE }],
  sales,
};

const plainPage = {
  ...okPage,
  status: "emphasis-unknown",
  emphasisKnown: false,
  chargeable: false,
  note: NOTE,
  sections: [section("dam-1", "1st dam", true)],
};

const blockedPage = {
  ...okPage,
  id: "blocked-hip",
  status: "blocked",
  emphasisKnown: false,
  chargeable: false,
  blockedReason: "conflict",
  note: "Two catalogs disagree on this page. See the official catalog. 2026-12-14T00:00:00.000Z",
  official: [
    { url: SOURCE, sale: "December Digital", hip: "659" },
    { url: OTHER, sale: "Other sale", hip: "2" },
  ],
  sections: [section("dam-1", "1st dam", true)],
  bracket,
  sales,
  sireParagraph: "By SECRET SIRE",
  dams: [{ label: "1st dam", paragraphs: [{ indentLevel: 0, runs: [{ text: "SECRET PEDIGREE", bold: true }] }] }],
  pedigree: { subject: "Anonymity", sire: { name: "Secret Sire" }, dam: { name: "Secret Dam" } },
};

const firesBracket = [
  { role: "sire", name: "KVN Corona SI 95", year: "" },
  { role: "dam", name: "Fires Relentless SI 102", year: "2018" },
  { role: "ss", name: "Corona Cartel SI 97", year: "" },
  { role: "sd", name: "Executive Looks SI 113", year: "" },
  { role: "ds", name: "Hes Relentless SI 107", year: "" },
  { role: "dd", name: "Separate Fire SI 96", year: "" },
  { role: "sss", name: "Holland Ease SI 109", year: "" },
  { role: "ssd", name: "Corona Chick SI 113", year: "" },
  { role: "sds", name: "Executive Menace SI 105", year: "" },
  { role: "sdd", name: "Sticky N Picky SI 108", year: "" },
  { role: "dss", name: "One Famous Eagle SI 101", year: "" },
  { role: "dsd", name: "This Dreams Flying SI 91", year: "" },
  { role: "dds", name: "Walk Thru Fire SI 92", year: "" },
  { role: "ddd", name: "Septacular SI 93", year: "" },
];

function damSection(id: string, label: string, text: string) {
  return {
    id,
    label,
    text,
    lines: [{ text, caps: false, kind: "lead" as const, spans: [{ text, bold: false, italic: false }] }],
    missing: "",
    asOf: "",
    source: { sourceUrl: SOURCE, fetchedAt: "2026-12-15T17:45:17.044Z", from: "Fires Corona Z", citation: "Heritage Place Quarter Horse Yearling Sale · Hip 72" },
  };
}

const firesPage = {
  identity: "exact",
  note: "",
  title: "Fires Corona Z",
  status: "ok",
  emphasisKnown: true,
  chargeable: false,
  header: {
    name: "Fires Corona Z",
    sex: "filly",
    color: "Gray",
    foaled: "2023",
    printed: [],
    bookTitle: "February 3, 2023 Gray Filly",
    registration: "",
    breed: "QH",
    source: { sourceUrl: SOURCE, fetchedAt: "2026-12-15T17:45:17.044Z", from: "", citation: "Heritage Place Quarter Horse Yearling Sale · Hip 72" },
  },
  bracket: firesBracket,
  sections: [
    damSection("dam-1", "1st dam", "Fires Relentless SI 102, by Hes Relentless. 3 wins at 3, $55,841."),
    damSection("dam-2", "2nd dam", "SEPARATE FIRE SI 96, by Walk Thru Fire."),
    damSection("dam-4", "4th dam", "Easy Secret SI 80, by Easy Jet."),
  ],
  sectionSources: [],
  sales: [],
  hip: "72",
};

const pages: Record<string, unknown> = {
  "ok-hip": okPage,
  "plain-hip": plainPage,
  "blocked-hip": blockedPage,
  "fires-hip": firesPage,
};

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const params = new URL(route.request().url()).searchParams;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, qhCatalogs: false } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/catalog/recent") return route.fulfill({ json: { recent: [] } });
    if (path === "/api/catalog/built") {
      const asked = params.get("name") ?? "";
      const hip = params.get("hipId") ?? "";
      if (/gun runner/i.test(asked) || /candy ride/i.test(params.get("sire") ?? "")) {
        return route.fulfill({
          json: {
            built: {
              ...okPage,
              title: "Gun Runner",
              header: { ...header, name: "Gun Runner", sire: "Candy Ride", dam: "Quiet Giant", foaled: "2013" },
            },
          },
        });
      }
      if (hip || params.get("sire")) return route.fulfill({ json: { built: okPage } });
      if (/^anonymity$/i.test(asked)) {
        return route.fulfill({
          json: {
            choose: [
              { name: "Anonymity", sire: "Tapit", dam: "Stormy Sunday", foalYear: 2014, breed: "TB", hipId: "11111111-1111-4111-8111-111111111111" },
              { name: "Anonymity", sire: "Dash For Cash", dam: "Easy Date", foalYear: null, breed: "QH", hipId: "qh-row" },
            ],
          },
        });
      }
      if (/^conflict$/i.test(asked)) {
        return route.fulfill({
          json: {
            status: "conflict",
            conflict: {
              name: "Gunsumoke",
              sources: [
                { url: "https://www.heritageplace.com/catalogs/a.pdf", sale: "Heritage Place", hip: "609" },
                { url: "https://www.heritageplace.com/catalogs/b.pdf", sale: "Heritage Place", hip: "610" },
              ],
            },
          },
        });
      }
      return route.fulfill({ json: {} });
    }
    if (path === "/api/search/catalog") {
      const q = params.get("q") ?? "";
      if (/gunsumoke/i.test(q)) {
        return route.fulfill({
          json: {
            q,
            resolveStatus: "ready",
            suggestions: [],
            results: [],
            conflict: {
              name: "Gunsumoke",
              sources: [
                { url: "https://www.heritageplace.com/catalogs/a.pdf", sale: "Heritage Place", hip: "609" },
                { url: "https://www.heritageplace.com/catalogs/b.pdf", sale: "Heritage Place", hip: "610" },
              ],
            },
          },
        });
      }
      if (/gun runner/i.test(q)) {
        return route.fulfill({
          json: {
            q,
            resolveStatus: "ready",
            suggestions: [],
            results: [{
              catalogPageId: "ok-hip",
              displayName: "Gun Runner",
              hip: "12",
              sale: "September Yearling",
              saleDate: "2024-09-12",
              sire: "Candy Ride",
              dam: "Quiet Giant",
              foalingYear: "2013",
              source: "catalog",
              matchReason: "name",
            }],
          },
        });
      }
      return route.fulfill({
        json: { q, results: [], suggestions: ["Anonymity"], resolveStatus: "ready" },
      });
    }
    const hip = path.split("/").filter(Boolean).pop() ?? "";
    if (path === "/api/catalog-hips/qh-off") {
      return route.fulfill({ json: { id: "qh-off", hip: "12", sire: "Dash For Cash", dam: "Easy Date", saleName: "Heritage Place", officialCatalogUrl: "https://www.heritageplace.com/" } });
    }
    if (path === "/api/catalog-hips/qh-off/page") {
      return route.fulfill({
        json: { state: "unavailable", charged: false, officialUrl: "https://www.heritageplace.com/", warnings: ["Quarter Horse catalogs are turned off."] },
      });
    }
    if (path.startsWith("/api/catalog-hips/") && path.endsWith("/page")) {
      const id = path.split("/")[3];
      const body = pages[id];
      if (!body) return route.fulfill({ status: 404, json: { error: "missing" } });
      const note = (body as { status?: string }).status === "emphasis-unknown" ? NOTE : undefined;
      return route.fulfill({ json: { state: "page", page: body, charged: false, ...(note ? { blackTypeNote: note } : {}) } });
    }
    if (path.startsWith("/api/catalog-hips/")) {
      return route.fulfill({ json: { id: hip, hipIndexId: hip, purchased: true, sire: "Tapit", dam: "Stormy Sunday" } });
    }
    return route.fulfill({ json: {} });
  });
}

async function layout(page: Page, name: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `${name} overflow`).toBeLessThanOrEqual(1);
  const clipped = await page.locator(".sc-built, .sc-withheld-card, .sc-choose").evaluate((root) => {
    const nodes = [...root.querySelectorAll("h1, h2, p, a, button")];
    return nodes.flatMap((el) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return [];
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return [];
      const hidden = style.overflowX === "hidden" || style.overflowX === "clip";
      if (hidden && el.scrollWidth > el.clientWidth + 2) return [el.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) ?? ""];
      return [];
    });
  });
  expect(clipped, `${name} clipping`).toEqual([]);
}

test("catalog pages render ok, emphasis-unknown, and blocked", async ({ page }) => {
  test.setTimeout(180_000);
  await mkdir(ART, { recursive: true });
  await install(page);
  const widths = [390, 768, 1280, 1440] as const;

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    await page.goto("/auction/catalog/hip/ok-hip");
    const ok = page.locator(".sc-built");
    await expect(ok).toHaveAttribute("data-status", "ok");
    await expect(ok.locator(".sc-sheet-mark .ld-brand-symbol")).toBeVisible();
    await expect(ok.getByRole("heading", { name: "Anonymity", exact: true })).toBeVisible();
    await expect(ok.locator(".sc-black", { hasText: "HANSEN" }).first()).toBeVisible();
    await expect(ok.getByText("current as of December 9, 2026").first()).toBeVisible();
    await expect(ok.getByText("Anonymity, 1st dam, December Digital, Hip 659").first()).toBeVisible();
    await expect(ok.getByRole("heading", { name: "Sources" })).toBeVisible();
    await expect(ok.getByText("Tapit").first()).toBeVisible();
    await expect(ok.locator(".sc-title")).toHaveCSS("text-align", "center");
    const prov = ok.locator(".sc-section-prov").first();
    await expect(prov).toBeVisible();
    await expect(prov.locator("a")).toHaveCount(0);
    const sources = await ok.locator("#catalog-sources").innerText();
    expect(sources).toContain("Dec 9, 2026");
    expect(sources).not.toContain("Dec 14");
    await layout(page, `ok ${width}`);
    if (width <= 900) {
      const info = await ok.locator(".sc-built-sales").evaluate((el) => {
        const scrollers = [document.scrollingElement, document.querySelector(".gx-main"), document.querySelector(".gx-content")].filter((node): node is HTMLElement => node instanceof HTMLElement);
        for (const node of scrollers) node.scrollTop = node.scrollHeight;
        const tab = document.querySelector(".gx-tabbar");
        const box = el.getBoundingClientRect();
        const tabBox = tab?.getBoundingClientRect();
        const main = document.querySelector(".gx-main");
        return {
          covered: !!tabBox && tabBox.height > 20 && box.bottom > tabBox.top + 1 && box.top < tabBox.bottom,
          bottom: Math.round(box.bottom),
          tabTop: tabBox ? Math.round(tabBox.top) : null,
          pad: main ? getComputedStyle(main).paddingBottom : "",
        };
      });
      expect(info.covered, `ok ${width} tab bar ${JSON.stringify(info)}`).toBe(false);
    }
    await page.screenshot({ path: `${ART}/catalog-relaunch-ok-${width}.png`, fullPage: true, animations: "disabled" });

    await page.goto("/auction/catalog/hip/plain-hip");
    const plain = page.locator(".sc-built");
    await expect(plain).toHaveAttribute("data-status", "emphasis-unknown");
    await expect(plain.locator(".sc-sheet-note")).toHaveText(NOTE);
    await expect(plain.locator(".sc-black")).toHaveCount(0);
    await expect(plain.locator(".sc-built-block strong, .sc-hang strong, .sc-foal strong")).toHaveCount(0);
    const noteWeight = await plain.locator(".sc-sheet-note").evaluate((el) => Number(getComputedStyle(el).fontWeight));
    expect(noteWeight).toBeLessThan(700);
    await expect(plain.locator(".sc-official a")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "All auctions" })).toBeVisible();
    await expect(plain.getByText("HANSEN").first()).toBeVisible();
    await expect(plain.getByRole("heading", { name: "Sources" })).toBeVisible();
    await layout(page, `emphasis-unknown ${width}`);
    await page.screenshot({ path: `${ART}/catalog-relaunch-emphasis-unknown-${width}.png`, fullPage: true, animations: "disabled" });

    await page.goto("/auction/catalog/hip/blocked-hip");
    const blocked = page.locator(".sc-built");
    await expect(blocked).toHaveAttribute("data-status", "blocked");
    await expect(blocked.getByRole("heading", { name: "This page can't be shown accurately" })).toBeVisible();
    await expect(blocked.getByText("Two catalogs disagree on this page. See the official catalog.")).toBeVisible();
    await expect(blocked.getByRole("link", { name: "December Digital · Hip 659" })).toHaveCount(0);
    await expect(blocked.getByRole("link", { name: "Other sale · Hip 2" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "All auctions" })).toBeVisible();
    await expect(blocked.locator(".sc-ped")).toHaveCount(0);
    await expect(blocked.getByText("HANSEN")).toHaveCount(0);
    await expect(blocked.getByText("SECRET PEDIGREE")).toHaveCount(0);
    await expect(blocked.getByText("SECRET SIRE")).toHaveCount(0);
    await expect(blocked.getByText("2026-12-14T00:00:00.000Z")).toHaveCount(0);
    await expect(blocked.getByText("Tapit")).toHaveCount(0);
    await expect(blocked.getByText("Stormy Sunday")).toHaveCount(0);
    await expect(blocked.locator(".sc-black")).toHaveCount(0);
    await expect(blocked.locator("[role='alert']")).toHaveCount(0);
    const paper = await blocked.locator(".sc-paper").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(paper).toBe("rgb(255, 255, 255)");
    await layout(page, `blocked ${width}`);
    await page.screenshot({ path: `${ART}/catalog-relaunch-blocked-${width}.png`, fullPage: true, animations: "disabled" });

    const linkBottom = await page.getByRole("link", { name: "All auctions" }).evaluate((el) => {
      el.scrollIntoView({ block: "end" });
      const tab = document.querySelector(".gx-tabbar");
      const box = el.getBoundingClientRect();
      const tabBox = tab?.getBoundingClientRect();
      const covered = !!tabBox && tabBox.height > 20 && box.bottom > tabBox.top + 1 && box.top < tabBox.bottom;
      return { covered, bottom: box.bottom, tabTop: tabBox?.top ?? null };
    });
    expect(linkBottom.covered, `${width} tab bar`).toBe(false);
  }

  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/auction/catalog/hip/ok-hip");
  await page.emulateMedia({ media: "print" });
  const printed = page.locator(".sc-section-prov").first();
  await expect(printed).toBeVisible();
  await expect(printed.getByText("current as of December 9, 2026")).toBeVisible();
  await expect(printed.getByText("Anonymity, 1st dam, December Digital, Hip 659")).toBeVisible();
  await expect(printed.getByRole("link")).toHaveCount(0);
  await page.emulateMedia({ media: "screen" });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    await page.goto("/auction/catalog/built?name=Anonymity");
    const chooser = page.locator(".sc-choose");
    await expect(chooser.getByRole("heading", { name: "Pick the right horse" })).toBeVisible();
    await expect(chooser.getByRole("heading", { name: "Anonymity" }).first()).toBeVisible();
    await expect(chooser.getByText("Tapit × Stormy Sunday")).toBeVisible();
    await expect(chooser.getByText("Foaled 2014")).toBeVisible();
    await expect(chooser.getByText("Thoroughbred")).toBeVisible();
    await expect(chooser.getByText("Dash For Cash × Easy Date")).toBeVisible();
    await expect(chooser.getByText("Quarter Horse")).toBeVisible();
    await expect(chooser.getByText("Foaled")).toHaveCount(1);
    const open = chooser.getByRole("link", { name: "Open catalog page" }).first();
    await expect(open).toHaveAttribute("href", /hipId=11111111-1111-4111-8111-111111111111/);
    await expect(open).not.toHaveAttribute("href", /sire=/);
    const quarter = chooser.getByRole("link", { name: "Open catalog page" }).nth(1);
    await expect(quarter).toHaveAttribute("href", /sire=Dash\+For\+Cash|sire=Dash%20For%20Cash/);
    await expect(quarter).toHaveAttribute("href", /dam=Easy\+Date|dam=Easy%20Date/);
    await expect(quarter).not.toHaveAttribute("href", /year=/);
    await expect(quarter).not.toHaveAttribute("href", /hipId=/);
    const openBox = await open.boundingBox();
    expect(Math.round(openBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await layout(page, `choose ${width}`);
    if (width <= 900) {
      const covered = await open.evaluate((el) => {
        const scrollers = [document.scrollingElement, document.querySelector(".gx-main"), document.querySelector(".gx-content")].filter((node): node is HTMLElement => node instanceof HTMLElement);
        for (const node of scrollers) node.scrollTop = node.scrollHeight;
        const tab = document.querySelector(".gx-tabbar");
        const box = el.getBoundingClientRect();
        const tabBox = tab?.getBoundingClientRect();
        return !!tabBox && tabBox.height > 20 && box.bottom > tabBox.top + 1 && box.top < tabBox.bottom;
      });
      expect(covered, `choose ${width} tab bar`).toBe(false);
    }
    await page.screenshot({ path: `${ART}/catalog-relaunch-choose-${width}.png`, fullPage: true, animations: "disabled" });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Zephyr");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No catalog page found" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing matched" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Quarter Horse catalog pages are not turned on yet" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Anonymity" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fasig-Tipton" }).first()).toBeVisible();
  await expect(page.getByText("Quarter Horse catalog pages are not turned on yet. Those sales still open on the sale company's site.")).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.getByLabel("Horse, sire, or dam").fill("Gun Runner");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Gun Runner", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/auction\/catalog\/built\?/);
  await expect(page.getByRole("tab", { name: "Stayblz View" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Original PDF" })).toBeVisible();
  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Gunsumoke");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: "Heritage Place · Hip 609" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Heritage Place · Hip 610" })).toBeVisible();
  await expect(page.getByText("SECRET PEDIGREE")).toHaveCount(0);
  await page.goto("/auction/catalog/built?name=Conflict");
  await expect(page.locator(".sc-built")).toHaveAttribute("data-status", "blocked");
  await expect(page.getByRole("link", { name: "Heritage Place · Hip 609" })).toBeVisible();
  await expect(page.locator(".sc-ped")).toHaveCount(0);

  await page.goto("/auction/catalog/hip/qh-off");
  await expect(page).toHaveURL(/\/auction\/catalog\/hip\/qh-off$/);
  await expect(page.getByRole("heading", { name: "Hip 12" })).toBeVisible();
  await expect(page.getByText("Dash For Cash × Easy Date")).toBeVisible();
  await expect(page.getByText("Heritage Place")).toBeVisible();
  await expect(page.getByRole("link", { name: "Official catalog" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Heritage Place" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Fasig-Tipton" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "All auctions" })).toHaveAttribute("href", "/auctions");
  await expect(page.getByText("didn't open")).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `hip ${width}`).toBeLessThanOrEqual(1);
  }
});

test("a Quarter Horse pedigree stays on its bracket arms", async ({ page }) => {
  await install(page);
  for (const width of [390, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto("/auction/catalog/hip/fires-hip");
    const sheet = page.locator(".sc-built");
    await expect(sheet.getByRole("heading", { name: "Fires Corona Z", exact: true })).toBeVisible();
    await expect(sheet.locator(".sc-title-book")).toHaveText("February 3, 2023 Gray Filly");
    await expect(sheet.getByRole("heading", { name: "4th dam" })).toHaveCount(1);
    await expect(sheet.getByRole("heading", { name: "1st dam" }).locator("xpath=following-sibling::p[1]")).not.toHaveText("Fires Corona Z");
    const aligned = await sheet.locator(".sc-ped").evaluate((chart) => {
      const box = chart.getBoundingClientRect();
      const subject = chart.querySelector(".sc-subject strong");
      const subjectBox = subject?.getBoundingClientRect();
      const subjectGap = subjectBox ? Math.abs(subjectBox.top + subjectBox.height / 2 - (box.top + box.height / 2)) : 99;
      const cells = [...chart.querySelectorAll(".sc-cell")].map((cell) => {
        const cellBox = cell.getBoundingClientRect();
        const kids = [...cell.children].map((child) => child.getBoundingClientRect());
        const textBox = kids.length
          ? { top: Math.min(...kids.map((kid) => kid.top)), bottom: Math.max(...kids.map((kid) => kid.bottom)), left: Math.min(...kids.map((kid) => kid.left)), right: Math.max(...kids.map((kid) => kid.right)) }
          : null;
        const outside = textBox ? textBox.right > box.right + 1 || textBox.left < box.left - 1 : false;
        const gap = textBox ? Math.abs((textBox.top + textBox.bottom) / 2 - (cellBox.top + cellBox.height / 2)) : 0;
        return { empty: cell.getAttribute("data-empty") === "true", gap, outside };
      });
      return {
        subjectGap,
        named: cells.filter((cell) => !cell.empty).length,
        worst: Math.max(0, ...cells.filter((cell) => !cell.empty).map((cell) => cell.gap)),
        outside: cells.some((cell) => cell.outside),
        chartRight: box.right,
        view: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(aligned.named, `${width} names`).toBe(14);
    expect(aligned.subjectGap, `${width} subject`).toBeLessThan(10);
    expect(aligned.worst, `${width} arms`).toBeLessThan(8);
    expect(aligned.outside, `${width} clip`).toBe(false);
    expect(aligned.chartRight, `${width} chart`).toBeLessThanOrEqual(aligned.view + 1);
    expect(aligned.overflow, `${width} overflow`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/qh-pedigree-${width}.png`, fullPage: false, animations: "disabled" });
  }
});
