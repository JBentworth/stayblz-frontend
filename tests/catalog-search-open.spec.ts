import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const HIP_NEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HIP_OLD = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ART = "/opt/cursor/artifacts";
const OFFICIAL_NEW = "https://www.fasigtipton.com/catalogs/2024/magic-glass.pdf";
const OFFICIAL_OLD = "https://www.keeneland.com/sales/2021/magic-glass.pdf";

const PDF = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 58 >>
stream
BT /F1 18 Tf 24 72 Td (Official catalog) Tj ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000350 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
427
%%EOF
`;

function pageFor(hipId: string, sale: string, hip: string, date: string, url: string) {
  return {
    identity: "exact",
    note: "",
    title: "Magic Glass",
    status: "ok",
    emphasisKnown: true,
    hipId,
    header: {
      name: "Magic Glass",
      sex: "mare",
      color: "Bay",
      foaled: "2018",
      state: "",
      breed: "TB",
      sire: "Glass Slipper",
      dam: "Magic Wand",
      source: { sourceUrl: url, fetchedAt: "2026-12-09T00:00:00.000Z", from: "Magic Glass", date },
    },
    bracket: [
      { role: "sire", name: "Glass Slipper", year: "" },
      { role: "dam", name: "Magic Wand", year: "2012" },
    ],
    sections: [{
      id: "dam-1",
      label: "1st dam",
      text: "MAGIC WAND, by Street Cry.",
      lines: [{ text: "MAGIC WAND, by Street Cry.", caps: false, kind: "lead", spans: [{ text: "MAGIC WAND, by Street Cry.", bold: false, italic: false }] }],
      source: { sourceUrl: url, fetchedAt: "2026-12-09T00:00:00.000Z", from: "Magic Glass" },
    }],
    sectionSources: [],
    sales: [
      { sale, hip, date, price: "", buyer: "", consignor: "", inFoalTo: "", sourceUrl: url, fetchedAt: "2026-12-09T00:00:00.000Z", hipId },
    ],
    otherSales: [
      { sale: "Fasig-Tipton Kentucky Winter Mixed", hip: "125", date: "2024-02-05", sourceUrl: OFFICIAL_NEW, hipId: HIP_NEW },
      { sale: "Keeneland September", hip: "2396", date: "2021-09-13", sourceUrl: OFFICIAL_OLD, hipId: HIP_OLD },
    ],
    officialCatalogUrl: url,
  };
}

async function install(page: Page, pdf: "ok" | "missing" = "ok") {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const params = url.searchParams;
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
    if (path === "/api/search/catalog") {
      const q = params.get("q") ?? "";
      if (/magic glass/i.test(q)) {
        return route.fulfill({
          json: {
            q,
            resolveStatus: "ready",
            suggestions: [],
            results: [
              { catalogPageId: HIP_OLD, hipIndexId: HIP_OLD, displayName: "Magic Glass", hip: "2396", sale: "Keeneland September", saleDate: "2021-09-13", sire: "Glass Slipper", dam: "Magic Wand", foalingYear: "2018", breed: "TB", source: "index", matchReason: "name" },
              { catalogPageId: HIP_NEW, hipIndexId: HIP_NEW, displayName: "Magic Glass", hip: "125", sale: "Fasig-Tipton Kentucky Winter Mixed", saleDate: "2024-02-05", sire: "Glass Slipper", dam: "Magic Wand", foalingYear: "2018", breed: "TB", source: "index", matchReason: "name" },
            ],
          },
        });
      }
      if (/shared name/i.test(q)) {
        return route.fulfill({
          json: {
            q,
            resolveStatus: "ready",
            suggestions: [],
            results: [
              { catalogPageId: "tb-hip", displayName: "Shared Name", hip: "1", sale: "Keeneland", sire: "Tapit", dam: "Stormy Sunday", foalingYear: 2014, breed: "TB", source: "index", matchReason: "name" },
              { catalogPageId: "qh-hip", displayName: "Shared Name", hip: "2", sale: "Heritage Place", sire: "Dash For Cash", dam: "Easy Date", foalingYear: 2018, breed: "QH", source: "index", matchReason: "name" },
            ],
          },
        });
      }
      return route.fulfill({ json: { q, results: [], suggestions: ["Magic Glass"], resolveStatus: "ready" } });
    }
    if (path === "/api/catalog/built") {
      const hip = params.get("hipId") ?? "";
      if (hip === HIP_OLD) return route.fulfill({ json: { built: pageFor(HIP_OLD, "Keeneland September", "2396", "2021-09-13", OFFICIAL_OLD) } });
      return route.fulfill({ json: { built: pageFor(HIP_NEW, "Fasig-Tipton Kentucky Winter Mixed", "125", "2024-02-05", OFFICIAL_NEW) } });
    }
    if (path === "/api/catalog/built/pdf") {
      if (pdf === "missing") return route.fulfill({ status: 404, json: { error: "missing" } });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: PDF });
    }
    return route.fulfill({ json: {} });
  });
}

async function overflow(page: Page, name: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, name).toBeLessThanOrEqual(1);
}

test("a missed Thoroughbred search says no catalog page found", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Zephyr");
  await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No catalog page found" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quarter Horse catalog pages are not turned on yet" })).toHaveCount(0);
  const note = page.getByText("Quarter Horse catalog pages are not turned on yet. Those sales still open on the sale company's site.");
  await note.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(note).toBeVisible();
  await expect(page.getByRole("button", { name: "Magic Glass" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Keeneland" }).first()).toBeVisible();
  const covered = await note.evaluate((el) => {
    const tab = document.querySelector(".gx-tabbar");
    const box = el.getBoundingClientRect();
    const tabBox = tab?.getBoundingClientRect();
    return !!tabBox && tabBox.height > 20 && box.bottom > tabBox.top + 1 && box.top < tabBox.bottom;
  });
  expect(covered, "quiet note tab bar").toBe(false);
  await overflow(page, "miss 390");
  await page.screenshot({ path: `${ART}/catalog-search-miss-390.png`, animations: "disabled" });
});

test("searching one horse opens the most recent catalog page and can switch sales", async ({ page }) => {
  test.setTimeout(180_000);
  await install(page);
  for (const width of [390, 768, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/auction/catalog/built");
    await page.getByLabel("Horse, sire, or dam").fill("Magic Glass");
    await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`hipId=${HIP_NEW}`));
    await expect(page.getByRole("heading", { name: "Magic Glass", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pick the right horse" })).toHaveCount(0);
    const sales = page.getByRole("region", { name: "Catalog sales" });
    await expect(sales.getByRole("button", { name: /Fasig-Tipton Kentucky Winter Mixed 2024/ })).toBeVisible();
    await expect(sales.getByText("Most recent")).toBeVisible();
    await expect(sales.getByRole("button", { name: /Keeneland September 2021/ })).toBeVisible();
    const recent = sales.getByRole("button", { name: /Fasig-Tipton Kentucky Winter Mixed 2024/ });
    expect(Math.round((await recent.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await overflow(page, `open ${width}`);
    await page.screenshot({ path: `${ART}/catalog-search-open-${width}.png`, fullPage: true, animations: "disabled" });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Keeneland September 2021/ }).click();
  await expect(page).toHaveURL(new RegExp(`hipId=${HIP_OLD}`));
  await expect(page.getByText("Hip 2396").first()).toBeVisible();
  await page.getByRole("tab", { name: "Original PDF" }).click();
  await expect(page.getByRole("img", { name: /Magic Glass catalog PDF/ })).toBeVisible();
  await overflow(page, "pdf 390");
  await page.screenshot({ path: `${ART}/catalog-search-pdf-390.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("tab", { name: "Stayblz View" }).click();
  await expect(page.getByRole("heading", { name: "Magic Glass", exact: true })).toBeVisible();
});

test("the original PDF falls back to the official catalog link", async ({ page }) => {
  await install(page, "missing");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/built?name=Magic%20Glass&hipId=${HIP_NEW}`);
  await expect(page.getByRole("heading", { name: "Magic Glass", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Original PDF" }).click();
  await expect(page.getByText("The original PDF isn't available here right now.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open official PDF" })).toHaveAttribute("href", OFFICIAL_NEW);
  await overflow(page, "pdf fallback 390");
});

test("two horses with the same name still ask which horse", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Shared Name");
  await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
  const chooser = page.locator(".sc-choose");
  await expect(chooser.getByRole("heading", { name: "Pick the right horse" })).toBeVisible();
  await expect(chooser.getByText("Thoroughbred")).toBeVisible();
  await expect(chooser.getByText("Quarter Horse")).toBeVisible();
});
