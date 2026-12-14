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
    {
      id: "dam-1",
      label: "1st dam",
      text: "HANSEN (c. by Tapit).",
      lines: [{
        text: "HANSEN (c. by Tapit).",
        caps: true,
        kind: "entry",
        spans: [
          { text: "HANSEN", bold: true },
          { text: " (c. by Tapit).", bold: false },
        ],
      }],
      source: { sourceUrl: "https://example.test/catalog", fetchedAt: "2026-12-14T00:00:00.000Z", from: "Anonymity" },
    },
    {
      id: "dam-2",
      label: "2nd dam",
      text: "GRECIAN VICTORY won.",
      lines: [{ text: "GRECIAN VICTORY won.", caps: false, kind: "lead" }],
      source: { sourceUrl: "https://example.test/catalog", fetchedAt: "2026-12-14T00:00:00.000Z", from: "Anonymity" },
    },
  ],
  dams: [{
    label: "2nd dam",
    paragraphs: [{ indentLevel: 0, runs: [{ text: "GRECIAN", bold: true }, { text: " VICTORY won.", bold: false }] }],
  }],
  sectionSources: [],
  sales: [],
};

test("a bold catalog span stays black type", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === `/api/catalog-hips/${HIP}`) {
      return route.fulfill({ json: { id: HIP, hipIndexId: HIP, purchased: true, sire: "Tapit", dam: "Stormy Sunday" } });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) return route.fulfill({ json: { state: "page", page: built } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  const sheet = page.locator(".sc-built");
  const hansen = sheet.locator(".sc-black", { hasText: "HANSEN" });
  const roman = sheet.locator(".sc-roman", { hasText: "(c. by Tapit)" });
  await expect(hansen).toBeVisible();
  await expect(hansen).toHaveAttribute("data-bold", "true");
  const weights = await hansen.evaluate((bold) => {
    const plain = bold.parentElement?.querySelector(".sc-roman");
    return {
      bold: Number(getComputedStyle(bold).fontWeight),
      plain: plain ? Number(getComputedStyle(plain).fontWeight) : 0,
      parent: Number(getComputedStyle(bold.parentElement!).fontWeight),
    };
  });
  expect(weights.bold).toBeGreaterThanOrEqual(800);
  expect(weights.plain).toBeLessThan(weights.bold);
  expect(weights.parent).toBeLessThan(weights.bold);
  await expect(roman).toHaveAttribute("data-bold", "false");

  const grecian = sheet.locator(".sc-black", { hasText: "GRECIAN" });
  await expect(grecian).toBeVisible();
  await expect(grecian).toHaveAttribute("data-bold", "true");
  const damWeight = await grecian.evaluate((bold) => Number(getComputedStyle(bold).fontWeight));
  expect(damWeight).toBeGreaterThanOrEqual(800);
});
