import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));
const rebuilt = JSON.parse(readFileSync("tests/fixtures/anonymity-rebuilt.json", "utf8"));
const panther = JSON.parse(readFileSync("tests/fixtures/panther-built.json", "utf8"));

const cases = [
  {
    key: "anonymity",
    name: "Anonymity",
    sire: "Tapit",
    dam: "Stormy Sunday",
    year: 2014,
    built: anonymity,
    phrases: ["By TAPIT (2001), [G1], $557,300, leading sire.", "STORMY SUNDAY, by Sir Cat.", "HANSEN (c. by Tapit)", "earned $324,200.", "2021 Notoriety, g. by Quality Road."],
    sales: "$11,000",
  },
  {
    key: "rebuilt",
    name: "Anonymity",
    sire: "Tapit",
    dam: "Stormy Sunday",
    year: 2014,
    built: rebuilt,
    phrases: ["By TAPIT (2001), Black type winner, $557,300", "STORMY SUNDAY, by Sir Cat", "Anonymity (by Tapit)", "TESCUDERA", "Not available from relatives"],
    sales: "",
  },
  {
    key: "panther",
    name: "Panther Island",
    sire: "Speightstown",
    dam: "Holiday Blues",
    year: 2019,
    built: panther,
    phrases: ["HOLIDAY BLUES, by Ghostzapper", "This is her first foal."],
    sales: "",
  },
] as const;

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: true });
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, name).toBeLessThanOrEqual(1);
}

test("Stayblz catalog pages for Anonymity, the rebuild, and Panther Island", async ({ page }) => {
  test.setTimeout(180_000);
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
      if (horse.built.identity === "exact") await expect(catalog.getByText("Found").first()).toBeVisible();
      else await expect(catalog.getByText("Suggested match · Not verified").first()).toBeVisible();
      await shoot(page, `catalog-profile-${horse.key}-${width}`);
      await catalog.getByRole("link", { name: "Open catalog page" }).click();
      const sheet = page.locator(".sc-built");
      await expect(sheet.getByRole("heading", { name: horse.name, exact: true })).toBeVisible();
      if (horse.key !== "panther") {
        await sheet.locator(".sc-built-bracket").scrollIntoViewIfNeeded();
        await expect(sheet.locator(".sc-bracket-stack, .sc-bracket").getByText("A.P. Indy").locator("visible=true").first()).toBeVisible();
        await expect(sheet.locator(".sc-bracket-stack, .sc-bracket").getByText("Tescudera").locator("visible=true").first()).toBeVisible();
      } else {
        await expect(sheet.getByText("Speightstown").first()).toBeVisible();
        await expect(sheet.getByText("Holiday Blues").first()).toBeVisible();
      }
      if (horse.key === "anonymity") {
        await expect(sheet.locator("strong.is-caps", { hasText: "HANSEN" })).toBeVisible();
        await expect(sheet.getByRole("link", { name: /Fasig-Tipton December Digital 2026 · Hip 659/ }).first()).toBeVisible();
      }
      if (horse.key === "rebuilt") await expect(sheet.getByText("Chestnut mare")).toBeVisible();
      for (const phrase of horse.phrases) {
        const block = sheet.getByText(phrase, { exact: false }).first();
        await block.scrollIntoViewIfNeeded();
        await expect(block).toBeVisible();
      }
      if (horse.sales) {
        const sales = sheet.locator(".sc-built-sales");
        await sales.scrollIntoViewIfNeeded();
        await expect(sales.getByText(horse.sales)).toBeVisible();
        await expect(sheet.locator(".sc-built-section").getByText(horse.sales)).toHaveCount(0);
      }
      if (horse.key === "panther") await expect(sheet.locator(".sc-built-section").getByText(/panther island/i)).toHaveCount(0);
      if (horse.key === "rebuilt") await expect(sheet.getByRole("heading", { name: "Where each section came from" })).toBeVisible();
      await shoot(page, `catalog-page-${horse.key}-${width}`);
    }
  }
});
