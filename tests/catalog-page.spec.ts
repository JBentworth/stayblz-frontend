import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "33333333-3333-4333-8333-333333333333";
const RACING = "55555555-5555-4555-8555-555555555555";
const SHARE =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJHdW5zIExvYWRlZCIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IlNhZmZpZSBBIEpvc2VwaCBKciIsInN0YXJ0cyI6MSwid2lucyI6MSwicGxhY2VzIjoxLCJsb2ciOjF9";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };

const panther = JSON.parse(readFileSync("tests/fixtures/panther-built.json", "utf8"));
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));

function savedPage(built: typeof panther, officialPdfUrl: string) {
  return {
    exists: true,
    catalogPage: {
      id: `page-${built.title}`,
      horseKey: HORSE,
      horseName: built.title,
      officialPdfUrl,
      generatedAt: "2026-12-20T15:00:00.000Z",
      catalogData: built,
    },
  };
}

function horse() {
  return {
    id: HORSE,
    ownerId: ME,
    name: "Panther Island",
    breed: "Thoroughbred",
    sex: "horse",
    foaledYear: 2014,
    color: "Bay",
    sire: "Speightstown",
    dam: "Holiday Blues",
    status: "retired",
    trainer: "",
    location: "Kentucky",
    description: "",
    owned: true,
    registryDocumented: false,
    mine: true,
    role: "lead",
    visibility: "members",
    coverImageId: "",
    images: [],
    stats: { starts: 12, wins: 5, places: 2, shows: 1, earningsCents: 148835800, lastRace: "2018-11-03" },
    records: [],
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  };
}

async function install(page: Page, catalog: "missing" | "saved", options: { flag?: unknown; theme?: "light" | "dark" } = {}) {
  const posts: unknown[] = [];
  const theme = options.theme ?? "light";
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({
        json: { catalogLookup: false, catalogAnyHorse: options.flag === undefined ? "on" : options.flag, nominationsCalendar: false, workoutVideos: false },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: horse() } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/catalog-page` || path === `/api/horses/${RACING}/catalog-page` || path === `/api/horses/${SHARE}/catalog-page`) {
      if (method === "GET") {
        if (catalog === "saved") return route.fulfill({ json: savedPage(panther, "https://www.keeneland.com/sales/catalog-colt.pdf") });
        return route.fulfill({ json: { exists: false, officialPdfUrl: "https://www.keeneland.com/sales/catalog-colt.pdf" } });
      }
      posts.push(route.request().postDataJSON() ?? {});
      return route.fulfill({ json: savedPage(panther, "https://www.keeneland.com/sales/catalog-colt.pdf") });
    }
    if (path === `/api/public/racing/horses/${RACING}`) {
      return route.fulfill({
        json: {
          horse: { id: RACING, name: "Catalog Colt", country: "USA", foaled: 2022, sex: "colt", color: "Bay", sire: "Tapit", dam: "Take Charge Lady", damSire: "Dehere", breeder: "North Farm", breed: "thoroughbred" },
          stats: { starts: 4, wins: 2, places: 1, shows: 0, earnings: 185000, currency: "USD" },
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === `/api/public/horses/${SHARE}/share`) {
      return route.fulfill({
        json: {
          horse: {
            id: SHARE,
            name: "Guns Loaded",
            breed: "Thoroughbred",
            sex: "Horse",
            trainer: "Saffie A Joseph Jr",
            raceData: true,
            profilePath: `/h/${SHARE}`,
            stats: { starts: 1, wins: 1, places: 1 },
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return posts;
}

async function noOverflow(page: Page, width: number) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `${width}px overflow`).toBeLessThanOrEqual(1);
}

async function expectPedigreeFits(dialog: ReturnType<Page["getByRole"]>) {
  const ped = dialog.locator(".sc-ped");
  const fit = await ped.evaluate((el) => ({
    extra: el.scrollWidth - el.clientWidth,
    names: [...el.querySelectorAll(".sc-ped-name, .sc-subject .sc-book-ped > span, .sc-subject .sc-book-ped > strong, .sc-cell .sc-book-ped > span")].map((node) => {
      const box = node.getBoundingClientRect();
      return { text: node.textContent || "", left: box.left, right: box.right, top: box.top, bottom: box.bottom };
    }),
  }));
  expect(fit.extra, "pedigree sideways overflow").toBeLessThanOrEqual(1);
  for (let i = 0; i < fit.names.length; i += 1) {
    for (let j = i + 1; j < fit.names.length; j += 1) {
      const a = fit.names[i];
      const b = fit.names[j];
      const overlap = a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      expect(overlap, `${a.text} overlaps ${b.text}`).toBe(false);
    }
  }
  await expect(dialog.locator(".sc-subject").getByText("Dark Bay/Br. Colt.")).toBeVisible();
  await expect(dialog.locator(".sc-ped").getByText("Speightstown", { exact: true })).toBeVisible();
  await expect(dialog.locator(".sc-ped").getByText("Deputy Cures Blues", { exact: true })).toBeVisible();
  const size = await ped.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size, "pedigree font size").toBeGreaterThanOrEqual(11);
  const deputy = dialog.locator(".sc-ped").getByText("Deputy Cures Blues");
  const deputyBox = await deputy.boundingBox();
  const cellBox = await deputy.locator("xpath=ancestor::*[contains(@class,'sc-cell')]").boundingBox();
  expect(deputyBox && cellBox && deputyBox.x >= cellBox.x - 1 && deputyBox.x + deputyBox.width <= cellBox.x + cellBox.width + 1).toBe(true);
  const lines = await ped.evaluate((el) => {
    const height = (text: string) => {
      const node = [...el.querySelectorAll(".sc-cell span")].find((span) => span.textContent === text);
      return node ? node.getBoundingClientRect().height : 99;
    };
    const braces = [...el.querySelectorAll(".sc-brace")].map((brace) => brace.getBoundingClientRect().width);
    return { deputy: height("Deputy Cures Blues"), awesome: height("Awesome Again"), braces };
  });
  expect(lines.deputy, "Deputy Cures Blues stays on one line").toBeLessThan(18);
  expect(lines.awesome, "Awesome Again stays on one line").toBeLessThan(18);
  expect(Math.min(...lines.braces), "phone brace column").toBeGreaterThanOrEqual(10);
  const trace = await ped.evaluate((el) => {
    const paper = el.closest(".sc-paper")!.getBoundingClientRect();
    const nameBox = (text: string) => {
      const node = [...el.querySelectorAll(".sc-cell span, .sc-subject span")].find((span) => span.textContent === text);
      const box = node!.getBoundingClientRect();
      return { top: box.top, right: box.right, left: box.left };
    };
    return {
      sireAboveDam: nameBox("Speightstown").top < nameBox("Holiday Blues").top,
      grandsireAboveGranddam: nameBox("Gone West").top < nameBox("Silken Cat").top,
      damSireAboveDamDam: nameBox("Ghostzapper").top < nameBox("Deputy Cures Blues").top,
      clipped: ["Mr. Prospector", "Awesome Again", "Deputy Cures Blues", "Speightstown", "Holiday Blues"].some((text) => nameBox(text).right > paper.right - 1),
    };
  });
  expect(trace.sireAboveDam, "sire sits above dam").toBe(true);
  expect(trace.grandsireAboveGranddam, "sire's sire sits above sire's dam").toBe(true);
  expect(trace.damSireAboveDamDam, "dam's sire sits above dam's dam").toBe(true);
  expect(trace.clipped, "pedigree names stay inside the sheet").toBe(false);
}

test("a horse profile generates, opens, refreshes, and prints a saved catalog page", async ({ page }) => {
  test.setTimeout(120_000);
  const posts = await install(page, "missing");

  for (const width of [390, 768, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    await page.goto(`/community/horses/${HORSE}`);
    const button = page.getByRole("button", { name: "Catalog Page" });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await noOverflow(page, width);
  }

  await mkdir(ART, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Panther Island" })).toBeVisible();
  await page.getByRole("button", { name: "Catalog Page" }).click();
  const dialog = page.getByRole("dialog", { name: /catalog page/i });
  const sheet = dialog.locator(".sc-built");
  await expect(sheet.getByRole("heading", { name: "Dark Bay or Brown Colt" })).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Panther Island" })).toHaveCount(0);
  await expect(sheet.getByText("Hip No.")).toBeVisible();
  await expect(sheet.locator(".sc-hipno strong")).toHaveText("98");
  await expect(sheet.getByText("Consigned by Eaton Sales, Agent")).toBeVisible();
  await expect(sheet.getByText("Sold as an unnamed yearling")).toHaveCount(0);
  await expect(sheet.locator(".sc-sheet-mark")).toHaveCount(0);
  await expect(sheet.getByText("Barn 7")).toHaveCount(0);
  await expect(sheet.locator(".sc-subject strong")).toHaveCount(0);
  await expect(sheet.locator(".sc-subject")).toContainText("Dark Bay/Br. Colt.");
  await expect(sheet.locator(".sc-subject")).toContainText("March 13, 2019");
  await expect(sheet.getByRole("group", { name: "Three-generation pedigree" }).getByText("Speightstown")).toBeVisible();
  await expect(sheet.locator("strong", { hasText: "SPEIGHTSTOWN" }).first()).toBeVisible();
  await expect(sheet.getByRole("heading", { name: /^1st dam/ })).toBeVisible();
  await expect(sheet.getByText("HOLIDAY BLUES, by Ghostzapper")).toBeVisible();
  await expect(sheet.getByText("SHARMOON (IRE)")).toBeVisible();
  await expect(sheet.getByText("Breeders' Cup nominated.")).toBeVisible();
  await expect(sheet.getByText("KTDF.")).toBeVisible();
  await expect(sheet.getByText("Fasig-Tipton - Kentucky October Yearlings - Hip 98 - Oct 26, 2020")).toBeVisible();
  await expect(sheet.getByText("Verify this information at your own risk.")).toBeVisible();
  await expect(sheet.locator(".sc-section-prov").first()).toBeHidden();
  await expect(sheet.locator("sup").first()).toBeHidden();
  await expect(sheet.getByRole("heading", { name: "Sources" })).toBeHidden();
  await expect(dialog.getByRole("columnheader", { name: "Starts" })).toHaveCount(0);
  await expect(dialog.getByText("not on file yet")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "Sales history" })).toBeHidden();
  await expect(dialog.getByText("Stayblz Sales Catalog")).toHaveCount(0);
  await expect(dialog.getByText(/Generated /)).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Open Official Sale PDF" })).toHaveAttribute("href", "https://www.keeneland.com/sales/catalog-colt.pdf");
  await expect(dialog.getByText("No results")).toHaveCount(0);
  expect(posts).toEqual([{}]);
  await page.screenshot({ path: `${ART}/catalog-page-sheet-1280.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${ART}/catalog-page-sheet-390.png`, animations: "disabled" });
  await noOverflow(page, 390);
  await expect(dialog.getByText("Swipe sideways for the rest of the pedigree")).toBeHidden();
  await expectPedigreeFits(dialog);

  await dialog.getByRole("button", { name: "Refresh data" }).click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]).toEqual({ refresh: true });

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sc-built")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dark Bay or Brown Colt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print / Save PDF" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });
});

test("a catalog page already on file opens from the saved GET", async ({ page }) => {
  const posts = await install(page, "saved");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  const button = page.getByRole("button", { name: "Catalog Page, on file" });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByRole("dialog", { name: /catalog page/i }).locator(".sc-built").getByText("Speightstown").first()).toBeVisible();
  expect(posts).toEqual([]);
  await noOverflow(page, 390);
  await page.screenshot({ path: `${ART}/catalog-page-on-file-390.png`, animations: "disabled" });
});

test("empty catalog sections stay honest and racing plus shared horse pages keep the button", async ({ page }) => {
  await install(page, "missing");
  await page.route(`**/api/horses/${HORSE}/catalog-page`, async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { exists: false } });
    return route.fulfill({
      json: {
        exists: true,
        horse: { name: "Panther Island" },
        pedigree: { sire: "Speightstown" },
      },
    });
  });
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: "Catalog Page" }).click();
  const dialog = page.getByRole("dialog", { name: /catalog page/i });
  await expect(dialog.locator(".sc-built").getByText("Speightstown")).toBeVisible();
  await expect(dialog.getByText("not on file yet")).toHaveCount(0);
  await expect(dialog.getByRole("columnheader", { name: "Starts" })).toHaveCount(0);
  await expect(dialog.getByText("No results")).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Open Official Sale PDF" })).toHaveCount(0);

  await page.goto(`/racing/horses/${RACING}`);
  await expect(page.getByRole("button", { name: "Catalog Page" })).toBeVisible();

  await page.goto(`/h/${SHARE}`);
  await expect(page.getByRole("button", { name: "Catalog Page" })).toBeVisible();
});

test("the catalog page button stays hidden unless catalogAnyHorse is on", async ({ page }) => {
  await install(page, "saved", { flag: false });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Panther Island" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Catalog Page/ })).toHaveCount(0);

  await install(page, "saved", { flag: "true" });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Panther Island" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Catalog Page/ })).toHaveCount(0);
});

test("an Anonymity catalog page keeps the book race record and produce record", async ({ page }) => {
  await install(page, "saved");
  await page.route(`**/api/horses/${HORSE}/catalog-page`, async (route) => {
    return route.fulfill({ json: savedPage(anonymity, "") });
  });
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: "Catalog Page, on file" }).click();
  const sheet = page.getByRole("dialog", { name: /catalog page/i }).locator(".sc-built");
  await expect(sheet.getByRole("heading", { name: "Anonymity" })).toBeVisible();
  await expect(sheet.getByText("HANSEN (c. by Tapit)")).toBeVisible();
  await expect(sheet.getByText("at 4, unraced;")).toBeVisible();
  await expect(sheet.getByText("2024 bred to Olympiad.")).toBeVisible();
  await expect(sheet.getByText("2021 Notoriety, g. by Quality Road.")).toBeVisible();
  await expect(sheet.getByText("Fasig-Tipton Digital - December Digital Sale 2026 - Hip 659 - Dec 9, 2026")).toBeVisible();
  await expect(sheet.locator(".sc-section-prov").first()).toBeHidden();
  await expect(sheet.locator("sup").first()).toBeHidden();
  await expect(sheet.getByText("not on file yet")).toHaveCount(0);
});
