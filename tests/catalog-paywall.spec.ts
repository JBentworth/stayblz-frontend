import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HIP = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const built = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));

async function mock(page: Page, mode: "paywall" | "owner" | "error" | "signed-out") {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    if (mode !== "signed-out") localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      if (mode === "signed-out") return json({ error: "Sign in" }, 401);
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, catalogPaywall: true });
    if (path === "/api/catalog/built") {
      if (mode === "owner" && url.searchParams.get("horseId")) return json({ built });
      if (mode === "error") return json({ error: "The catalog service is unavailable." }, 503);
      return json({ error: "Open this catalog page from its sale.", code: "catalog_paywall" }, 403);
    }
    if (path === "/api/search/catalog") {
      return json({
        results: [{
          displayName: "Anonymity",
          hip: "659",
          sale: "Fasig-Tipton December Digital 2026",
          sire: "Tapit",
          dam: "Stormy Sunday",
          hipIndexId: HIP,
          priceCents: 500,
          currency: "USD",
          source: "index",
        }],
        suggestions: [],
        resolveStatus: "ready",
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("a catalog paywall shows an unlock card, not a failed open", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, "paywall");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday&year=2014");
    await expect(page.getByRole("heading", { name: "Anonymity" })).toBeVisible();
    await expect(page.getByText("Fasig-Tipton December Digital 2026")).toBeVisible();
    await expect(page.getByText("Hip 659")).toBeVisible();
    await expect(page.getByRole("link", { name: /Unlock/ })).toBeVisible();
    await expect(page.getByText("didn't open")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `paywall ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/catalog-paywall-${width}.png` });
  }
});

test("a signed-out visitor is asked to sign in", async ({ page }) => {
  await mock(page, "signed-out");
  await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("didn't open")).toHaveCount(0);
});

test("the horse owner opens the catalog page without a paywall", async ({ page }) => {
  await mock(page, "owner");
  await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday&horseId=22222222-2222-4222-8222-222222222222");
  await expect(page.locator(".sc-facts").getByRole("heading", { name: "Anonymity" })).toBeVisible();
  await expect(page.getByText("didn't open")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Unlock/ })).toHaveCount(0);
});

test("a real catalog error keeps Try again", async ({ page }) => {
  await mock(page, "error");
  await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy%20Sunday");
  await expect(page.getByRole("heading", { name: "This catalog page didn't open" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
