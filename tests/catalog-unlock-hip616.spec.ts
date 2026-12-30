import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const HIP = "a56d1be8-f715-4816-bc76-c51353bcaa07";
const ME = "11111111-1111-4111-8111-111111111111";

const hip = {
  id: HIP,
  hip: "616",
  sire: "Dialed In",
  dam: "Reggae Queen",
  saleName: "December Digital Sale 2026",
  year: 2014,
  title: "Truge",
  officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
  purchased: false,
  priceCents: 1500,
  cardFeeCents: 89,
  currency: "USD",
};

const pageBody = {
  state: "page",
  charged: false,
  blackTypeNote: "Black type not verified, see official catalog.",
  page: {
    id: HIP,
    hip: "616",
    title: "Truge",
    saleName: "December Digital Sale 2026",
    saleDate: "December 2026",
    consignor: "Greenfield Farms, Agent III",
    officialCatalogUrl: hip.officialCatalogUrl,
    sireParagraph: "By DIALED IN.",
    dams: [],
    pedigree: {
      subject: "Truge",
      sire: { name: "Dialed In" },
      dam: { name: "Reggae Queen", year: "1997" },
    },
    status: "emphasis-unknown",
    chargeable: false,
  },
};

async function mock(page: Page, mode: "free" | "checkout") {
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
    if (path === `/api/catalog-hips/${HIP}`) return json(hip);
    if (path === `/api/catalog-hips/${HIP}/page`) {
      if (mode === "free") return json(pageBody);
      return json({
        state: "preview",
        preview: true,
        sale: hip.saleName,
        hip: "616",
        sire: hip.sire,
        dam: hip.dam,
        foalingYear: 2014,
        officialUrl: hip.officialCatalogUrl,
        priceCents: 1500,
        cardFeeCents: 89,
        feeCents: 89,
        totalCents: 1589,
      });
    }
    if (path === `/api/catalog-hips/${HIP}/unlock` && route.request().method() === "POST") {
      return json({
        state: "quote",
        clientSecret: "mock_cs_test",
        publishableKey: "",
        priceCents: 1500,
        cardFeeCents: 89,
        currency: "USD",
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("hip 616 opens free when black type is unverified", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, "free");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/auction/catalog/hip/${HIP}`);
    await expect(page.getByRole("heading", { name: "Truge" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Unlock catalog page/ })).toHaveCount(0);
    await expect(page.getByText("Stayblz could not start this unlock.")).toHaveCount(0);
    await page.screenshot({ path: `${ART}/hip616-free-${width}.png`, fullPage: true });
  }
});

test("a chargeable hip reaches the unlock checkout sheet", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, "checkout");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/auction/catalog/hip/${HIP}`);
    await expect(page.getByRole("button", { name: "Unlock catalog page · $15" })).toBeVisible();
    await page.getByRole("button", { name: "Unlock catalog page · $15" }).click();
    const sheet = page.getByRole("dialog", { name: "Unlock catalog page" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("You're only charged if the page is found.")).toBeVisible();
    await expect(sheet.getByText("Card fee", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${ART}/hip616-checkout-${width}.png`, fullPage: true });
  }
});
