import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";

const sheet = {
  identity: "exact",
  note: "",
  title: "Anonymity",
  status: "ok",
  emphasisKnown: true,
  header: {
    name: "Anonymity",
    sex: "mare",
    color: "Chestnut",
    foaled: "2014",
    state: "",
    breed: "TB",
    sire: "Tapit",
    dam: "Stormy Sunday",
    source: { sourceUrl: "https://example.test/a.pdf", fetchedAt: "2026-12-09T00:00:00.000Z", from: "Anonymity", date: "2026-12-09" },
  },
  bracket: [],
  sections: [],
  sectionSources: [],
  sales: [],
};

test("a failed features check is a retry, and several search hits name the breed", async ({ page }) => {
  let opened = false;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const params = new URL(route.request().url()).searchParams;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      if (!opened) return route.fulfill({ status: 500, json: { error: "features down" } });
      return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, qhCatalogs: false } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/catalog/recent") return route.fulfill({ json: { recent: [] } });
    if (path === "/api/search/catalog") {
      return route.fulfill({
        json: {
          q: params.get("q") ?? "",
          resolveStatus: "ready",
          suggestions: [],
          results: [
            { catalogPageId: "tb-hip", displayName: "Shared Name", hip: "1", sale: "Keeneland", sire: "Tapit", dam: "Stormy Sunday", foalingYear: 2014, breed: "TB", source: "index", matchReason: "name", identity: "exact" },
            { catalogPageId: "qh-hip", displayName: "Shared Name", hip: "2", sale: "Heritage Place", sire: "Dash For Cash", dam: "Easy Date", foalingYear: 2018, breed: "QH", source: "index", matchReason: "name", identity: "exact" },
          ],
        },
      });
    }
    if (path.endsWith("/page")) return route.fulfill({ json: { state: "page", page: sheet, charged: false } });
    if (path.startsWith("/api/catalog-hips/")) return route.fulfill({ json: { id: "tb-hip", hip: "659", purchased: true } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/auction/catalog/hip/tb-hip");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("isn't available on this account yet")).toHaveCount(0);
  opened = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Anonymity", exact: true })).toBeVisible();

  await page.goto("/auction/catalog/built");
  await page.getByLabel("Horse, sire, or dam").fill("Shared Name");
  await page.locator(".sc-home-search").getByRole("button", { name: "Search", exact: true }).click();
  const chooser = page.locator(".sc-choose");
  await expect(chooser.getByRole("heading", { name: "Pick the right horse" })).toBeVisible();
  await expect(chooser.getByText("Thoroughbred")).toBeVisible();
  await expect(chooser.getByText("Quarter Horse")).toBeVisible();
  await expect(chooser.getByText("Tapit × Stormy Sunday")).toBeVisible();
  await expect(chooser.getByText("Dash For Cash × Easy Date")).toBeVisible();
});
