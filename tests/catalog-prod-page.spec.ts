import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const ART = "/opt/cursor/artifacts";
const API = "https://api.stayblz-app.com";
const HORSES = [
  {
    id: "51d93f87-c92e-4fdb-a8d4-660b8410f2ad",
    key: "anonymity",
    heading: "Anonymity",
    sales: ["December Digital Sale 2026", "Hip 659", "$11,000", "J Bentworth", "Runnymede Farm LLC, Agent"],
    cross: /Tapit × Stormy Sunday/,
    hideSides: true,
    sheetRequired: true,
  },
  {
    id: "a56d1be8-f715-4816-bc76-c51353bcaa07",
    key: "truge",
    heading: "Truge",
    sales: ["December Digital Sale 2026", "Hip 616", "$4,000", "Greenfield Farms, Agent III"],
    cross: /Dialed In × Reggae Queen/i,
    hideSides: true,
    sheetRequired: true,
  },
  {
    id: "bf10bea2-c024-473d-b9b4-06718946f383",
    key: "panther",
    heading: /Panther Island|Speightstown/,
    sales: ["Kentucky October Yearlings", "Hip 98"],
    cross: null,
    hideSides: false,
    sheetRequired: false,
  },
] as const;

function liveState(body: unknown): string {
  return String((body as { state?: string } | null)?.state || "").toLowerCase();
}

function hipFacts(body: unknown): { title: string; hip: string; saleName: string; sire: string; dam: string; year: string } {
  const bag = (body ?? {}) as {
    title?: string;
    hip?: string;
    saleName?: string;
    sire?: string;
    dam?: string;
    year?: string | number;
    header?: { name?: string };
  };
  return {
    title: String(bag.title || bag.header?.name || "").trim(),
    hip: String(bag.hip || "").trim(),
    saleName: String(bag.saleName || "").trim(),
    sire: String(bag.sire || "").trim(),
    dam: String(bag.dam || "").trim(),
    year: bag.year == null ? "" : String(bag.year).trim(),
  };
}

async function live(path: string): Promise<unknown | null> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(8000) });
      if (response.status === 404) return null;
      if (response.status >= 500 && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        continue;
      }
      if (!response.ok) throw new Error(`${path} ${response.status}`);
      return response.json();
    } catch (error) {
      lastError = error;
      if (error instanceof Error && /timeout|aborted|fetch|network/i.test(`${error.name} ${error.message}`)) {
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
          continue;
        }
        return null;
      }
      throw error;
    }
  }
  if (lastError) throw lastError;
  throw new Error(`${path} 503`);
}

async function install(page: Page, pages: Record<string, unknown>, hips: Record<string, unknown>) {
  const urlIds: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("/api/catalog-hips/") && /https?%3A|fasigtipton|\.pdf/i.test(url)) urlIds.push(url);
  });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: false, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path.startsWith("/api/catalog-hips/") && path.endsWith("/page")) {
      const id = decodeURIComponent(path.slice("/api/catalog-hips/".length, -"/page".length));
      const body = pages[id];
      return route.fulfill(body ? { json: body } : { status: 404, json: { error: "Not a catalog id." } });
    }
    if (path.startsWith("/api/catalog-hips/")) {
      const id = decodeURIComponent(path.slice("/api/catalog-hips/".length));
      const body = hips[id];
      return route.fulfill(body ? { json: body } : { status: 404, json: { error: "Not a catalog id." } });
    }
    return route.fulfill({ json: {} });
  });
  return urlIds;
}

test("live catalog pages render the generated sheet, sales history, and the phone search button", async ({ page }) => {
  test.setTimeout(180_000);
  const pages: Record<string, unknown> = {};
  const hips: Record<string, unknown> = {};
  for (const horse of HORSES) {
    const pageBody = await live(`/api/catalog-hips/${horse.id}/page`);
    const hipBody = await live(`/api/catalog-hips/${horse.id}`);
    if (!pageBody || !hipBody) {
      test.skip(true, "The live catalog page is off (404).");
      return;
    }
    pages[horse.id] = pageBody;
    hips[horse.id] = hipBody;
    if (horse.sheetRequired && liveState(pageBody) !== "page") {
      throw new Error(`${horse.key} live catalog page is ${liveState(pageBody) || "missing"}; expected a generated sheet.`);
    }
  }
  const urlIds = await install(page, pages, hips);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const search = page.locator("#header-search");
  await expect(search).toBeVisible();
  const top = await search.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { width: box.width, height: box.height, hit: hit === button || button.contains(hit) };
  });
  expect(top.width).toBeGreaterThanOrEqual(44);
  expect(top.height).toBeGreaterThanOrEqual(44);
  expect(top.hit).toBe(true);
  await page.click("#header-search");
  await expect(search).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("combobox", { name: "Search members, horses and racing records" })).toBeVisible();

  for (const horse of HORSES) {
    for (const width of [390, 1280] as const) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/auction/catalog/hip/${horse.id}`);
      const stored = pages[horse.id] as { state?: string; page?: { status?: string }; status?: string };
      if (liveState(stored) === "unavailable") {
        const facts = hipFacts(hips[horse.id]);
        await expect(page.locator(".sc-facts")).toHaveCount(0);
        await expect(page.getByRole("heading", { name: facts.title || horse.heading }).first()).toBeVisible();
        if (facts.hip) await expect(page.getByText(`Hip ${facts.hip}`, { exact: false }).first()).toBeVisible();
        if (facts.saleName) await expect(page.getByText(facts.saleName, { exact: false }).first()).toBeVisible();
        if (facts.sire && facts.dam) await expect(page.getByText(`${facts.sire} x ${facts.dam}`, { exact: false }).first()).toBeVisible();
        if (facts.year) await expect(page.getByText(facts.year, { exact: false }).first()).toBeVisible();
        await expect(page.getByRole("heading", { name: "Sales history" })).toHaveCount(0);
        await expect(page.getByText("didn't open")).toHaveCount(0);
        await expect(page.getByRole("link", { name: "All auctions" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(1);
        if (width === 390) {
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow).toBeLessThanOrEqual(1);
        }
        await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
        continue;
      }
      const sheet = page.locator(".sc-facts");
      await expect(sheet.getByRole("heading", { name: horse.heading }).first()).toBeVisible();
      if ((stored.page?.status || stored.status) === "blocked") {
        await expect(sheet).toHaveAttribute("data-status", "blocked");
        await expect(sheet.getByRole("heading", { name: "This page can't be shown accurately" })).toBeVisible();
        await expect(sheet.locator(".sc-ped, .sc-stack, .sc-facts-sales")).toHaveCount(0);
        await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
        continue;
      }
      await expect(sheet.getByText("Sale", { exact: true }).first()).toBeVisible();
      for (const line of horse.sales) await expect(sheet.getByText(line, { exact: false }).first()).toBeVisible();
      await expect(sheet.getByRole("link", { name: "Official catalog" }).first()).toBeVisible();
      await expect(sheet.getByText("Sire side")).toHaveCount(0);
      await expect(sheet.getByText("Dam side")).toHaveCount(0);
      const pedigree = sheet.locator(".sc-ped, .sc-stack");
      if (horse.hideSides && await pedigree.count() === 0) {
        await expect(sheet.getByText("—", { exact: true })).toHaveCount(0);
        if (horse.cross) {
          const cross = String(horse.cross).replace(/^\//, "").replace(/\/[a-z]*$/, "").split("×").map((part) => part.replace(/\\/g, "").trim());
          for (const part of cross) await expect(sheet.getByText(part, { exact: false }).first()).toBeVisible();
        }
      } else if (!horse.hideSides) {
        await expect(sheet.getByText("Speightstown").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Holiday Blues").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("2019").first()).toBeVisible();
        await expect(sheet.getByText("2020-10-26")).toHaveCount(0);
        await expect(sheet.getByText("2021-03-31")).toHaveCount(0);
      }
      await expect(sheet.getByText("black type from all-caps names; no font weight in the file")).toHaveCount(0);
      const payload = pages[horse.id] as { note?: string; page?: { note?: string } };
      const pageNote = (payload.page?.note || payload.note || "").trim();
      if (pageNote) await expect(sheet.getByText(pageNote).first()).toBeVisible();
      const sourceText = await sheet.locator(".sc-source-credit").innerText();
      expect(sourceText).toContain("Source:");
      await expect(sheet.getByRole("link", { name: "Official catalog" }).first()).toBeVisible();
      if (horse.key === "truge") await expect(sheet.getByText(/GRECIAN VICTORY/i).first()).toBeVisible();
      if (width === 390) {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      }
      await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
  expect(urlIds).toEqual([]);
});
