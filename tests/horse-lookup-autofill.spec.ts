import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "admin" };

const POOLBOY = {
  horseName: "KCross Poolboy",
  matched: true,
  suggestions: [
    { field: "breed", suggested: "Quarter Horse", source: "Equibase", blank: true },
    { field: "sex", suggested: "Gelding", source: "Equibase" },
    { field: "color", suggested: "Sorrel", source: "Equibase" },
    { field: "foalingYear", suggested: "2019", source: "Equibase" },
    { field: "foaledIn", suggested: "OK", source: "Equibase" },
    { field: "breeder", suggested: "K Cross Farms", source: "Stud farm" },
    { field: "sire", suggested: "Poolboy", source: "Equibase" },
    { field: "dam", suggested: "KCross Dream", source: "Equibase" },
    { field: "damSire", suggested: "First Down Dash", source: "Equibase" },
    { field: "owner", suggested: "K Cross Racing", source: "Equibase" },
    { field: "trainer", suggested: "A. Trainer", source: "FormFav" },
    { field: "careerRecord", suggested: "12-4-3-2", source: "Equibase" },
    { field: "careerEarnings", suggested: "$186,420", source: "Equibase" },
    { field: "peakSpeedFigure", suggested: "98", source: "FormFav" },
  ],
  profileFields: {
    breed: "Quarter Horse",
    sex: "Gelding",
    color: "Sorrel",
    foalingDate: "2019-04-12",
    foalingYear: 2019,
    foaledIn: "OK",
    breeder: "K Cross Farms",
    sire: "Poolboy",
    dam: "KCross Dream",
    damSire: "First Down Dash",
    owner: "K Cross Racing",
    trainer: "A. Trainer",
    jockey: "J. Rider",
    careerRecord: "12-4-3-2",
    careerEarnings: "$186,420",
    peakSpeedFigure: "98",
  },
  facts: [
    { label: "Breed", value: "Quarter Horse", source: "Equibase" },
    { label: "Sire", value: "Poolboy", source: "Equibase" },
    { label: "Breeder", value: "K Cross Farms", source: "Stud farm" },
  ],
  raceHistory: [
    { date: "2024-05-18", track: "Los Alamitos", race: "Grade 1 Derby", finish: "1", speedFigure: "98", chartUrl: "https://www.equibase.com/premium/eqbPDFChart.cfm?RACE=1" },
  ],
  suggestedBio: "KCross Poolboy is a 2019 Quarter Horse gelding by Poolboy out of KCross Dream.",
  referenceLinks: [
    { label: "Equibase", url: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1" },
    { label: "Stud farm", url: "https://www.example.com/kcross" },
  ],
  sources: ["Equibase", "FormFav", "Stud farm"],
};

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Sample Mare",
  breed: "Thoroughbred",
  sex: "",
  foaledYear: null,
  color: "",
  sire: "Into Mischief",
  dam: "",
  damSire: "",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  stateBred: "",
  owned: false,
  registryDocumented: false,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: "",
  images: [],
  records: [],
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
};

type LookupMode = "rich" | "empty" | "error";

function lookupBody(mode: LookupMode) {
  if (mode === "empty") return { matched: false, horseName: "", suggestions: [], profileFields: {}, facts: [], raceHistory: [], suggestedBio: "", referenceLinks: [], sources: [] };
  if (mode === "error") return { error: "Public records are unavailable.", code: "lookup_failed" };
  return POOLBOY;
}

async function install(page: Page, mode: LookupMode) {
  const created: unknown[] = [];
  const patches: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => fulfill(route, mode, created, patches));
  return { created, patches };
}

function fulfill(route: Route, mode: LookupMode, created: unknown[], patches: unknown[]) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
  if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return json({ user, passSeconds: 3600 });
  if (path === "/api/features") return json({ catalogLookup: true, catalogAnyHorse: true });
  if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
  if (path === "/api/inventory" && method === "GET") return json({ items: [] });
  if (path === "/api/inventory" && method === "POST") {
    created.push(route.request().postDataJSON());
    return json({ item: { id: "inv-1", ...(route.request().postDataJSON() as object) } });
  }
  if (path === "/api/horses/lookup-public" && method === "POST") {
    if (mode === "error") return json(lookupBody(mode), 500);
    return json(lookupBody(mode));
  }
  if (path === "/api/community/me") {
    return json({ settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true } });
  }
  if (path === `/api/community/people/${ME}/horses`) return json({ horses: [horse], restricted: false });
  if (path === "/api/community/horses" && method === "POST") {
    created.push(route.request().postDataJSON());
    const body = route.request().postDataJSON() as Record<string, unknown>;
    return json({ horse: { ...horse, ...body, id: HORSE, name: body.name, images: [], records: [], owner: horse.owner }, shared: false });
  }
  if (path === `/api/community/horses/${HORSE}` && method === "GET") return json({ horse });
  if (path === `/api/community/horses/${HORSE}` && method === "PATCH") {
    patches.push(route.request().postDataJSON());
    const body = route.request().postDataJSON() as Record<string, unknown>;
    return json({ horse: { ...horse, ...body } });
  }
  if (path === `/api/community/horses/${HORSE}/records` && method === "POST") {
    return json({ record: { id: "race-1", raceDate: "2024-05-18", track: "Los Alamitos", raceName: "Grade 1 Derby", distance: "", surface: "", finish: 1, fieldSize: null, earningsCents: 0, notes: "Speed figure 98" }, stats: horse.stats, shared: false });
  }
  if (path === `/api/horses/${HORSE}/public-facts` && method === "POST") return json(POOLBOY);
  if (path.endsWith("/posts")) return json({ posts: [], next: null });
  if (path.includes("/catalog-pages")) return json({ pages: [], suggested: [] });
  if (path.includes("/sales-history")) return json({ rows: [] });
  if (path === "/api/search/catalog") return json({ results: [], suggestions: [], resolveStatus: "miss" });
  if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
  if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
  if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
  return json({});
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const nodes = [document.documentElement, document.querySelector(".cm-sheet"), document.querySelector(".horse-editor"), document.querySelector(".pf-found")].filter((node): node is HTMLElement => node instanceof HTMLElement);
    return Math.max(0, ...nodes.map((node) => node.scrollWidth - node.clientWidth));
  });
}

test("adding a horse fills blank fields from public records and can undo them", async ({ page }) => {
  await install(page, "rich");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByRole("button", { name: "Find & fill horse info" })).toBeVisible();
  await dialog.getByLabel("Colour").fill("Bay");
  await dialog.getByLabel("Registered name").fill("KCross Poolboy");
  await dialog.getByRole("button", { name: "Find & fill horse info" }).click();
  await expect(dialog.getByRole("heading", { name: "Public profile found" })).toBeVisible();
  await expect(dialog.getByText("Looking up public records…")).toHaveCount(0);
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Poolboy");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("KCross Dream");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.locator("#horse-field-foaledYear")).toHaveValue("2019");
  await expect(dialog.getByRole("radio", { name: "Gelding" })).toBeChecked();
  await expect(dialog.getByText("Equibase").first()).toBeVisible();
  await expect(dialog.getByText("FormFav").first()).toBeVisible();
  await expect(dialog.getByText("Stud farm").first()).toBeVisible();
  await expect(dialog.getByText("K Cross Farms")).toBeVisible();
  await dialog.getByRole("button", { name: /Race history/ }).click();
  await expect(dialog.getByText("Los Alamitos")).toBeVisible();
  await expect(dialog.getByText(/Speed 98/)).toBeVisible();
  const chart = dialog.getByRole("link", { name: "Chart" });
  await expect(chart).toHaveAttribute("target", "_blank");
  await expect(dialog.getByRole("link", { name: "Equibase" })).toHaveAttribute("target", "_blank");
  await dialog.getByRole("button", { name: "Undo auto-fill" }).click();
  await expect(dialog.getByRole("heading", { name: "Public profile found" })).toHaveCount(0);
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("");
});

test("a miss or a failed lookup stays quiet and saving still works", async ({ page }) => {
  const api = await install(page, "empty");
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Unknown Horse");
  await dialog.getByRole("button", { name: "Find & fill horse info" }).click();
  await expect(dialog.getByText("No public records found yet — you can fill in the details below.")).toBeVisible();
  await dialog.getByRole("button", { name: "Save & add photos" }).click();
  await expect.poll(() => api.created.length).toBe(1);
  expect(api.created[0]).toMatchObject({ name: "Unknown Horse" });

  await install(page, "error");
  await page.goto("/account/horses?edit=new");
  const again = page.getByRole("dialog", { name: "Add a horse" });
  await again.getByLabel("Registered name").fill("Missing Horse");
  await again.getByRole("button", { name: "Find & fill horse info" }).click();
  await expect(again.getByText("No public records found yet — you can fill in the details below.")).toBeVisible();
  await expect(again.getByRole("button", { name: "Save & add photos" })).toBeEnabled();
});

test("the add-horse public profile fits phone and desktop", async ({ page }) => {
  await install(page, "rich");
  await mkdir(ART, { recursive: true });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/account/horses?edit=new");
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    await dialog.getByLabel("Registered name").fill("KCross Poolboy");
    await dialog.getByRole("button", { name: "Find & fill horse info" }).click();
    await expect(dialog.getByRole("heading", { name: "Public profile found" })).toBeVisible();
    await dialog.getByRole("button", { name: /Race history/ }).click();
    await expect(dialog.getByText("Los Alamitos")).toBeVisible();
    expect(await overflow(page), `add ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/horse-lookup-add-${width}.png`, fullPage: true });
  }
});

test("inventory add horse uses the same public lookup", async ({ page }) => {
  await install(page, "rich");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("KCross Poolboy");
  await dialog.getByRole("button", { name: "Find & fill horse info" }).click();
  await expect(dialog.getByRole("heading", { name: "Public profile found" })).toBeVisible();
  await expect(dialog.getByLabel("Breed", { exact: true })).toHaveValue("Quarter Horse");
  await expect(dialog.getByLabel("Sex", { exact: true })).toHaveValue("Gelding");
  await expect(dialog.getByLabel("Age", { exact: true })).toHaveValue("7");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test("fill from public info shows race history, reference links, and richer facts", async ({ page }) => {
  const api = await install(page, "rich");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: "Fill from public info" }).click();
  await expect(page.getByRole("heading", { name: "Fill from public info" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Breeder/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Career record/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Peak speed figure/ })).toBeVisible();
  await expect(page.getByText("Stud farm").first()).toBeVisible();
  await page.getByRole("button", { name: /Race history/ }).click();
  await expect(page.getByText("Los Alamitos · Grade 1 Derby", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Equibase" })).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: "Save selected fields" }).click();
  await expect.poll(() => api.patches.length).toBe(1);
  const patch = api.patches[0] as { description?: string; sire?: string; dam?: string };
  expect(patch.description || "").toContain("KCross Poolboy");
  expect(patch.description || "").toContain("Breeder: K Cross Farms");
  expect(patch.sire).toBe("Into Mischief");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});
