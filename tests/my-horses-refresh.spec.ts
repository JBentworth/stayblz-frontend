import { expect, test, type Page, type Route } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "admin" };

type HorseRow = {
  id: string;
  ownerId: string;
  name: string;
  breed: string;
  sex: string;
  foaledYear: number | null;
  color: string;
  sire: string;
  dam: string;
  damSire: string;
  status: string;
  trainer: string;
  location: string;
  description: string;
  visibility: string;
  coverImageId: string | null;
  imageCount: number;
  stats: { starts: number; wins: number; places: number; shows: number; earningsCents: number; lastRace: string | null };
  mine: boolean;
  role: string;
  images: unknown[];
  records: unknown[];
  owner: { id: string; name: string; headline: string; isFollowing: boolean; me: boolean };
};

function horseFrom(body: Record<string, unknown>, id: string): HorseRow {
  return {
    id,
    ownerId: ME,
    name: String(body.name || "New Horse"),
    breed: String(body.breed || ""),
    sex: String(body.sex || ""),
    foaledYear: typeof body.foaledYear === "number" ? body.foaledYear : null,
    color: String(body.color || ""),
    sire: String(body.sire || ""),
    dam: String(body.dam || ""),
    damSire: String(body.damSire || ""),
    status: String(body.status || "racing"),
    trainer: String(body.trainer || ""),
    location: String(body.location || ""),
    description: String(body.description || ""),
    visibility: String(body.visibility || "inherit"),
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine: true,
    role: "lead",
    images: [],
    records: [],
    owner: { id: ME, name: "Demo Owner", headline: "", isFollowing: false, me: true },
  };
}

async function install(page: Page) {
  const horses: HorseRow[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => fulfill(route, horses));
  return { horses };
}

async function fulfill(route: Route, horses: HorseRow[]) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
  if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return json({ user, passSeconds: 3600 });
  if (path === "/api/features") return json({ horseAiFill: true });
  if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
  if (path === "/api/horses/lookup-public" && method === "POST") {
    return json({ matched: false, horseName: "", suggestions: [], profileFields: {}, facts: [], raceHistory: [], suggestedBio: "", referenceLinks: [], sources: [] });
  }
  if (path === "/api/community/me") {
    return json({
      settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
      person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: horses.length, starts: 0, wins: 0, earningsCents: 0, followers: 2, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
    });
  }
  if (path === `/api/community/people/${ME}/horses`) return json({ horses, restricted: false });
  if (path === "/api/community/horses" && method === "POST") {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    const created = horseFrom(body, `horse-${horses.length + 1}`);
    horses.unshift(created);
    return json({ horse: created, shared: false });
  }
  const horseMatch = path.match(/^\/api\/community\/horses\/([^/]+)$/);
  if (horseMatch && method === "GET") {
    const horse = horses.find((row) => row.id === horseMatch[1]);
    return horse ? json({ horse }) : json({ error: "Horse not found." }, 404);
  }
  if (horseMatch && method === "PATCH") {
    const horse = horses.find((row) => row.id === horseMatch[1]);
    if (!horse) return json({ error: "Horse not found." }, 404);
    Object.assign(horse, route.request().postDataJSON() as object);
    return json({ horse });
  }
  if (path.endsWith("/remove") && method === "POST") {
    const id = path.split("/")[4];
    const index = horses.findIndex((row) => row.id === id);
    if (index >= 0) horses.splice(index, 1);
    return json({ ok: true });
  }
  if (path === "/api/community/horse-invites") return json({ invites: [] });
  if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
  if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
  if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
  if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [] });
  return json({});
}

async function overflow(page: Page) {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
}

test("creating a horse updates My horses without a reload", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Midnight Ledger");
  await expect(dialog.getByText("No public records found yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Save & add photos" }).click();
  await expect(page.locator(".cm-horse h3")).toHaveText("Midnight Ledger");
  await expect(page.locator(".cm-summary-stats dd").first()).toHaveText("1");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog", { name: "Midnight Ledger" })).toHaveCount(0);
  await expect(page.locator(".cm-summary-stats dd").first()).toHaveText("1");
  await expect(page.getByRole("heading", { name: "Midnight Ledger" })).toBeVisible();
  await expect(page.getByText("Add your first horse")).toHaveCount(0);
});

test("editing and removing a horse updates My horses in place", async ({ page }) => {
  const api = await install(page);
  api.horses.push(horseFrom({ name: "Midnight Ledger", sire: "Tapit" }, "horse-1"));
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Midnight Ledger" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Edit Midnight Ledger" }).click();
  const dialog = page.getByRole("dialog", { name: "Midnight Ledger" });
  await dialog.getByLabel("Registered name").fill("Midnight Ledger Too");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("heading", { name: "Midnight Ledger Too" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Midnight Ledger Too" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Midnight Ledger Too" }).click();
  await page.getByRole("dialog", { name: "Midnight Ledger Too" }).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove horse" }).click();
  await expect(page.getByRole("heading", { name: "Midnight Ledger Too" })).toHaveCount(0);
  await expect(page.getByText("Add your first horse")).toBeVisible();
  await expect(page.locator(".cm-summary-stats dd").first()).toHaveText("0");
});

test("About accepts a multi-sentence bio past 1,200 characters", async ({ page }) => {
  await install(page);
  const about = `Midnight Ledger is a bay runner with a quiet stall manner.\n\n${"He trains kindly and keeps his action even on a long work. ".repeat(24)}`.trim();
  expect(about.length).toBeGreaterThan(1200);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/account/horses?edit=new");
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    const field = dialog.locator("#horse-field-description");
    await expect(field).toBeVisible({ timeout: 20_000 });
    await expect(field).toHaveAttribute("maxlength", "4000");
    await field.fill(about);
    await expect(field).toHaveValue(about);
    const box = await field.boundingBox();
    expect(box?.height ?? 0, `about height ${width}`).toBeGreaterThanOrEqual(150);
    expect(await overflow(page), `about overflow ${width}`).toBeLessThanOrEqual(1);
  }
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses?edit=new");
  const dark = page.getByRole("dialog", { name: "Add a horse" }).locator("#horse-field-description");
  await dark.fill(about);
  await expect(dark).toHaveValue(about);
  expect(await overflow(page), "about overflow dark 390").toBeLessThanOrEqual(1);
});

test("AI Fill preview keeps a long About", async ({ page }) => {
  const about = `Perfect Practice is a 2018 Quarter Horse mare by One Famous Eagle.\n\n${"She won at Los Alamitos and stayed sound in training. ".repeat(22)}`.trim();
  expect(about.length).toBeGreaterThan(1200);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/horses/ai-fill" && route.request().method() === "POST") {
      return route.fulfill({
        json: {
          matched: true,
          partial: false,
          profile: {
            name: "Perfect Practice",
            breed: "Quarter Horse",
            sex: "mare",
            foaledYear: 2018,
            color: "Sorrel",
            sire: "One Famous Eagle",
            dam: "Cashing In",
            damSire: "First Down Dash",
            status: null,
            trainer: null,
            location: null,
            stateBred: "TX",
            inFoalTo: null,
            coverDate: null,
            description: about,
          },
          filledFields: ["description"],
          missingFields: [],
          sources: ["https://www.example.com/perfect-practice"],
          note: null,
        },
      });
    }
    return fulfill(route, []);
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await dialog.getByRole("button", { name: /^AI Fill/ }).click();
  await expect(dialog.locator("#horse-field-description")).toHaveValue(about);
  await expect(page.locator(".haf-filled")).toContainText("Perfect Practice is a 2018 Quarter Horse mare");
  await expect(page.locator(".haf-filled")).toContainText("She won at Los Alamitos");
});
