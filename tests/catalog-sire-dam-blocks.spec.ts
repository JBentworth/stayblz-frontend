import { expect, test, type Page, type Route } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const TRUGE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const PANTHER = "bf10bea2-c024-473d-b9b4-06718946f383";
const ANONYMITY = "51d93f87-c92e-4fdb-a8d4-660b8410f2ad";
const ART = "/opt/cursor/artifacts";
const SOURCE = "https://example.test/catalog/truge";

function pageFor(name: string, identity: "exact" | "suggested") {
  return {
    identity,
    note: identity === "exact" ? "" : "Suggested match · Not verified",
    title: name,
    header: {
      name,
      sex: "mare",
      color: "Bay",
      foaled: "2020",
      state: "",
      sire: "Tacitus",
      dam: "Grecian Song",
      source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
    },
    bracket: [],
    sections: [
      {
        id: "sire",
        label: "Sire",
        text: "TACITUS (2016).",
        lines: [{ text: "TACITUS (2016).", caps: false, kind: "lead", spans: [{ text: "TACITUS (2016).", bold: true }] }],
        source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
      },
      {
        id: "dam-1",
        label: "1st dam",
        text: "GRECIAN SONG, by Songandaprayer.",
        lines: [
          { text: "GRECIAN SONG, by Songandaprayer.", caps: false, kind: "lead", spans: [{ text: "GRECIAN SONG", bold: true }, { text: ", by Songandaprayer.", bold: false }] },
          { text: "TRUGE (f. by Tacitus).", caps: false, kind: "entry", spans: [{ text: "TRUGE", bold: true }, { text: " (f. by Tacitus).", bold: false }] },
        ],
        source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
      },
      {
        id: "produce",
        label: "Produce record",
        text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.",
        lines: [{ text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.", caps: false, kind: "lead" }],
        source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
      },
      {
        id: "dam-3",
        label: "3rd dam",
        text: "GRECIAN VICTORY, by Lyphard.",
        lines: [{ text: "GRECIAN VICTORY, by Lyphard.", caps: false, kind: "lead", spans: [{ text: "GRECIAN VICTORY", bold: true }, { text: ", by Lyphard.", bold: false }] }],
        source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
      },
      {
        id: "dam-9",
        label: "5th dam",
        text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.",
        lines: [{ text: "Update · Dec 8, 2026: 1st dam has a '25 TACITUS.", caps: false, kind: "lead" }],
        source: { sourceUrl: SOURCE, fetchedAt: "2026-12-08T00:00:00.000Z", from: name },
      },
    ],
    sectionSources: [],
    sales: [],
  };
}

function horse(id: string, name: string, year: number) {
  return {
    id, ownerId: ME, name, breed: "Thoroughbred", sex: "mare", foaledYear: year,
    color: "Bay", sire: "Tacitus", dam: "Grecian Song", status: "breeding", trainer: "", location: "Kentucky",
    description: "", owned: false, registryDocumented: false, mine: false, role: "visitor", visibility: "members",
    coverImageId: "", stats: null, images: [], records: [],
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: false },
  };
}

async function install(page: Page, flag: unknown, pages: Record<string, ReturnType<typeof pageFor> | null>) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { catalogLookup: false, catalogAnyHorse: true, catalogPaywall: false, FEATURE_CATALOG_SIRE_DAM_BLOCKS: flag } });
    }
    if (path === `/api/community/horses/${TRUGE}`) return route.fulfill({ json: { horse: horse(TRUGE, "Truge", 2020) } });
    if (path === `/api/community/horses/${PANTHER}`) return route.fulfill({ json: { horse: horse(PANTHER, "Panther Island", 2019) } });
    if (path === `/api/community/horses/${ANONYMITY}`) return route.fulfill({ json: { horse: horse(ANONYMITY, "Anonymity", 2014) } });
    const block = path.match(/^\/api\/catalog\/by-horse\/([^/]+)$/);
    if (block) {
      const built = pages[decodeURIComponent(block[1])] ?? null;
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
  await install(page, true, { [TRUGE]: pageFor("Truge", "exact") });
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

test("sire and dam blocks label Found and Suggested and keep sale updates off the dam list", async ({ page }) => {
  test.setTimeout(180_000);
  const pages = {
    [TRUGE]: pageFor("Truge", "exact"),
    [PANTHER]: pageFor("Panther Island", "exact"),
    [ANONYMITY]: pageFor("Anonymity", "suggested"),
    "a56d1be8-f715-4816-bc76-c51353bcaa07": pageFor("Truge", "exact"),
  };
  await install(page, "on", pages);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${ANONYMITY}`);
  const suggested = page.locator(".sc-block-card");
  await expect(suggested.getByText("Suggested", { exact: true })).toBeVisible();
  await expect(suggested.getByText("Found", { exact: true })).toHaveCount(0);
  await expect(page.locator(".sc-block-card .sc-source-link")).toHaveText("Source");

  for (const [id, name, label] of [
    [PANTHER, "Panther Island", "panther"],
    [TRUGE, "Truge", "truge"],
  ] as const) {
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await page.goto(`/community/horses/${id}`);
      const card = page.locator(".sc-block-card");
      await expect(card.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(card.getByText("Found", { exact: true })).toBeVisible();
      await expect(card.getByText("Updated Dec 8, 2026")).toBeVisible();
      const open = card.getByRole("link", { name: "Open catalog page" });
      const source = card.getByRole("link", { name: "Source", exact: true });
      await expect(open).toBeVisible();
      await expect(source).toHaveAttribute("href", SOURCE);
      const openBox = await open.boundingBox();
      const sourceBox = await source.boundingBox();
      expect(Math.round(openBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
      expect(Math.round(sourceBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
      await card.scrollIntoViewIfNeeded();
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(extra).toBeLessThanOrEqual(1);
      if (name === "Truge") await page.screenshot({ path: `${ART}/catalog-block-truge-${width}.png` });
      else if (width === 390) await page.screenshot({ path: `${ART}/catalog-block-${label}-390.png` });
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${TRUGE}`);
  await page.locator(".sc-block-card").getByRole("link", { name: "Open catalog page" }).click();
  const sheet = page.locator(".sc-built");
  await expect(sheet.getByText("Found", { exact: true })).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "3rd dam" })).toBeVisible();
  await expect(sheet.getByText("GRECIAN VICTORY", { exact: false }).first()).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "5th dam" })).toHaveCount(0);
  const firstDam = sheet.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: "1st dam" }) });
  await expect(firstDam.getByText(/Update · Dec 8, 2026/)).toBeVisible();
  const thirdDam = sheet.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: "3rd dam" }) });
  await expect(thirdDam.getByText(/Update ·/)).toHaveCount(0);
  await expect(sheet.locator(".sc-fresh").first()).toHaveText("Updated Dec 8, 2026");
  const sireBold = sheet.locator(".sc-black", { hasText: "TACITUS (2016)." });
  await expect(sireBold).toHaveAttribute("data-bold", "true");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await sheet.scrollIntoViewIfNeeded();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `sheet ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/catalog-sheet-truge-${width}.png` });
  }
});
