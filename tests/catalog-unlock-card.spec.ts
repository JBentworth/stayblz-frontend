import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HIP = "a56d1be8-f715-4816-bc76-c51353bcaa07";

async function mock(page: Page, mode: "free" | "pay" | "fail") {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, catalogPaywall: true });
    if (path === `/api/catalog-hips/${HIP}`) {
      return json({
        id: HIP,
        hip: "616",
        sire: "Dialed In",
        dam: "Reggae Queen",
        saleName: "December Digital Sale 2026",
        year: 2014,
        title: "Truge",
        priceCents: 1500,
        cardFeeCents: 89,
        purchased: false,
      });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      if (mode === "free") {
        return json({
          state: "page",
          charged: false,
          blackTypeNote: "Black type not verified, see official catalog.",
          page: {
            id: HIP,
            hip: "616",
            title: "Truge",
            saleName: "December Digital Sale 2026",
            consignor: "Greenfield Farms, Agent III",
            officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
            sireParagraph: "By DIALED IN.",
            dams: [],
            pedigree: { subject: "Truge", sire: { name: "Dialed In" }, dam: { name: "Reggae Queen" } },
          },
        });
      }
      return json({
        state: "preview",
        preview: true,
        sale: "December Digital Sale 2026",
        hip: "616",
        sire: "Dialed In",
        dam: "Reggae Queen",
        priceCents: 1500,
        feeCents: 89,
        cardFeeCents: 89,
        totalCents: 1589,
      });
    }
    if (path === `/api/catalog-hips/${HIP}/unlock` && route.request().method() === "POST") {
      if (mode === "fail") return json({ error: "Checkout could not start. Try again in a moment." }, 503);
      if (mode === "free") return json({ state: "page", charged: false });
      return json({ clientSecret: "mock_cs_test", publishableKey: "", priceCents: 1500, currency: "usd", cardFeeCents: 89 });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("with the paywall off, a catalog hip opens free with the official link", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false });
    if (path === `/api/catalog-hips/${HIP}`) {
      return json({
        id: HIP, hip: "616", sire: "Dialed In", dam: "Reggae Queen", saleName: "December Digital Sale 2026", year: 2014, title: "Truge",
        officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
      });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      return json({
        state: "page",
        charged: false,
        page: {
          id: HIP, hip: "616", title: "Truge", saleName: "December Digital Sale 2026",
          consignor: "Greenfield Farms, Agent III",
          officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
          sireParagraph: "By DIALED IN.", dams: [],
          pedigree: { subject: "Truge", sire: { name: "Dialed In" }, dam: { name: "Reggae Queen" } },
        },
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await expect(page.getByRole("heading", { name: "Truge" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Unlock|Buy/ })).toHaveCount(0);
  await expect(page.getByText("Buy this catalog page")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Official catalog|Source/ }).first()).toBeVisible();
});

test("a free catalog page opens without a purchase card", async ({ page }) => {
  await mock(page, "free");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await expect(page.getByRole("heading", { name: "Truge" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Unlock/ })).toHaveCount(0);
  await expect(page.getByText("could not start this unlock")).toHaveCount(0);
  await mkdir(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/catalog-unlock-free-390.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${ART}/catalog-unlock-free-1440.png`, fullPage: true });
});

test("a chargeable catalog page is a purchase, and checkout opens", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, "pay");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/auction/catalog/hip/${HIP}`);
    await expect(page.getByRole("heading", { name: "Buy this catalog page" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Unlock for $15" })).toBeVisible();
    await expect(page.getByText("Only charged if the page is found.")).toBeVisible();
    await expect(page.getByText("could not start this unlock")).toHaveCount(0);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `unlock card ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/catalog-unlock-after-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Unlock for $15" }).click();
  await expect(page.getByRole("dialog", { name: "Unlock catalog page" })).toBeVisible();
  const pay = page.getByRole("button", { name: "Pay $15.89" });
  await expect(pay).toBeVisible();
  await pay.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/catalog-unlock-checkout-390.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${ART}/catalog-unlock-checkout-1440.png` });
});

test("a checkout start failure is a notice with retry, not a dead end", async ({ page }) => {
  await mock(page, "fail");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await page.getByRole("button", { name: "Unlock for $15" }).click();
  await expect(page.getByText("Checkout could not start")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.locator(".form-error")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/catalog-unlock-retry-390.png` });
});
