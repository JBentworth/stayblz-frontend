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
    sales: ["December Digital Sale 2026", "Hip 616", "$4,000", "In foal to Rock Your World", "Greenfield Farms, Agent III"],
    cross: /Dialed In × Reggae Queen/i,
    hideSides: true,
    sheetRequired: true,
  },
  {
    id: "bf10bea2-c024-473d-b9b4-06718946f383",
    key: "panther",
    heading: /Panther Island|Speightstown/,
    sales: ["Kentucky October Yearlings", "Hip 98", "The Gulfstream Sale", "Hip 124"],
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
  try {
    const response = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(8000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    return response.json();
  } catch (error) {
    if (error instanceof Error && /timeout|aborted|fetch|network/i.test(`${error.name} ${error.message}`)) return null;
    throw error;
  }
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
        await expect(page.locator(".sc-built")).toHaveCount(0);
        await expect(page.getByRole("heading", { name: facts.title || horse.heading }).first()).toBeVisible();
        if (facts.hip) await expect(page.getByText(`Hip ${facts.hip}`, { exact: false }).first()).toBeVisible();
        if (facts.saleName) await expect(page.getByText(facts.saleName, { exact: false }).first()).toBeVisible();
        if (facts.sire && facts.dam) await expect(page.getByText(`${facts.sire} x ${facts.dam}`, { exact: false }).first()).toBeVisible();
        if (facts.year) await expect(page.getByText(facts.year, { exact: false }).first()).toBeVisible();
        await expect(page.getByRole("heading", { name: "Sales history" })).toHaveCount(0);
        await expect(page.getByText("didn't open")).toHaveCount(0);
        await expect(page.getByRole("link", { name: "All auctions" })).toHaveAttribute("href", "/auctions");
        if (width === 390) {
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow).toBeLessThanOrEqual(1);
        }
        await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
        continue;
      }
      const sheet = page.locator(".sc-built");
      await expect(sheet.getByRole("heading", { name: horse.heading }).first()).toBeVisible();
      if ((stored.page?.status || stored.status) === "blocked") {
        await expect(sheet).toHaveAttribute("data-status", "blocked");
        await expect(sheet.getByRole("heading", { name: "This page can't be shown accurately" })).toBeVisible();
        await expect(sheet.locator(".sc-ped, .sc-stack, .sc-built-sales")).toHaveCount(0);
        await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
        continue;
      }
      await expect(sheet.getByRole("heading", { name: "Sales history" })).toBeVisible();
      for (const line of horse.sales) await expect(sheet.getByText(line, { exact: false }).first()).toBeVisible();
      await expect(sheet.getByRole("link", { name: "Source" })).toHaveCount(0);
      await expect(sheet.getByText("Sire side")).toHaveCount(0);
      await expect(sheet.getByText("Dam side")).toHaveCount(0);
      const pedigree = sheet.locator(".sc-ped, .sc-stack");
      if (horse.hideSides && await pedigree.count() === 0) {
        await expect(sheet.getByText("—", { exact: true })).toHaveCount(0);
        if (horse.cross) await expect(sheet.getByText(horse.cross).first()).toBeVisible();
      } else if (!horse.hideSides) {
        await expect(sheet.getByText("Speightstown").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Holiday Blues").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("March 13, 2019").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("2020-10-26")).toHaveCount(0);
        await expect(sheet.getByText("2021-03-31")).toHaveCount(0);
        await expect(sheet.getByText("Oct 26, 2020").first()).toBeVisible();
        await expect(sheet.getByText("Mar 31, 2021").first()).toBeVisible();
        await expect(sheet.getByText(/This horse's own catalog page · Kentucky October Yearlings Hip 98 · Oct 26, 2020/).first()).toBeVisible();
        await expect(sheet.getByText(/^Consignor\s*$/)).toHaveCount(0);
      }
      await expect(sheet.getByText("black type from all-caps names; no font weight in the file")).toHaveCount(0);
      const payload = pages[horse.id] as { note?: string; page?: { note?: string } };
      const pageNote = (payload.page?.note || payload.note || "").trim();
      const shownNote = pageNote.replace(/,?\s*see official catalog\.?/gi, ".").replace(/\.\./g, ".").trim();
      if (shownNote) await expect(sheet.getByText(shownNote).first()).toBeVisible();
      const sourceText = await sheet.locator(".sc-sources").innerText();
      expect(sourceText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      const sourceLinks = sheet.locator(".sc-sources a");
      const sourceCount = await sourceLinks.count();
      for (let index = 0; index < sourceCount; index += 1) {
        const link = sourceLinks.nth(index);
        const full = (await link.innerText()).replace(/\s+/g, " ").trim();
        expect(full.length).toBeGreaterThan(12);
        const box = await link.evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            clipped: node.scrollWidth > node.clientWidth + 2,
            ellipsis: style.textOverflow === "ellipsis",
            nowrap: style.whiteSpace === "nowrap",
          };
        });
        expect(box.clipped, full).toBe(false);
        expect(box.ellipsis, full).toBe(false);
        expect(box.nowrap, full).toBe(false);
      }
      if (horse.key === "truge") {
        const third = sheet.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: /^3rd dam/ }) });
        const thirdText = third.locator("p:not(.sc-section-prov)").first();
        await expect(thirdText).toHaveText(/GRECIAN VICTORY/i);
        await expect(thirdText).not.toHaveText(/^\s*3rd dam/i);
        const sireSource = sheet.locator("#catalog-sources li", { hasText: "Kentucky October Yearlings Hip 945" });
        await expect(sireSource).toHaveCount(1);
        const sireLabel = (await sireSource.innerText()).replace(/\s+/g, " ");
        expect(sireLabel.match(/Kentucky October Yearlings Hip 945/g)).toHaveLength(1);
        expect(sireLabel.match(/Oct 20, 2025/g)).toHaveLength(1);
      }
      if (horse.key === "anonymity") {
        const damSource = sheet.locator("#catalog-sources li", { hasText: "OBS March 2023 Hip 85" });
        await expect(damSource).toHaveCount(1);
        const damLabel = (await damSource.innerText()).replace(/\s+/g, " ").trim();
        expect(damLabel.startsWith("Into Mischief – Stormy Sunday, 2021 · maternal half sibling · OBS March 2023 Hip 85")).toBe(true);
        expect(damLabel).not.toMatch(/Mar 1, 2023/);
      }
      const dams = await sheet.locator(".sc-built-block h2").allTextContents();
      const damLabels = dams.filter((label) => /\ddam|dam$/i.test(label) || /^\d+(st|nd|rd|th) dam/i.test(label));
      const damNumbers = damLabels.map((label) => Number(/^(\d+)/.exec(label)?.[1] ?? "0"));
      expect(damNumbers).toEqual([...damNumbers].sort((a, b) => a - b));
      if (width === 390) {
        await expect(sheet.locator(".sc-stack")).toBeHidden();
        await expect(sheet.locator(".sc-ped")).toBeVisible();
        await expect(sheet.locator(".sc-ped-cue")).toBeHidden();
        const chart = await sheet.locator(".sc-ped").boundingBox();
        expect(chart?.width ?? 999).toBeLessThanOrEqual(390);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        const items = await sheet.locator(".sc-sources li").evaluateAll((nodes) => nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom };
        }));
        for (let index = 0; index < items.length - 1; index += 1) {
          expect(items[index].bottom).toBeLessThanOrEqual(items[index + 1].top + 1);
        }
        const paper = await sheet.locator(".sc-paper").boundingBox();
        const heading = await sheet.locator(".sc-sources h2").boundingBox();
        expect(heading && paper && heading.x).toBeGreaterThanOrEqual((paper?.x ?? 0) - 1);
        expect((heading?.x ?? 0) + (heading?.width ?? 0)).toBeLessThanOrEqual((paper?.x ?? 0) + (paper?.width ?? 0) + 1);
        const back = await page.locator(".gx-mobile-back").boundingBox();
        expect(back?.width ?? 0).toBeGreaterThanOrEqual(44);
        expect(back?.height ?? 0).toBeGreaterThanOrEqual(44);
        const sourceLine = await sheet.locator(".sc-sources li").first().boundingBox();
        expect(sourceLine && sourceLine.height).toBeGreaterThan(12);
        if (horse.key === "truge") {
          const mark = await sheet.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: /^3rd dam/ }) }).locator("p:not(.sc-section-prov)").first().evaluate((node) => {
            const sup = node.querySelector("sup");
            const range = document.createRange();
            range.selectNodeContents(node);
            if (sup) range.setEndBefore(sup);
            const text = range.getBoundingClientRect();
            const badge = sup?.getBoundingClientRect();
            return { textRight: text.right, markLeft: badge?.left ?? 0 };
          });
          expect(mark.markLeft).toBeGreaterThanOrEqual(mark.textRight - 2);
        }
      }
      await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
  expect(urlIds).toEqual([]);
});
