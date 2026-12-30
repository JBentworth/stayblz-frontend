import { expect, test } from "@playwright/test";

const HIP = "black-type-hip";
const ME = "11111111-1111-4111-8111-111111111111";

const built = {
  identity: "exact",
  note: "",
  title: "Anonymity",
  header: {
    name: "Anonymity",
    sex: "mare",
    color: "Chestnut",
    foaled: "2014",
    state: "",
    source: { sourceUrl: "https://example.test/catalog", fetchedAt: "2026-12-14T00:00:00.000Z", from: "Anonymity", citation: "Test catalog" },
  },
  bracket: [],
  sections: [
    { id: "dam-1", label: "1st dam", text: "HANSEN (c. by Tapit). GRECIAN LIGHT.", source: { sourceUrl: "https://example.test/catalog", fetchedAt: "", from: "Anonymity", citation: "Test catalog" } },
  ],
  sectionSources: [],
  sales: [{ sale: "Test sale", hip: "1", date: "", price: "", buyer: "", consignor: "", inFoalTo: "", sourceUrl: "https://example.test/catalog", fetchedAt: "" }],
  status: "ok",
  officialCatalogUrl: "https://example.test/catalog",
};

test("a catalog page shows the recorded names as facts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === `/api/catalog-hips/${HIP}`) return route.fulfill({ json: { id: HIP, hip: "1", title: "Anonymity", sire: "Tapit", dam: "Stormy Sunday" } });
    if (path === `/api/catalog-hips/${HIP}/page`) return route.fulfill({ json: { state: "page", page: built } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  const sheet = page.locator(".sc-facts");
  await expect(sheet.getByRole("heading", { name: "Anonymity" })).toBeVisible();
  await expect(sheet.getByText("HANSEN (c. by Tapit). GRECIAN LIGHT.")).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Official catalog" }).first()).toBeVisible();
  await expect(sheet.locator(".sc-paper")).toHaveCount(0);
});
