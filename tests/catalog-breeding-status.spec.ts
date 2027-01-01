import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HIP = "a56d1be8-f715-4816-bc76-c51353bcaa07";
const HORSE = "22222222-2222-4222-8222-222222222222";
const STABLE = "33333333-3333-4333-8333-333333333333";

const built = {
  identity: "exact",
  note: "",
  title: "Truge",
  header: {
    name: "Truge",
    sex: "mare",
    color: "Dark bay or brown",
    foaled: "2014",
    state: "",
    sire: "Dialed In",
    dam: "Reggae Queen",
    source: { sourceUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge", fetchedAt: "2026-12-09T20:00:03.000Z", from: "Truge", citation: "December Digital Sale 2026 · Hip 616" },
  },
  bracket: [
    { role: "sire", name: "Dialed In", year: "" },
    { role: "dam", name: "Reggae Queen", year: "1997" },
  ],
  sections: [
    { id: "sire", label: "Sire", text: "By Dialed In.", source: { sourceUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge", fetchedAt: "", from: "Truge", citation: "December Digital Sale 2026 · Hip 616" } },
  ],
  sectionSources: [],
  sales: [{ sale: "December Digital Sale 2026", hip: "616", date: "December 2026", price: "$4,000", buyer: "J Bentworth", consignor: "Greenfield Farms, Agent III", inFoalTo: "Rock Your World", sourceUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge", fetchedAt: "2026-12-09T20:00:03.000Z" }],
  status: "ok",
  officialCatalogUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
  breedingStatus: {
    coveringSire: "Rock Your World",
    lastCoverDate: "2026-02-18",
    pregnancyStatus: "Pregnant",
    estimatedDueDate: "2027-01-24",
    estimatedDueWindowStart: "2027-01-14",
    estimatedDueWindowEnd: "2027-02-03",
    produce: [],
    produceNotes: ["1st foal, Good To Be Truge, was a winner at 4 and 5."],
    asOf: "2026-12-09",
    source: "Fasig-Tipton, Hip 616",
    officialUrl: "https://digital.fasigtipton.com/sales/entry/8566/truge",
    hip: "616",
  },
};

async function mock(page: Page, breedingOn: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false, catalogBreedingStatus: breedingOn, reproduction: true });
    if (path === `/api/catalog-hips/${HIP}`) {
      return json({ id: HIP, hip: "616", sire: "Dialed In", dam: "Reggae Queen", saleName: "December Digital Sale 2026", year: 2014, title: "Truge", officialCatalogUrl: built.officialCatalogUrl });
    }
    if (path === `/api/catalog-hips/${HIP}/page`) return json({ state: "page", charged: false, page: built });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Home", role: "owner" }] });
    if (path === "/api/inventory") return json({ items: [{ id: HORSE, horseName: "Truge", sire: "Dialed In", dam: "Reggae Queen", ownership: "stable", sex: "mare" }] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/mares" && route.request().method() === "POST") return json({ mare: { memberHorseId: HORSE } });
    if (path === "/api/workspace/reproduction/pregnancies" && route.request().method() === "POST") return json({ pregnancy: { id: "preg-1" } }, 201);
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("Truge catalog page shows Stayblz facts and breeding status", async ({ page }) => {
  await mock(page, true);
  await mkdir(ART, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await expect(page.getByRole("heading", { name: "Truge" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "In foal to Rock Your World" })).toBeVisible();
  await expect(page.getByText("Last cover", { exact: true })).toBeVisible();
  await expect(page.getByText("Feb 18, 2026").first()).toBeVisible();
  await expect(page.getByText("Pregnant", { exact: true })).toBeVisible();
  await expect(page.getByText("Jan 24, 2027")).toBeVisible();
  await expect(page.getByText("Estimate: last cover plus 340 days.")).toBeVisible();
  await expect(page.getByText("Source: Fasig-Tipton, Hip 616").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Official catalog" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to foaling list" })).toBeVisible();
  await expect(page.locator(".sc-paper")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/truge_breeding_390.png`, fullPage: true });
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByRole("heading", { name: "In foal to Rock Your World" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${ART}/truge_breeding_1440.png`, fullPage: true });
});

test("breeding status stays hidden when the flag is off", async ({ page }) => {
  await mock(page, false);
  await page.goto(`/auction/catalog/hip/${HIP}`);
  await expect(page.getByRole("heading", { name: "Truge" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "In foal to Rock Your World" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add to foaling list" })).toHaveCount(0);
});
