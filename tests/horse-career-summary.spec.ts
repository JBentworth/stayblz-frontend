import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "0162226a-4f78-4e28-ba1d-8db635c7fb09";
const user = {
  id: ME,
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry" },
};

const shanghai = {
  id: HORSE,
  ownerId: ME,
  name: "Shanghai Tariff",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2015,
  color: "Bay",
  sire: "Shanghai Bobby",
  dam: "Tariff",
  damSire: "Pulpit",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "Stakes-winning Thoroughbred broodmare.",
  coverImageId: null,
  images: [],
  records: [],
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  mine: true,
  role: "lead",
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
  careerSummary: {
    starts: 23,
    wins: 6,
    seconds: 6,
    thirds: 3,
    earningsCents: 42694500,
    peakFigure: 98,
    peakFigureLabel: "Beyer",
    source: "public_web",
    citations: [{ url: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=shanghai-tariff", title: "Equibase" }],
    status: "found",
    firstYear: 2017,
    lastYear: 2021,
  },
  seasons: [
    { year: 2017, age: 2, starts: 3, wins: 1, seconds: 1, thirds: 0, stakesWins: 0, stakesSeconds: 0, stakesThirds: 0, peakFigure: 82, earningsCents: 5400000, source: "public_web" },
    { year: 2018, age: 3, starts: 8, wins: 3, seconds: 2, thirds: 1, stakesWins: 1, stakesSeconds: 1, stakesThirds: 0, peakFigure: 98, earningsCents: 21000000, source: "public_web" },
    { year: 2019, age: 4, starts: 6, wins: 1, seconds: 2, thirds: 1, stakesWins: 0, stakesSeconds: 1, stakesThirds: 1, peakFigure: 94, earningsCents: 9800000, source: "public_web" },
    { year: 2020, age: 5, starts: 4, wins: 1, seconds: 1, thirds: 1, stakesWins: 0, stakesSeconds: 0, stakesThirds: 0, peakFigure: 90, earningsCents: 4494500, source: "public_web" },
    { year: 2021, age: 6, starts: 2, wins: 0, seconds: 0, thirds: 0, stakesWins: 0, stakesSeconds: 0, stakesThirds: 0, peakFigure: 78, earningsCents: 2000000, source: "public_web" },
  ],
  stakes: [
    { race: "Busher Stakes", grade: "Listed", track: "Aqueduct", date: "2018-03-03", finish: 1 },
    { race: "Davona Dale Stakes", grade: "G2", track: "Gulfstream Park", date: "2018-03-31", finish: 2 },
  ],
  highlights: ["Stakes winner at two and three", "Retired to the broodmare band in 2022"],
  sales: [{ sale: "Keeneland September", year: 2016, hip: "214", priceCents: 7500000, consignor: "Taylor Made", buyer: "Stonestreet", url: "https://www.keeneland.com/sales/catalog/2016/214" }],
  catalog: { url: "https://www.keeneland.com/sales/catalog/2016/214", sale: "Keeneland September Yearling Sale", hip: "214", book: "2", session: "3" },
  identity: { color: "Bay", sex: "Mare", foalDate: "2015-03-18", breeder: "Stone Farm", bredIn: "KY", registry: "Jockey Club", registrationNumber: "15001234", source: "public_web" },
  pedigree: {
    sire: "Shanghai Bobby",
    dam: "Tariff",
    damsire: "Pulpit",
    generations: [
      ["Shanghai Bobby", "Tariff"],
      ["Harlan's Holiday", "Steelin'", "Pulpit", "Taxable Deduction"],
    ],
  },
  sireFacts: { name: "Shanghai Bobby", studFee: "$15,000", location: "Kentucky", notableOffspring: ["Shanghai Tariff", "Mr. Online"] },
  produce: [{ year: 2023, name: "Tariff Account", sire: "Into Mischief", sex: "filly", notes: "Sold as a weanling" }],
  inFoalStatus: "In foal to Gun Runner",
  trainers: [{ name: "Todd Pletcher", from: "2017", to: "2021" }],
  racingOwners: [{ name: "Starlight Racing", from: "2017", to: "2021" }],
};

async function mock(page: Page, horse: Record<string, unknown> = shanghai) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/features") {
      return json({
        catalogLookup: true,
        catalogAnyHorse: true,
        nominationsCalendar: true,
        workoutVideos: true,
        ownershipStates: false,
      });
    }
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: ME, name: "Jason Berry", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    }
    if (path === `/api/community/horses/${HORSE}`) return json({ horse });
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path.includes("/catalog-pages")) return json({ pages: [], suggested: [] });
    if (path.includes("/sales-history") || path.includes("/auction")) return json({ rows: [] });
    if (path === "/api/search/catalog") return json({ results: [], suggestions: [], resolveStatus: "miss" });
    if (path.includes("/stallion")) return json({ stallions: [], matches: [] });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("Shanghai Tariff horse page shows career, sales, catalog, pedigree, and produce", async ({ page }) => {
  test.setTimeout(90_000);
  await mkdir(ART, { recursive: true });
  await mock(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.goto(`/community/horses/${HORSE}`);
    await expect(page.getByRole("heading", { name: "Shanghai Tariff", level: 1 })).toBeVisible();
    await expect(page.getByText("23", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("6-6-3").first()).toBeVisible();
    await expect(page.getByText("$426,945").first()).toBeVisible();
    await expect(page.getByText("Stakes winner", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Career by year" })).toBeVisible();
    await expect(page.locator("text=3 (1) >> visible=true").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Stakes results" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sales history" })).toBeVisible();
    await expect(page.getByRole("link", { name: "View catalog page" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pedigree" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Produce record" })).toBeVisible();
    await expect(page.getByText("Tariff Account")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trainer and owner history" })).toBeVisible();
    await expect(page.getByText("Sire: Shanghai Bobby")).toBeVisible();
    await expect(page.getByText("not on file here")).toHaveCount(0);
    await expect(page.getByText("Is Shanghai Tariff racing")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Nominations" })).toHaveCount(0);
    await expect(page.locator(".hc-career").getByText("0-0-0")).toHaveCount(0);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `overflow ${width}`).toBeLessThanOrEqual(1);
    await page.locator(".hc-career").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${ART}/horse-career-${width}.png` });
    await page.getByRole("heading", { name: "Career by year" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${ART}/horse-career-${width}-seasons.png` });
    await page.getByRole("heading", { name: "Pedigree" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${ART}/horse-career-${width}-pedigree.png` });
  }
});

test("unknown, pending, not found, and error career states stay honest", async ({ page }) => {
  await mock(page, { ...shanghai, careerSummary: undefined, seasons: [], stakes: [], sales: [], catalog: false, stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null } });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByText("Not loaded yet").first()).toBeVisible();
  await expect(page.getByText("$0")).toHaveCount(0);

  await mock(page, { ...shanghai, careerSummary: { status: "pending" } });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByText("Looking up race record…").first()).toBeVisible();

  await mock(page, { ...shanghai, careerSummary: { status: "not_found" } });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByText("Race record not found").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Add race record" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();

  await mock(page, { ...shanghai, careerSummary: { status: "error", statusReason: "The public lookup timed out." } });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByText("The public lookup timed out.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
});
