import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const UNLINKED = "d49a617d-039f-4920-be69-85b175479b4f";
const LINKED = "629cf432-2f99-4e9c-9e66-5e86b82a3da6";
const RACED = "33333333-3333-4333-8333-333333333333";

const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "member" };

function horse(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Quarter Horse",
    sex: "gelding",
    foaledYear: 2022,
    color: "Brown",
    sire: "Legyndary",
    dam: "Need A Dynasty",
    status: "resting",
    trainer: "",
    location: "Oklahoma",
    description: "",
    owned: false,
    registryDocumented: false,
    mine: true,
    role: "lead",
    visibility: "members",
    coverImageId: "",
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    images: [],
    records: [],
    raceData: null,
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
    ...extra,
  };
}

async function mock(page: Page, catalog: "miss" | "pending" | "late" | "drop" | "retry" | "supersede") {
  let catalogCalls = 0;
  const state = { retried: false };
  const started = Date.now();
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          catalogLookup: true,
          catalogAnyHorse: true,
          workoutVideos: false,
          nominationsCalendar: false,
          registryDocumentCenter: false,
          registryFilings: false,
        },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false } } });
    }
    if (path === `/api/community/horses/${UNLINKED}`) {
      return route.fulfill({ json: { horse: horse(UNLINKED, "Legyndary Dynasty") } });
    }
    if (path === `/api/community/horses/${LINKED}`) {
      return route.fulfill({
        json: {
          horse: horse(LINKED, "Hard to Politic", {
            sire: "Apollitical Jess",
            dam: "Hardtoget",
            raceData: { name: "Hard to Politic", code: "gallops", runnerId: 12, linkedAt: "2026-01-01T00:00:00.000Z", syncedAt: null, alertsOn: true },
          }),
        },
      });
    }
    if (path === `/api/community/horses/${RACED}`) {
      return route.fulfill({
        json: {
          horse: horse(RACED, "One Famous Star", {
            stats: { starts: 2, wins: 1, places: 0, shows: 0, earningsCents: 1200000, lastRace: "2024-06-01" },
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
                id: "race-2",
                raceDate: "2024-05-01",
                track: "Los Alamitos",
                raceName: "Allowance",
                distance: "350y",
                surface: "dirt",
                finish: 4,
                fieldSize: 8,
                earningsCents: 0,
                notes: "",
              },
            ],
          }),
        },
      });
    }
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) return route.fulfill({ json: { pages: [], suggested: [] } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") {
      catalogCalls += 1;
      const asked = new URL(route.request().url()).searchParams.get("name") ?? "";
      if (catalog === "drop") return route.fulfill({ status: 502, json: { error: "upstream" } });
      if (catalog === "retry") {
        if (!state.retried) return route.fulfill({ status: 502, json: { error: "upstream" } });
        return route.fulfill({ json: { q: asked, results: [], suggestions: [], resolveStatus: "miss" } });
      }
      if (catalog === "supersede") {
        if (asked === "Manual Match") {
          return route.fulfill({
            json: {
              q: asked,
              results: [{
                hipIndexId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                identity: "exact",
                displayName: "Manual Match",
                hip: "7",
                sale: "Manual Sale",
                sire: "Legyndary",
                dam: "Need A Dynasty",
                foalingYear: 2022,
                source: "index",
              }],
              suggestions: [],
              resolveStatus: "ready",
            },
          });
        }
        if (Date.now() - started < 16_000) {
          return route.fulfill({ json: { q: asked, results: [], suggestions: [], resolveStatus: "pending" } });
        }
        return route.fulfill({
          json: {
            q: asked,
            results: [{
              hipIndexId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
              identity: "exact",
              displayName: "Legyndary Dynasty",
              hip: "99",
              sale: "Late Auto Sale",
              sire: "Legyndary",
              dam: "Need A Dynasty",
              foalingYear: 2022,
              source: "index",
            }],
            suggestions: [],
            resolveStatus: "ready",
          },
        });
      }
      if (catalog === "pending") return route.fulfill({ json: { q: "x", results: [], suggestions: [], resolveStatus: "pending" } });
      if (catalog === "late") {
        if (catalogCalls < 3) return route.fulfill({ json: { q: "x", results: [], suggestions: [], resolveStatus: "pending" } });
        return route.fulfill({
          json: {
            q: "x",
            results: [{
              hipIndexId: "dbf70fb4-9b48-4e2e-9bdb-6ae8fb88a2b8",
              identity: "exact",
              displayName: "Legyndary Dynasty",
              hip: "42",
              sale: "Heritage Place Yearling",
              sire: "Legyndary",
              dam: "Need A Dynasty",
              foalingYear: 2022,
              source: "index",
            }],
            suggestions: [],
            resolveStatus: "ready",
          },
        });
      }
      return route.fulfill({ json: { q: "x", results: [], suggestions: [], resolveStatus: "miss" } });
    }
    return route.fulfill({ json: {} });
  });
  return state;
}

test("SB-130 unlinked horses show a neutral race record", async ({ page }) => {
  await mock(page, "miss");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${UNLINKED}`);
  await expect(page.getByRole("heading", { name: "Legyndary Dynasty", exact: true })).toBeVisible();
  await expect(page.getByText("No race record linked yet")).toBeVisible();
  await expect(page.locator(".cm-big-stats")).toHaveCount(0);
  await expect(page.getByText("0-0-0")).toHaveCount(0);
  await expect(page.locator(".cm-horse-hero-metrics").getByText("$0")).toHaveCount(0);
});

test("SB-130 linked unraced horses keep real zeros", async ({ page }) => {
  await mock(page, "miss");
  await page.goto(`/community/horses/${LINKED}`);
  await expect(page.getByRole("heading", { name: "Hard to Politic", exact: true })).toBeVisible();
  const stats = page.locator(".cm-big-stats");
  await expect(stats).toBeVisible();
  await expect(stats.getByText("Starts")).toBeVisible();
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("0");
  await expect(stats.locator("div").filter({ hasText: "Record" }).locator("dd")).toHaveText("0-0-0");
  await expect(stats.getByText("$0")).toBeVisible();
  await expect(page.getByText("No race record linked yet")).toHaveCount(0);
});

test("SB-130 recorded races keep the counted record", async ({ page }) => {
  await mock(page, "miss");
  await page.goto(`/community/horses/${RACED}`);
  await expect(page.getByRole("heading", { name: "One Famous Star", exact: true })).toBeVisible();
  const stats = page.locator(".cm-big-stats");
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("2");
  await expect(stats.locator("div").filter({ hasText: "Record" }).locator("dd")).toHaveText("1-0-0");
  await expect(stats.getByText("$12,000")).toBeVisible();
});

test("SB-130 a pending catalog lookup settles without a stuck spinner", async ({ page }) => {
  test.setTimeout(45_000);
  await mock(page, "pending");
  await page.goto(`/community/horses/${UNLINKED}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByText("Checking sale catalogs…")).toBeVisible();
  await expect(catalog.getByText("No catalog page found yet")).toBeVisible({ timeout: 20_000 });
  await expect(catalog.getByText("Checking sale catalogs…")).toHaveCount(0);
  await expect(catalog.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("SB-130 a catalog lookup that finishes after pending shows the match", async ({ page }) => {
  await mock(page, "late");
  await page.goto(`/community/horses/${UNLINKED}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByText("Heritage Place Yearling")).toBeVisible({ timeout: 15_000 });
  await expect(catalog.getByText("Checking sale catalogs…")).toHaveCount(0);
  await expect(catalog.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("SB-130 a dropped catalog lookup offers Try again", async ({ page }) => {
  test.setTimeout(45_000);
  const catalogState = await mock(page, "retry");
  await page.goto(`/community/horses/${UNLINKED}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20_000 });
  await expect(catalog.getByText("Sale catalogs could not be checked.")).toBeVisible();
  await expect(catalog.getByText("Checking sale catalogs…")).toHaveCount(0);
  await expect(catalog.getByText("No catalog page found yet")).toHaveCount(0);
  catalogState.retried = true;
  await catalog.getByRole("button", { name: "Try again" }).click();
  await expect(catalog.getByText("No catalog page found yet")).toBeVisible({ timeout: 10_000 });
  await expect(catalog.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("SB-130 a late quiet catalog result does not overwrite a newer manual search", async ({ page }) => {
  test.setTimeout(45_000);
  await mock(page, "supersede");
  await page.goto(`/community/horses/${UNLINKED}`);
  const catalog = page.locator(".sc-catalog-block");
  await expect(catalog.getByText("No catalog page found yet")).toBeVisible({ timeout: 20_000 });
  await catalog.getByRole("button", { name: "Search different catalog details" }).click();
  await catalog.getByLabel("Name").fill("Manual Match");
  await catalog.getByRole("button", { name: "Search", exact: true }).click();
  await expect(catalog.getByText("Manual Sale")).toBeVisible();
  await expect(catalog.getByText("Late Auto Sale")).toHaveCount(0);
  await page.waitForTimeout(6_000);
  await expect(catalog.getByText("Manual Sale")).toBeVisible();
  await expect(catalog.getByText("Late Auto Sale")).toHaveCount(0);
});
