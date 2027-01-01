import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const HIP = "a1b2c3d4-e5f6-4789-a012-3456789abcde";

/** Production search returns the hip index id and an empty catalog page id. */
const omahaBeach = {
  catalogPageId: "",
  hipIndexId: HIP,
  source: "index",
  displayName: "Omaha Beach – Blenheim Palace filly, 2022",
  hip: "155",
  sale: "Kentucky October Yearlings",
  saleDate: "2023-10-23",
  sire: "Omaha Beach",
  dam: "Blenheim Palace",
  foalingYear: 2022,
  matchReason: "sire_dam",
  identity: "exact",
  officialCatalogUrl: "https://www.fasigtipton.com/catalogs/2023/1023/155.pdf",
};

test("an index hit with an empty catalog page id is kept and opens that hip", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const profile = {
      id: HORSE, ownerId: ME, name: "Omaha Beach", breed: "Thoroughbred", sex: "horse", foaledYear: 2016,
      color: "Bay", sire: "War Front", dam: "Charming", status: "racing", trainer: "", location: "Kentucky",
      description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
      coverImageId: "", stats: null, images: [], records: [],
      owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
    };
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: profile } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) {
      return route.fulfill({
        json: {
          pages: [],
          suggestions: [{
            hipIndexId: HIP,
            identity: "exact",
            status: "confirmed",
            name: omahaBeach.displayName,
            hip: omahaBeach.hip,
            sale: omahaBeach.sale,
            sire: omahaBeach.sire,
            dam: omahaBeach.dam,
            foalingYear: omahaBeach.foalingYear,
            officialUrl: omahaBeach.officialCatalogUrl,
          }],
        },
      });
    }
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") return route.fulfill({ json: { q: "Omaha Beach", results: [omahaBeach], suggestions: [] } });
    if (path === `/api/catalog-hips/${HIP}`) {
      return route.fulfill({
        json: { id: HIP, hipIndexId: HIP, sire: "Omaha Beach", dam: "Blenheim Palace", hip: "155", saleName: "Kentucky October Yearlings", year: "2022", officialCatalogUrl: omahaBeach.officialCatalogUrl },
      });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      return route.fulfill({
        json: {
          state: "page",
          page: {
            id: "page-155",
            hip: "155",
            title: "Dark Bay or Brown Filly",
            saleName: "Kentucky October Yearlings",
            sire: "Omaha Beach",
            dam: "Blenheim Palace",
            officialCatalogUrl: omahaBeach.officialCatalogUrl,
            pedigree: { subject: "Dark Bay/Br. Filly", sire: { name: "Omaha Beach" }, dam: { name: "Blenheim Palace" } },
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByText("No catalog page found yet")).toHaveCount(0);
  await expect(catalog.getByText("Hip 155")).toBeVisible();
  await expect(catalog.getByText("Omaha Beach x Blenheim Palace").first()).toBeVisible();
  const link = catalog.getByRole("link", { name: "Open catalog page" });
  await expect(link).toHaveAttribute("href", `/auction/catalog/hip/${HIP}?horse=${HORSE}`);
  await link.click();
  await expect(page.getByText("Dark Bay or Brown Filly")).toBeVisible();
  await expect(page.getByRole("heading", { name: "We couldn't open this catalog page" })).toHaveCount(0);
});

test("a hip whose sale list prints no dam still opens its page", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === `/api/catalog-hips/${HIP}`) {
      return route.fulfill({ json: { id: HIP, sire: "Vekoma", dam: "", hip: "41", saleName: "January Horses of All Ages", year: "2025" } });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) {
      return route.fulfill({
        json: {
          state: "page",
          page: { id: "page-41", hip: "41", title: "Unnamed, by Vekoma", saleName: "January Horses of All Ages", sire: "Vekoma", dam: "", pedigree: { subject: "Unnamed", sire: { name: "Vekoma" } } },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await expect(page.getByText("January Horses of All Ages").first()).toBeVisible();
  await expect(page.getByText("Vekoma").first()).toBeVisible();
  await expect(page.locator(".sc-lookup-status")).toHaveCount(0);
});

test("a catalog line names only the parents that are known", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.goto("/login");
  const words = await page.evaluate(async (hit) => {
    const module = "/src/components/auction/saleCatalog.ts";
    const { catalogDisplayTitle, catalogMatchTitle, catalogPedigreeLine } = await import(/* @vite-ignore */ module);
    return [
      catalogPedigreeLine(hit),
      catalogPedigreeLine({ ...hit, dam: "" }),
      catalogDisplayTitle({ ...hit, dam: "", displayName: "Bay filly", foalingYear: "2022" }),
      catalogMatchTitle({ ...hit, dam: "", displayName: "Unnamed, by Omaha Beach" }, "Sota Summers"),
      catalogMatchTitle({ ...hit, dam: "", displayName: "Unnamed, by Omaha Beach" }),
    ];
  }, omahaBeach);
  expect(words).toEqual(["by Omaha Beach – Blenheim Palace", "by Omaha Beach", "Omaha Beach filly, 2022", "Sota Summers", "Unnamed, by Omaha Beach"]);
});
