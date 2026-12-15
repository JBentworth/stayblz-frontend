import { expect, test, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const TRUGE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const PANTHER = "bf10bea2-c024-473d-b9b4-06718946f383";
const ANONYMITY = "51d93f87-c92e-4fdb-a8d4-660b8410f2ad";
const ART = "/opt/cursor/artifacts";

const truge = JSON.parse(readFileSync("tests/fixtures/truge-live.json", "utf8"));
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-live.json", "utf8"));
const panther = JSON.parse(readFileSync("tests/fixtures/panther-live.json", "utf8"));

const books = {
  [TRUGE]: {
    key: "truge",
    name: "Truge",
    year: 2014,
    page: truge,
    sire: "By DIALED IN (2008), [G1] $941,936. Sire of 10 crops",
    second: "VALID VICTRESS",
    third: "Grecian Victory",
    foal: "Truge (f. by Dialed In)",
  },
  [ANONYMITY]: {
    key: "anonymity",
    name: "Anonymity",
    year: 2014,
    page: anonymity,
    sire: "By TAPIT (2001), [G1] $557,300. Leading sire 3 times",
    second: "THINKIN'STRAIT",
    third: "TESCUDERA",
    foal: "HANSEN",
  },
  [PANTHER]: {
    key: "panther",
    name: "Panther Island",
    year: 2019,
    page: panther,
    sire: "By SPEIGHTSTOWN (1998), $1,258,256, champion, Breeders' Cup Sprint [G1]",
    second: "DEPUTY CURES BLUES",
    third: "MAY TIME",
    foal: "PANTHER ISLAND",
  },
} as const;

function horse(id: string, name: string, year: number) {
  return {
    id, ownerId: ME, name, breed: "Thoroughbred", sex: "mare", foaledYear: year,
    color: "Bay", sire: "Sire", dam: "Dam", status: "breeding", trainer: "", location: "Kentucky",
    description: "", owned: false, registryDocumented: false, mine: false, role: "visitor", visibility: "members",
    coverImageId: "", stats: null, images: [], records: [],
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: false },
  };
}

async function install(page: Page, flag: unknown, pages: Record<string, unknown>) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { catalogLookup: false, catalogAnyHorse: true, catalogPaywall: false, FEATURE_CATALOG_SIRE_DAM_BLOCKS: flag } });
    }
    if (path === "/api/community/horses/update-check") return route.fulfill({ json: { horse: horse("update-check", "Truge", 2014) } });
    for (const [id, book] of Object.entries(books)) {
      if (path === `/api/community/horses/${id}`) return route.fulfill({ json: { horse: horse(id, book.name, book.year) } });
    }
    const block = path.match(/^\/api\/catalog\/by-horse\/([^/]+)$/);
    if (block) {
      const built = pages[decodeURIComponent(block[1])];
      if (!built) return route.fulfill({ status: 404, json: { error: "No catalog block is on file for that sire and dam." } });
      return route.fulfill({ json: built });
    }
    if (path.endsWith("/posts") || path.includes("/catalog-pages") || path.includes("/sales-history")) {
      return route.fulfill({ json: path.includes("catalog-pages") ? { pages: [], suggested: [] } : path.includes("sales") ? { rows: [] } : { posts: [], next: null } });
    }
    return route.fulfill({ json: {} });
  });
}

test("a boolean flag does not open a sire and dam block", async ({ page }) => {
  let calls = 0;
  await install(page, true, { [TRUGE]: truge });
  page.on("request", (request) => {
    if (request.url().includes("/api/catalog/by-horse/")) calls += 1;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${TRUGE}`);
  await expect(page.getByRole("heading", { name: "Truge", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  expect(calls).toBe(0);
  await expect(page.locator(".sc-block-card")).toHaveCount(0);
});

test("printed sheets keep the book and put Stayblz labels above it", async ({ page }) => {
  test.setTimeout(240_000);
  const updatePage = structuredClone(truge);
  updatePage.sections.push({
    id: "produce",
    label: "Produce record",
    text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.",
    lines: [{ text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.", caps: false, kind: "lead", spans: [{ text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.", bold: false }] }],
    source: truge.header.source,
  });
  await install(page, "on", {
    [TRUGE]: truge,
    [ANONYMITY]: anonymity,
    [PANTHER]: panther,
    "update-check": updatePage,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/community/horses/update-check");
  await page.locator(".sc-block-card").getByRole("link", { name: "Open catalog page" }).click();
  const updated = page.locator(".sc-built");
  const firstDam = updated.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: "1st dam" }) });
  await expect(firstDam.getByText("Update · Dec 8, 2026: 1st dam has a '25 TACITUS.")).toBeVisible();
  await expect(updated.getByRole("heading", { name: "2nd dam" })).toBeVisible();
  await expect(updated.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: "2nd dam" }) }).getByText(/Update ·/)).toHaveCount(0);

  for (const id of [TRUGE, ANONYMITY, PANTHER] as const) {
    const book = books[id];
    for (const width of [390, 768, 1280, 1440] as const) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await page.goto(`/community/horses/${id}`);
      const card = page.locator(".sc-block-card");
      await expect(card.getByText("Found", { exact: true })).toBeVisible();
      await expect(card.getByText("Updated Dec 14, 2026")).toBeVisible();
      await expect(card.getByRole("link", { name: "Source", exact: true })).toHaveText("Source");
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${ART}/catalog-block-${book.key}-${width}.png` });
      await card.getByRole("link", { name: "Open catalog page" }).click();
      const sheet = page.locator(".sc-built");
      const paper = sheet.locator(".sc-paper");
      await expect(sheet.locator(".sc-sheet-meta")).toContainText("Found");
      await expect(sheet.locator(".sc-sheet-meta")).toContainText("Updated Dec 14, 2026");
      await expect(paper.getByText("Found", { exact: true })).toHaveCount(0);
      await expect(paper.getByText(/Updated Dec/)).toHaveCount(0);
      await expect(paper.getByRole("heading", { name: "Sources" })).toHaveCount(0);
      await expect(paper.locator("sup")).toHaveCount(0);
      await expect(paper.locator(".sc-provenance").getByRole("link", { name: "Source", exact: true })).toBeVisible();
      const sire = paper.locator(".sc-black", { hasText: book.sire });
      await expect(sire).toBeVisible();
      await expect(sire).toHaveAttribute("data-bold", "true");
      const headings = paper.getByRole("heading", { name: /dam$/ });
      await expect(headings.nth(0)).toHaveText("1st dam");
      await expect(headings.nth(1)).toHaveText("2nd dam");
      await expect(headings.nth(2)).toHaveText("3rd dam");
      await expect(paper.getByText(book.second, { exact: false }).first()).toBeVisible();
      await expect(paper.getByText(book.third, { exact: false }).first()).toBeVisible();
      const foal = paper.locator(".sc-foal", { hasText: book.foal });
      await expect(foal).toBeVisible();
      const title = paper.locator("h1");
      await expect(title).toHaveCSS("color", "rgb(17, 17, 17)");
      await expect(title).toHaveCSS("opacity", "1");
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${ART}/catalog-sheet-${book.key}-${width}.png`, fullPage: true });
    }
  }
});
