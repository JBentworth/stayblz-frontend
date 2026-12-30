import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const SHANGHAI = "0162226a-4f78-4e28-ba1d-8db635c7fb09";
const MANY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member" };
const PDF = "https://secure.keeneland.com/sales/k326/pdfs/2746.pdf";

const source = { kind: "official_catalog", label: "Keeneland November 2026 · Hip 2746", url: PDF };
const line = (text: string, kind: "lead" | "entry" | "footer" = "lead", bold = false) => ({
  text, kind, indent: kind === "entry" ? 1 : 0, spans: [{ text, bold, italic: false }], source,
});

const recreation = {
  kind: "official_recreation",
  identity: { name: "Shanghai Tariff", sire: "Shanghai Bobby", dam: "Star White", foalYear: 2015 },
  header: { name: "Shanghai Tariff", sex: "Mare", color: "Dark Bay or Brown", foaled: "2015", consignor: "Paramount Sales, Agent XCI", sale: "Keeneland November 2026 Breeding Stock Sale", hip: "2746", barn: "43 & 44", printed: ["Dark Bay or Brown Mare; foaled 2015"] },
  bracket: [
    { role: "sire", name: "Shanghai Bobby", year: "" },
    { role: "dam", name: "Star White", year: "1998" },
    { role: "ss", name: "Harlan's Holiday", year: "" },
    { role: "sd", name: "Steelin'", year: "" },
    { role: "ds", name: "Naevus", year: "" },
    { role: "dd", name: "Flo White", year: "" },
  ],
  sections: [
    { id: "sire", label: "Sire", lines: [line("By SHANGHAI BOBBY (2010). Champion 2-year-old colt, black-type winner of $1,857,000.", "lead", true)] },
    { id: "produce", label: "Produce Record", lines: [line("PRODUCE RECORD:"), line("2022 Sugar Buzz, g. by Twirling Candy.", "entry")] },
    { id: "race", label: "Race Record", lines: [line("RACE RECORD: Totals: 6 wins, 6 times 2nd, 3 times 3rd. Earned $426,945.")] },
    { id: "dam-1", label: "1st dam", lines: [line("Star White, by Naevus."), line("SHANGHAI TARIFF (f. by Shanghai Bobby). Black-type winner, see record.", "entry", true), line("STARRY PURSUIT (f. by Van Nistelrooy).", "entry", true)] },
    { id: "dam-2", label: "2nd dam", lines: [line("FLO WHITE, by Whitesburg.", "lead", true), line("Star White (f. by Naevus). Black-type-placed, above.", "entry")] },
    { id: "footer", label: "Footer", lines: [line("Barn 43 & 44", "footer"), line("Hip No. 2746", "footer")] },
  ],
  officialUrl: PDF,
  printedText: "SHANGHAI TARIFF\nBy SHANGHAI BOBBY\n1st dam\nStar White\nHip No. 2746",
  emphasisKnown: true,
};

const generated = {
  ...recreation,
  kind: "stayblz_generated",
  officialUrl: null,
  sections: [
    { id: "sire", label: "Sire", lines: [{ ...line("By INTO MISCHIEF.", "lead", true), source: { kind: "database", label: "Stayblz horse record", url: null } }] },
    { id: "dam-1", label: "1st dam", lines: [{ ...line("Ambitioness, by Tapit."), source: { kind: "public_citation", label: "Public lookup", url: null } }, { ...line("Many Ambitions (f. by Into Mischief).", "entry"), source: { kind: "database", label: "Stayblz horse record", url: null } }] },
  ],
  header: { name: "Many Ambitions", sex: "Mare", color: "Bay", foaled: "2018", consignor: "", sale: "", hip: "", barn: "", printed: ["Bay Mare; foaled 2018"] },
  identity: { name: "Many Ambitions", sire: "Into Mischief", dam: "Ambitioness", foalYear: 2018 },
  bracket: [{ role: "sire", name: "Into Mischief", year: "" }, { role: "dam", name: "Ambitioness", year: "" }],
  printedText: "By INTO MISCHIEF.",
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
      return json({
        horse: {
          id: horseId, ownerId: ME, name: horseId === SHANGHAI ? "Shanghai Tariff" : "Many Ambitions", breed: "Thoroughbred", sex: "mare",
          foaledYear: horseId === SHANGHAI ? 2015 : 2018, color: "Bay", sire: horseId === SHANGHAI ? "Shanghai Bobby" : "Into Mischief",
          dam: horseId === SHANGHAI ? "Star White" : "Ambitioness", status: "breeding", trainer: "", location: "Kentucky", description: "",
          mine: true, role: "lead", stats: null, images: [], records: [],
          owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
          catalogPage: { ready, url: ready ? `/api/horses/${horseId}/catalog-page` : null, kind: ready ? (horseId === SHANGHAI ? "official_recreation" : "stayblz_generated") : null },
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

test("a profile hides the catalog until catalogPage.ready", async ({ page }) => {
  await mock(page, MANY, false, null);
  await page.goto(`/community/horses/${MANY}`);
  await expect(page.getByRole("heading", { name: "Many Ambitions", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "View catalog page" })).toHaveCount(0);
  await expect(page.getByText("Checking sale catalogs")).toHaveCount(0);
});

test("Shanghai Tariff recreation sits beside the printed page", async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir(ART, { recursive: true });
  await mock(page, SHANGHAI, true, { ready: true, kind: "official_recreation", version: 1, example: true, page: recreation });
  await page.goto(`/community/horses/${SHANGHAI}`);
  await page.getByRole("link", { name: "View catalog page" }).click();
  await expect(page.getByText("Recreated from the official sale catalog")).toBeVisible();
  await expect(page.getByRole("link", { name: "Official catalog PDF" })).toHaveAttribute("href", PDF);
  await expect(page.getByText("Example data").first()).toBeVisible();
  await expect(page.locator(".sc-black", { hasText: "SHANGHAI BOBBY" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "1st dam" })).toBeVisible();
  await expect(page.locator(".sc-foal").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Printed sale catalog" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `recreation ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/generated-shanghai-recreation-${width}.png`, fullPage: true, animations: "disabled" });
  }
});

test("a Stayblz generated catalog page is labeled", async ({ page }) => {
  await mkdir(ART, { recursive: true });
  await mock(page, MANY, true, { ready: true, kind: "stayblz_generated", version: 1, example: true, page: generated });
  await page.goto(`/auction/catalog/horse/${MANY}`);
  await expect(page.getByText("Stayblz catalog page")).toBeVisible();
  await expect(page.getByText("Example data")).toBeVisible();
  await expect(page.getByText("By INTO MISCHIEF.")).toBeVisible();
  await page.screenshot({ path: `${ART}/generated-many-ambitions-1280.png`, fullPage: true, animations: "disabled" });
});
