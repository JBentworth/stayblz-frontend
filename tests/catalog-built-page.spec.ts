import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));
const rebuilt = JSON.parse(readFileSync("tests/fixtures/anonymity-rebuilt.json", "utf8"));
const panther = JSON.parse(readFileSync("tests/fixtures/panther-built.json", "utf8"));
const gunsumoke = JSON.parse(readFileSync("tests/fixtures/gunsumoke-built.json", "utf8"));

const cases = [
  {
    key: "anonymity",
    name: "Anonymity",
    sire: "Tapit",
    dam: "Stormy Sunday",
    year: 2014,
    built: anonymity,
    phrases: ["By TAPIT (2001), [G1], $557,300, leading sire.", "STORMY SUNDAY, by Sir Cat.", "HANSEN (c. by Tapit)", "at 4, unraced;", "Rancho Bernardo H.", "Horseshoe Indianapolis", "earned $324,200.", "2021 Notoriety, g. by Quality Road."],
    sales: "$11,000",
  },
  {
    key: "rebuilt",
    name: "Anonymity",
    sire: "Tapit",
    dam: "Stormy Sunday",
    year: 2014,
    built: rebuilt,
    phrases: ["By TAPIT (2001), Black type winner, $557,300", "STORMY SUNDAY, by Sir Cat", "TESCUDERA", "Not available from relatives", "as of 2011 source"],
    sales: "",
  },
  {
    key: "panther",
    name: "Panther Island",
    sire: "Speightstown",
    dam: "Holiday Blues",
    year: 2019,
    built: panther,
    phrases: ["HOLIDAY BLUES, by Ghostzapper", "This is her first foal.", "SHARMOON (IRE)", "Breeders' Cup nominated.", "KTDF."],
    sales: "",
  },
  {
    key: "gunsumoke",
    name: "Gunsumoke",
    sire: "Jess Good Candy",
    dam: "Sumokin",
    year: 2023,
    built: gunsumoke,
    phrases: ["JESS GOOD CANDY SI 96", "SUMOKIN SI 103", "CHICKS GRAY BLURR", "ENGAGEMENTS:", "Embryo transfer."],
    sales: "",
  },
] as const;

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: true });
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, name).toBeLessThanOrEqual(1);
}

test("Stayblz catalog pages for Anonymity, the rebuild, and Panther Island", async ({ page }) => {
  test.setTimeout(360_000);
  let current = cases[0];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    const style = document.createElement("style");
    style.textContent = ".gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after{position:static !important}.cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important}";
    document.documentElement.appendChild(style);
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const horse = current;
    const profile = {
      id: HORSE, ownerId: ME, name: horse.name, breed: "Thoroughbred", sex: "mare", foaledYear: horse.year,
      color: "Chestnut", sire: horse.sire, dam: horse.dam, status: "breeding", trainer: "", location: "Kentucky",
      description: "", owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
      coverImageId: "", stats: null, images: [], records: [],
      owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
    };
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: profile } });
    if (path.endsWith("/posts") || path.includes("/catalog-pages") || path.includes("/sales-history")) {
      return route.fulfill({ json: path.includes("catalog-pages") ? { pages: [], suggested: [] } : path.includes("sales") ? { rows: [] } : { posts: [], next: null } });
    }
    if (path === "/api/search/catalog") {
      return route.fulfill({
        json: {
          q: horse.name,
          results: [{
            identity: horse.built.identity,
            note: horse.built.note,
            displayName: horse.name,
            hip: horse.built.sales[0]?.hip || "—",
            sale: horse.built.sales[0]?.sale || "Catalog",
            sire: horse.sire,
            dam: horse.dam,
            foalingYear: horse.year,
            officialCatalogUrl: horse.built.header.source.sourceUrl,
            source: "catalog",
            built: horse.built,
            lines: [
              { label: "Price", value: horse.built.sales[0]?.price || "", sourceUrl: horse.built.header.source.sourceUrl, fetchedAt: horse.built.header.source.fetchedAt },
              { label: "Buyer", value: horse.built.sales[0]?.buyer || "", sourceUrl: horse.built.header.source.sourceUrl, fetchedAt: horse.built.header.source.fetchedAt },
            ].filter((line) => line.value),
          }],
          suggestions: [],
        },
      });
    }
    return route.fulfill({ json: {} });
  });

  for (const horse of cases) {
    current = horse;
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await page.goto(`/community/horses/${HORSE}`);
      await page.addStyleTag({ content: ".gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after{position:static !important}.cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important;max-height:none !important}" });
      const catalog = page.locator(".sc-catalog-block");
      await expect(catalog.getByRole("link", { name: "Open catalog page" })).toBeVisible();
      const cardTop = await catalog.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      expect(cardTop, `${horse.key} ${width}`).toBeLessThan(1600);
      await catalog.scrollIntoViewIfNeeded();
      await expect(catalog.getByText("Hip:").first()).toHaveCount(0);
      await expect(catalog.locator(".sc-match-kicker", { hasText: "Sale catalog" }).first()).toBeVisible();
      await expect(catalog.getByText("Possible catalog match")).toHaveCount(0);
      await expect(catalog.getByText("Found", { exact: true })).toHaveCount(0);
      await shoot(page, `catalog-profile-${horse.key}-${width}`);
      await catalog.getByRole("link", { name: "Open catalog page" }).click();
      const sheet = page.locator(".sc-built");
      await expect(sheet.getByRole("heading", { name: horse.name, exact: true })).toBeVisible();
      await expect(sheet.getByText("How to read this page")).toBeVisible();
      await expect(sheet.locator(".sc-key")).not.toContainText("▸");
      await expect(sheet.getByRole("heading", { name: "Sire", exact: true })).toHaveCount(0);
      await expect(sheet.getByRole("heading", { name: "Race record", exact: true })).toHaveCount(0);
      await expect(sheet.getByRole("heading", { name: "Produce record", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Back", exact: true })).toHaveCount(0);
      if (width <= 900) {
        await expect(page.locator(".gx-mobile-back")).toBeVisible();
        await expect(page.locator(".gx-pagebar")).toBeHidden();
      } else {
        await expect(page.locator(".gx-pagebar")).toBeVisible();
        await expect(page.locator(".gx-mobile-back")).toBeHidden();
      }
      const bodySize = await sheet.locator(".sc-built-block p").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(bodySize).toBeGreaterThanOrEqual(width < 768 ? 13 : 14);
      const ink = await sheet.locator(".sc-built-block p").first().evaluate((el) => getComputedStyle(el).color);
      expect(ink).toBe("rgb(17, 17, 17)");
      if (!horse.built.sales[0]?.hip) await expect(sheet.getByText("Hip No.")).toHaveCount(0);
      if (horse.key === "anonymity" || horse.key === "rebuilt") {
        await sheet.locator(".sc-paper").scrollIntoViewIfNeeded();
        await expect(sheet.locator(".sc-stack, .sc-ped").getByText("A.P. Indy").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.locator(".sc-stack, .sc-ped").getByText("Tescudera").filter({ visible: true }).first()).toBeVisible();
      } else if (horse.key === "panther") {
        await expect(sheet.getByText("Speightstown").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Holiday Blues").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("(2013)").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Dark Bay or Brown Colt")).toBeVisible();
        await expect(sheet.locator("strong", { hasText: "SPEIGHTSTOWN" }).first()).toBeVisible();
        await expect(sheet.locator(".sc-built-block").filter({ has: page.getByRole("heading", { name: /^1st dam/ }) }).locator("strong")).toHaveCount(0);
      } else {
        await expect(sheet.getByText("Jess Good Candy SI 96").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Favorite Trick").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("Send Me The Candy SI 97").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.getByText("6298955").filter({ visible: true }).first()).toBeVisible();
        await expect(sheet.locator(".sc-hipno").filter({ visible: true })).toHaveCount(width >= 768 ? 2 : 1);
        await expect(sheet.getByText("(2009)").filter({ visible: true }).first()).toBeVisible();
      }
      if (horse.key === "anonymity") {
        await expect(sheet.locator("strong", { hasText: "HANSEN" }).first()).toBeVisible();
        await expect(sheet.getByText(/Fasig-Tipton December Digital 2026 · Hip 659/).first()).toBeVisible();
        await expect(sheet.getByText("Verify this information at your own risk.")).toBeVisible();
      }
      if (horse.key === "rebuilt") await expect(sheet.getByText("Chestnut mare")).toBeVisible();
      for (const phrase of horse.phrases) {
        await expect(sheet.getByText(phrase, { exact: false }).filter({ visible: true }).first()).toBeVisible();
      }
      if (horse.sales) {
        const sales = sheet.locator(".sc-built-sales");
        await sales.scrollIntoViewIfNeeded();
        await expect(sales.getByText(horse.sales)).toBeVisible();
        await expect(sheet.locator(".sc-paper").getByText(horse.sales)).toHaveCount(0);
      }
      if (horse.key === "rebuilt") {
        await expect(sheet.getByRole("heading", { name: "Sources" })).toBeVisible();
        await expect(sheet.getByText(/as of 2011 source/)).toBeVisible();
        await expect(sheet.getByRole("heading", { name: "1st dam" })).toHaveCount(1);
        await expect(sheet.getByText(/Hansen · full sibling/).first()).toBeVisible();
      }
      await shoot(page, `catalog-page-${horse.key}-${width}`);
    }
  }
});
