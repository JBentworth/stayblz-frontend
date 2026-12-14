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
  },
  {
    id: "a56d1be8-f715-4816-bc76-c51353bcaa07",
    key: "truge",
    heading: "Truge",
    sales: ["December Digital Sale 2026", "Hip 616", "$4,000", "In foal to Rock Your World", "Greenfield Farms, Agent III"],
    cross: /Dialed In × Reggae Queen/i,
    hideSides: true,
  },
  {
    id: "bf10bea2-c024-473d-b9b4-06718946f383",
    key: "panther",
    heading: /Speightstown/,
    sales: ["Kentucky October Yearlings", "Hip 98", "The Gulfstream Sale", "Hip 124"],
    cross: null,
    hideSides: false,
  },
] as const;

async function live(path: string): Promise<unknown> {
  const response = await fetch(`${API}${path}`);
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  return response.json();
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
    pages[horse.id] = await live(`/api/catalog-hips/${horse.id}/page`);
    hips[horse.id] = await live(`/api/catalog-hips/${horse.id}`);
  }
  const urlIds = await install(page, pages, hips);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open search" }).click();
  await expect(page.getByRole("combobox", { name: "Search members, horses and racing records" })).toBeVisible();
  const searchBox = await page.getByRole("button", { name: "Close search" }).boundingBox();
  expect(searchBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(searchBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  for (const horse of HORSES) {
    for (const width of [390, 1280] as const) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/auction/catalog/hip/${horse.id}`);
      const sheet = page.locator(".sc-built");
      await expect(sheet.getByRole("heading", { name: horse.heading }).first()).toBeVisible();
      await expect(sheet.getByRole("heading", { name: "Sales history" })).toBeVisible();
      for (const line of horse.sales) await expect(sheet.getByText(line, { exact: false }).first()).toBeVisible();
      await expect(sheet.getByRole("link", { name: "Source" }).first()).toBeVisible();
      if (horse.hideSides) {
        await expect(sheet.getByText("Sire side")).toHaveCount(0);
        await expect(sheet.getByText("Dam side")).toHaveCount(0);
        await expect(sheet.getByText("—", { exact: true })).toHaveCount(0);
        if (horse.cross) await expect(sheet.getByText(horse.cross).first()).toBeVisible();
      } else {
        await expect(sheet.getByText("Speightstown").first()).toBeVisible();
        await expect(sheet.getByText("Holiday Blues").first()).toBeVisible();
      }
      await page.screenshot({ path: `${ART}/catalog-prod-${horse.key}-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
  expect(urlIds).toEqual([]);
});
