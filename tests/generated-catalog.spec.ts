import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";

const recreation = JSON.parse(readFileSync("tests/fixtures/shanghai-k326-2746.json", "utf8")) as { printedText: string };

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const SHANGHAI = "0162226a-4f78-4e28-ba1d-8db635c7fb09";
const MANY = "375abdf5-453b-4fc3-9284-5d1dee0f42ae";
const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member" };
const PDF = "https://secure.keeneland.com/sales/k326/pdfs/2746.pdf";

const thin = {
  kind: "stayblz_generated",
  identity: { name: "Many Ambitions", sire: "Many Rivers", dam: "Ambitioness", foalYear: 2019 },
  header: { name: "Many Ambitions", sex: "Gelding", color: "", foaled: "2019", consignor: "", sale: "", hip: "", barn: "", printed: [] },
  bracket: [{ role: "sire", name: "Many Rivers", year: "" }, { role: "dam", name: "Ambitioness", year: "" }],
  sections: [{ id: "dam-1", label: "1st dam", lines: [{ text: "Ambitioness.", kind: "lead", indent: 0, spans: [{ text: "Ambitioness.", bold: false, italic: false }], source: { kind: "database", label: "Stayblz horse record", url: null } }] }],
  officialUrl: null,
  printedText: "",
  emphasisKnown: true,
};

async function mock(page: Page, horseId: string, ready: boolean, body: unknown) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  const pdf = await readFile("tests/fixtures/keeneland-k326-2746.pdf");
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (payload: unknown, status = 200) => route.fulfill({ status, json: payload });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, generatedCatalogPages: true });
    if (path === `/api/community/horses/${horseId}`) {
      const shanghai = horseId === SHANGHAI;
      return json({
        horse: {
          id: horseId,
          ownerId: ME,
          name: shanghai ? "Shanghai Tariff" : "Many Ambitions",
          breed: "Thoroughbred",
          sex: shanghai ? "mare" : "gelding",
          foaledYear: shanghai ? 2015 : 2019,
          color: shanghai ? "Dk B/Br" : "",
          sire: shanghai ? "Shanghai Bobby" : "Many Rivers",
          dam: shanghai ? "Star White" : "Ambitioness",
          damSire: shanghai ? "Naevus" : "",
          status: shanghai ? "breeding" : "racing",
          trainer: shanghai ? "James P. DiVito" : "Michael L Pierce",
          location: shanghai ? "Kentucky" : "",
          description: "",
          mine: true,
          role: "lead",
          stats: null,
          images: [],
          records: [],
          owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
          catalogPage: { ready, url: ready ? `/api/horses/${horseId}/catalog-page` : null, kind: ready ? (shanghai ? "official_recreation" : "stayblz_generated") : null },
        },
      });
    }
    if (path === `/api/horses/${horseId}/catalog-page`) {
      if (!ready) return json({ error: "Catalog page is not ready.", status: "incomplete", reasons: ["missing"] }, 404);
      return json(body);
    }
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path.includes("/catalog-pages") || path.includes("/sales-history")) return json({ pages: [], suggested: [], rows: [] });
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
  await page.route(PDF, (route) => route.fulfill({ status: 200, contentType: "application/pdf", body: pdf }));
}

test("Many Ambitions stays hidden until the backend marks a catalog page ready", async ({ page }) => {
  await mock(page, MANY, false, null);
  await page.goto(`/community/horses/${MANY}`);
  await expect(page.getByRole("heading", { name: "Many Ambitions", level: 1 })).toBeVisible();
  await expect(page.locator(".horse-pedigree-line")).toContainText("Many Rivers x Ambitioness");
  await expect(page.getByRole("link", { name: "View catalog page" })).toHaveCount(0);
});

test("a thin generated page stays hidden even if marked ready", async ({ page }) => {
  await mock(page, MANY, true, { ready: true, kind: "stayblz_generated", version: 1, page: thin });
  await page.goto(`/auction/catalog/horse/${MANY}`);
  await expect(page.getByRole("heading", { name: "No catalog page found" })).toBeVisible();
  await expect(page.locator("[data-catalog-paper]")).toHaveCount(0);
  await expect(page.getByText("Ambitioness.")).toHaveCount(0);
});

test("Shanghai Tariff recreation sits beside the printed page", async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir(ART, { recursive: true });
  await mock(page, SHANGHAI, true, { ready: true, kind: "official_recreation", version: 1, example: true, page: recreation });
  await page.goto(`/auction/catalog/horse/${SHANGHAI}`);
  await expect(page.getByText("Recreated from the official sale catalog")).toBeVisible();
  await expect(page.getByText("Example data").first()).toBeVisible();
  await expect(page.locator(".sc-ped")).toContainText("Harlan");
  await expect(page.locator(".sc-ped")).toContainText("Christmas in Aiken");
  await expect(page.locator(".sc-ped")).toContainText("Orientate");
  await expect(page.locator(".sc-ped")).toContainText("Mudville");
  await expect(page.locator(".sc-ped")).toContainText("Floating Home");
  await expect(page.locator(".sc-brace")).toHaveCount(7);
  const sheet = page.locator(".sc-built");
  await expect(sheet.getByText("By SHANGHAI BOBBY (2010). Champion 2-year-old colt")).toBeVisible();
  await expect(sheet.getByText("4 champions")).toBeVisible();
  await expect(sheet.getByText("STARRY PURSUIT")).toBeVisible();
  await expect(sheet.getByText("AFRASHAD")).toBeVisible();
  await expect(sheet.getByText("2022 Sugar Buzz")).toBeVisible();
  await expect(sheet.getByText("2026 f. by Tapit Trice")).toBeVisible();
  await expect(sheet.getByText("Not mated.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Printed sale catalog" })).toBeVisible();
  const rendered = (await page.locator("[data-catalog-line]").allTextContents()).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const expected = recreation.printedText.split("\n").map((line) => line.trim()).filter(Boolean);
  const missing = expected.filter((line) => {
    if (line.startsWith("Barn ") || line.startsWith("Hip No.")) return !rendered.some((row) => row.includes(line.replace("Barn ", "").replace("Hip No. ", "")) || row.includes(line));
    return !rendered.some((row) => row.replace(/\s+/g, " ").includes(line));
  });
  expect(missing, `rendered line diff count ${missing.length}`).toEqual([]);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `recreation ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/generated-shanghai-recreation-${width}.png`, fullPage: true, animations: "disabled" });
  }
});
