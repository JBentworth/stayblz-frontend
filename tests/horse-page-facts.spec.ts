import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const TB = "33333333-3333-4333-8333-333333333333";
const OPEN = "44444444-4444-4444-8444-444444444444";
const ART = "/opt/cursor/artifacts";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };

function horse(id: string, breed: string, linked: boolean) {
  return {
    id,
    ownerId: ME,
    name: breed === "Quarter Horse" ? "One Famous Star" : "Practical Joke",
    breed,
    sex: "mare",
    foaledYear: 2010,
    color: "Sorrel",
    sire: "Famous",
    dam: "Star",
    status: "racing",
    trainer: "",
    location: "Oklahoma",
    description: "",
    owned: false,
    registryDocumented: false,
    mine: true,
    role: "lead",
    visibility: "members",
    coverImageId: "",
    images: [],
    stats: { starts: 2, wins: 1, places: 0, shows: 0, earningsCents: 92351700, lastRace: "2024-06-01" },
    records: [
      {
        id: "race-1",
        raceDate: "2024-06-01",
        track: "Los Alamitos",
        raceName: "Allowance",
        distance: "350y",
        surface: "dirt",
        finish: 1,
        fieldSize: 8,
        earningsCents: 2000000,
        notes: "",
      },
      {
        id: "note-1",
        raceDate: "2024-01-01",
        track: "",
        raceName: "Life Time Earnings",
        distance: "",
        surface: "dirt",
        finish: null,
        fieldSize: null,
        earningsCents: 92912000,
        notes: "",
        earningsSummary: true,
      },
    ],
    raceData: linked
      ? { name: breed === "Quarter Horse" ? "One Famous Star" : "Practical Joke", code: "gallops", runnerId: null, linkedAt: "2024-01-01T00:00:00.000Z", syncedAt: null, alertsOn: true }
      : null,
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  };
}

const earningsPost = {
  id: "post-earn",
  kind: "result",
  body: "",
  result: {
    raceDate: "2024-01-01",
    track: "",
    raceName: "Life Time Earnings",
    distance: "",
    surface: "dirt",
    finish: null,
    fieldSize: null,
    earningsCents: 92912000,
  },
  visibility: "members",
  createdAt: "2024-01-02T00:00:00.000Z",
  editedAt: null,
  mine: true,
  author: { id: ME, name: "Demo Owner", headline: "Owner" },
  horse: { id: QH, name: "One Famous Star", breed: "Quarter Horse", status: "racing", coverImageId: null },
  images: [],
  likes: 0,
  liked: false,
  comments: 0,
};

const dnfPost = {
  ...earningsPost,
  id: "post-dnf",
  kind: "result",
  result: { ...earningsPost.result, raceName: "The Los Alamitos", finish: null, earningsCents: 0 },
};

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: false, catalogAnyHorse: false, nominationsCalendar: false, workoutVideos: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: horse(QH, "Quarter Horse", true) } });
    if (path === `/api/community/horses/${TB}`) return route.fulfill({ json: { horse: horse(TB, "Thoroughbred", true) } });
    if (path === `/api/community/horses/${OPEN}`) return route.fulfill({ json: { horse: horse(OPEN, "Quarter Horse", false) } });
    if (path === `/api/community/horses/${QH}/posts`) return route.fulfill({ json: { posts: [earningsPost, dnfPost], next: null } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/stayblz-data/formfav/horses")) {
      const codes = url.searchParams.get("codes") ?? "";
      expect(codes).toBe("gallops");
      expect(codes).not.toContain("harness");
      return route.fulfill({
        json: {
          records: [{
            name: "One Famous Star",
            code: "gallops",
            countries: ["us"],
            trainer: "Test",
            starts: 4,
            lastStart: null,
            nextEntry: null,
          }],
          offset: 0,
          limit: 12,
          total: 1,
        },
      });
    }
    if (path.includes("/stayblz-data/formfav/older")) return route.fulfill({ json: { query: "", records: [] } });
    return route.fulfill({ json: {} });
  });
}

test("quarter horse race data, earnings, and earnings notes stay accurate", async ({ page }) => {
  test.setTimeout(120_000);
  await mkdir(ART, { recursive: true });
  await install(page);

  for (const width of [390, 768, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    await page.goto(`/community/horses/${QH}`);
    await expect(page.getByRole("heading", { name: "One Famous Star", exact: true })).toBeVisible();
    const race = page.locator(".cm-race-data");
    await expect(race).toContainText("Quarter Horses");
    await expect(race).not.toContainText("Thoroughbreds");
    const earnings = page.locator(".cm-big-stats");
    await expect(earnings.getByText("$923,517")).toBeVisible();
    await expect(earnings.getByText("$929,120")).toHaveCount(0);
    const history = page.getByRole("region", { name: "Performance history" });
    await expect(history.getByText("Allowance")).toBeVisible();
    await expect(history.getByText("Life Time Earnings")).toHaveCount(0);
    const update = page.locator(".cm-post").filter({ hasText: "Life Time Earnings" });
    await expect(update.getByText("Horse update")).toBeVisible();
    await expect(update.getByText("DNF")).toHaveCount(0);
    await expect(page.locator(".cm-post").filter({ hasText: "The Los Alamitos" }).getByText("DNF")).toBeVisible();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `${width}`).toBeLessThanOrEqual(1);
    const unlink = race.getByRole("button", { name: "Unlink race data" });
    const box = await unlink.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: `${ART}/horse-facts-${width}.png`, fullPage: true, animations: "disabled" });
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${TB}`);
  await expect(page.locator(".cm-race-data")).toContainText("Thoroughbreds");
  await expect(page.locator(".cm-race-data")).not.toContainText("Quarter Horses");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${OPEN}`);
  await page.getByRole("button", { name: "Link to a racing horse" }).click();
  const dialog = page.getByRole("dialog", { name: /Link One Famous Star/ });
  await expect(dialog.getByText("One Famous Star").first()).toBeVisible();
  await expect(dialog.getByText("Quarter Horses")).toBeVisible();
  await expect(dialog.getByText("Thoroughbreds")).toHaveCount(0);
  const link = dialog.getByRole("button", { name: "Link to One Famous Star" });
  const linkBox = await link.boundingBox();
  expect(Math.round(linkBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
});
