import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const ART = "/opt/cursor/artifacts";
const panther = JSON.parse(readFileSync("tests/fixtures/panther-built.json", "utf8"));
const sibling = JSON.parse(readFileSync("tests/fixtures/strut-on-louie-sibling.json", "utf8"));

async function install(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogSireDamBlocks: true, qhCatalogs: false } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/catalog/recent") return route.fulfill({ json: { recent: [] } });
    if (path === "/api/search/catalog") return route.fulfill({ json: { q: url.searchParams.get("q"), results: [], suggestions: [], resolveStatus: "ready" } });
    if (path === "/api/catalog/built") {
      const name = url.searchParams.get("name") ?? "";
      if (/^panther island$/i.test(name)) return route.fulfill({ json: { built: { ...panther, confidence: "High", confidenceReason: "This horse's own catalog page." } } });
      if (/^strut on louie$/i.test(name)) return route.fulfill({ json: { built: sibling } });
      return route.fulfill({ status: 404, json: { error: "No sale catalog page is on file for this horse.", code: "catalog_not_on_file" } });
    }
    return route.fulfill({ json: {} });
  });
}

test("built catalog shows an own page, a sibling page, and a miss without outbound links", async ({ page }) => {
  test.setTimeout(180_000);
  await mkdir(ART, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await install(page, theme);
    for (const width of [390, 768, 1280, 1440] as const) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });

      await page.goto("/auction/catalog/built?name=Panther%20Island");
      const own = page.locator(".sc-built");
      await expect(own.getByRole("heading", { name: "Panther Island" })).toBeVisible();
      await expect(own.getByText("Verify this information at your own risk.")).toBeVisible();
      await expect(own.getByText(/Confidence /)).toHaveCount(0);
      await expect(page.getByText("Official catalogs")).toHaveCount(0);
      await page.screenshot({ path: `${ART}/catalog-own-panther-${theme}-${width}.png`, fullPage: true, animations: "disabled" });

      await page.goto("/auction/catalog/built?name=Strut%20On%20Louie");
      const rebuilt = page.locator(".sc-built");
      await expect(rebuilt.getByRole("heading", { name: "Strut On Louie" })).toBeVisible();
      await expect(rebuilt.getByText(/same dam Holiday Blues/).first()).toBeVisible();
      await expect(rebuilt.getByText(/same sire Street Sense/).first()).toBeVisible();
      await expect(rebuilt.getByText("Confidence Medium. Built from a sibling's catalog page.")).toBeVisible();
      await expect(rebuilt.getByText("Verify this information at your own risk.")).toBeVisible();
      await expect(rebuilt.getByText(/HOLIDAY BLUES, by Ghostzapper/)).toBeVisible();
      await expect(rebuilt.getByText(/This page is for Strut On Louie/).first()).toBeVisible();
      await expect(rebuilt.getByText(/Anonymity added/)).toHaveCount(0);
      await page.screenshot({ path: `${ART}/catalog-sibling-${theme}-${width}.png`, fullPage: true, animations: "disabled" });

      await page.goto("/auction/catalog/built?name=Iconik");
      await expect(page.getByText("Stayblz could not build this catalog page.")).toBeVisible();
      await expect(page.getByText("Official catalogs")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Fasig-Tipton" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Keeneland" })).toHaveCount(0);
      await page.screenshot({ path: `${ART}/catalog-miss-iconik-${theme}-${width}.png`, fullPage: true, animations: "disabled" });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${theme} ${width}`).toBeLessThanOrEqual(1);
    }
  }
});
