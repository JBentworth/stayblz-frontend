import { test, expect, type Page } from "@playwright/test";
import { mkdir, readdir, unlink } from "node:fs/promises";

const HORSE = "h0000001-0000-4000-8000-0000000000aa";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false },
};

const apiPage = {
  id: "page-api",
  hip: "88",
  barn: "Barn 9",
  consignor: "Consigned by Example Creek, Agent for a Very Long Named Example Partnership",
  title: "Bay Colt",
  foalingDate: "2024-03-02",
  saleName: "Example September Yearling Sale",
  saleDate: "2026-09-12",
  officialCatalogUrl: "https://example.test/catalog/88",
  dateCode: "9-26",
  footerFlags: ["Breeders' Cup nominated."],
  result: { status: "rna" },
  sireParagraph: "By EXAMPLE SIRE (2018), winner of the Example Stakes [G1].",
  pedigree: {
    subject: "Bay Colt",
    sire: { name: "Example Sire", href: "/auction/catalog/h0000001-0000-4000-8000-0000000000aa/page-api#sire" },
    dam: { name: "Example Dam", year: "2016" },
    ss: { name: "Example Grandsire" },
    sd: { name: "Example Granddam" },
    ds: { name: "Example Damsire" },
    dd: { name: "Example Second Dam" },
    sss: { name: "Example Third One" },
    ssd: { name: "Example Third Two" },
    sds: { name: "Example Third Three" },
    sdd: { name: "Example Third Four" },
    dss: { name: "Example Third Five" },
    dsd: { name: "Example Third Six" },
    dds: { name: "Example Third Seven" },
    ddd: { name: "Example Third Eight" },
  },
  dams: [
    {
      label: "1st dam",
      name: "Example Dam",
      by: "Example Damsire",
      blackType: false,
      detail: "Winner.",
      entries: [
        {
          name: "Example Update",
          sexSire: "f. by Example Sire",
          blackType: true,
          grades: ["G1"],
          indent: 1,
          updated: { old: "$10,000", new: "$12,500" },
          detail: "Winner of the Example Oaks [G1].",
        },
      ],
    },
  ],
};

async function mockHorse(page: Page, examples: boolean, catalog: "fixture" | "api") {
  await page.addInitScript((on) => {
    localStorage.setItem("stayblz.theme", "light");
    if (on) localStorage.setItem("stayblz.auction.examples", "1");
  }, examples);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/public/racing/horses/${HORSE}`) {
      return route.fulfill({
        json: {
          horse: { id: HORSE, name: "Alpha Fixture", country: "US", foaled: 2022, sex: "filly", color: "bay", sire: "Fixture Sire", dam: "Fixture Dam", damSire: "Fixture Damsire", breeder: "", breed: "thoroughbred" },
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earnings: 0, currency: "USD" },
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === `/api/horses/${HORSE}/catalog-pages` && catalog === "api") return route.fulfill({ json: { pages: [apiPage] } });
    if (path === "/api/auction/hips/hip-tb") {
      return route.fulfill({
        json: {
          hip: {
            id: "hip-tb",
            horse_id: HORSE,
            catalog_page_id: catalog === "api" ? "page-api" : "fixture-ft-155",
            sale: { id: "sale-tb", name: "Sample September Sale", breed: "thoroughbred", year: 2026 },
            hip: 12,
            horse_name: "Sample Star",
            sex: "colt",
            consignor: "Sample Consignor",
            barn: "4",
            result: { status: "sold", price: 180000, currency: "USD", buyer: "Sample Buyer" },
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("a horse profile lists sale catalogs and the page reads the catalog payload", async ({ page }) => {
  await mockHorse(page, false, "api");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/racing/horses/${HORSE}`);
  const section = page.getByRole("region", { name: "Sale catalog" });
  await expect(section).toBeVisible();
  await expect(section.getByText("Fixture catalog page")).toHaveCount(0);
  await section.getByRole("link", { name: /Bay Colt/ }).click();
  await expect(page.getByRole("heading", { name: "Bay Colt", level: 1 })).toBeVisible();
  await expect(page.getByText("Consigned by Example Creek, Agent for a Very Long Named Example Partnership")).toBeVisible();
  await expect(page.locator(".sc-sire strong").first()).toContainText("EXAMPLE SIRE");
  await expect(page.locator(".sc-old")).toHaveText("$10,000");
  await expect(page.locator(".sc-new")).toHaveText("$12,500");
  await expect(page.getByText("RNA", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View official catalog" })).toHaveAttribute("href", "https://example.test/catalog/88");
  await expect(page.getByRole("heading", { name: /Now racing as/ })).toHaveCount(0);
  await expect(page.locator(".sc-page select")).toHaveCount(0);
  const link = page.locator(".sc-ped a").first();
  const box = await link.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);

  await page.goto("/auction/hips/hip-tb");
  await page.getByRole("link", { name: "Sale catalog" }).click();
  await expect(page).toHaveURL(`/auction/catalog/${HORSE}/page-api`);
});

test("the fixture catalog is the Hip 155 page and stays on the screen at every width", async ({ page }) => {
  await mockHorse(page, true, "fixture");
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  for (const name of await readdir("/opt/cursor/artifacts")) {
    if (name.startsWith("sale-catalog-") && name.endsWith(".png")) await unlink(`/opt/cursor/artifacts/${name}`);
  }
  const widths = [390, 768, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto(`/racing/horses/${HORSE}`);
    await expect(page.getByRole("region", { name: "Sale catalog" })).toBeVisible();
    await expect(page.getByText("Hip 155")).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/sale-catalog-profile-${width}.png`, fullPage: true, animations: "disabled" });
    await page.goto(`/auction/catalog/${HORSE}/fixture-ft-155`);
    await expect(page.getByRole("heading", { name: "Dark Bay or Brown Filly", level: 1 })).toBeVisible();
    await expect(page.getByText("Barn 2")).toBeVisible();
    await expect(page.getByText("Consigned by Indian Creek, Agent")).toBeVisible();
    await expect(page.getByText("Omaha Beach").first()).toBeVisible();
    await expect(page.getByText("Blenheim Palace").first()).toBeVisible();
    await expect(page.getByText("Breeders' Cup nominated.")).toBeVisible();
    await expect(page.getByText("KTDF.")).toBeVisible();
    await expect(page.getByText("7-23")).toBeVisible();
    await expect(page.getByText("Now racing as Fixture Palace")).toBeVisible();
    await expect(page.getByText("Stayblz does not load Equibase.")).toBeVisible();
    await expect(page.locator(".sc-page select")).toHaveCount(0);
    const name = page.locator(".sc-ped a").first();
    const box = await name.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await noOverflow(page);
    await page.screenshot({ path: `/opt/cursor/artifacts/sale-catalog-page-${width}.png`, fullPage: true, animations: "disabled" });
  }
  await page.getByRole("button", { name: "Share this catalog" }).click();
  const dialog = page.getByRole("dialog", { name: "Share on Stayblz" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: "The Stayblz horse crest" })).toBeVisible();
  await expect(dialog).toContainText("Dark Bay or Brown Filly, hip 155");
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /hip 155/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /icon-512\.png/);
});
