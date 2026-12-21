import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "admin" };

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

async function install(page: Page, listing: "ok" | "missing-horse" | "missing-route") {
  const patches: unknown[] = [];
  const records: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } });
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          subscribed: true,
          complimentary: true,
          hasConsent: true,
          hasPaymentMethod: true,
          usage: { used: 1, included: 100, remaining: 99, overage: 0, byFeature: [] },
        },
      });
    }
    if (path === "/api/ai/usage") return route.fulfill({ json: { used: 1, included: 100, remaining: 99, overage: 0 } });
    if (path === "/api/ai/listing" && method === "POST") {
      if (listing === "missing-horse") {
        return route.fulfill({ status: 404, json: { error: "That horse was not found.", code: "horse_not_found" } });
      }
      if (listing === "missing-route") {
        return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      }
      return route.fulfill({
        json: {
          title: "Sale listing",
          body: "Sample Mare is a Thoroughbred by Into Mischief.",
          highlights: ["Unraced mare by Into Mischief"],
          facts: [{ label: "Sire", value: "Into Mischief", source: "Stayblz" }],
          sources: ["Stayblz"],
          notChecked: ["vet", "sales"],
        },
      });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true } } });
    }
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [horse], restricted: false } });
    if (path === `/api/community/horses/${HORSE}` && method === "GET") return route.fulfill({ json: { horse } });
    if (path === `/api/community/horses/${HORSE}` && method === "PATCH") {
      patches.push(route.request().postDataJSON());
      const body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ json: { horse: { ...horse, ...body } } });
    }
    if (path === `/api/community/horses/${HORSE}/records` && method === "POST") {
      records.push(route.request().postDataJSON());
      return route.fulfill({
        json: {
          record: { id: "race-1", raceDate: "2024-06-01", track: "Churchill Downs", raceName: "Allowance", distance: "", surface: "dirt", finish: 1, fieldSize: 8, earningsCents: 0, notes: "" },
          stats: horse.stats,
          shared: false,
        },
      });
    }
    if (path === `/api/horses/${HORSE}/public-facts` && method === "POST") {
      return route.fulfill({
        json: {
          facts: [
            { field: "sire", label: "Sire", value: "Into Mischief", source: "Equibase" },
            { field: "dam", label: "Dam", value: "Leslie's Lady", source: "Equibase" },
            { field: "foaledYear", label: "Foal year", value: "2018", source: "Catalog" },
          ],
          raceRecords: [{ raceDate: "2024-06-01", track: "Churchill Downs", raceName: "Allowance", finish: 1, source: "Chart" }],
          sources: ["Equibase", "Catalog", "Chart"],
        },
      });
    }
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/catalog-pages")) return route.fulfill({ json: { pages: [], suggested: [] } });
    if (path.includes("/sales-history")) return route.fulfill({ json: { rows: [] } });
    if (path === "/api/search/catalog") return route.fulfill({ json: { results: [], suggestions: [], resolveStatus: "miss" } });
    return route.fulfill({ json: {} });
  });
  return { patches, records };
}

test("listing drawer shows highlights, public facts, copy, and notChecked", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await install(page, "ok");
  await page.goto(`/ai?tool=listing&horse=Sample%20Mare&horseId=${HORSE}&sire=Into%20Mischief`);
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect(page.getByText("Sample Mare is a Thoroughbred by Into Mischief.")).toBeVisible();
  await expect(page.getByText("Highlights")).toBeVisible();
  await expect(page.getByText("Unraced mare by Into Mischief")).toBeVisible();
  await expect(page.getByText("Public facts found")).toBeVisible();
  await expect(page.getByText("Into Mischief").first()).toBeVisible();
  await expect(page.getByText("Stayblz").first()).toBeVisible();
  await expect(page.getByText("Not checked").first()).toBeVisible();
  await expect(page.getByText("Vet")).toBeVisible();
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Draft copied.")).toBeVisible();
});

test("a listing 404 for a missing horse shows the server error", async ({ page }) => {
  await install(page, "missing-horse");
  await page.goto(`/ai?tool=listing&horse=Sample%20Mare&horseId=${HORSE}`);
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect(page.getByText("That horse was not found.")).toBeVisible();
  await expect(page.getByText("This Stayblz AI workflow isn't on this server yet")).toHaveCount(0);
});

test("a missing listing route still says the workflow is not on this server", async ({ page }) => {
  await install(page, "missing-route");
  await page.goto(`/ai?tool=listing&horse=Sample%20Mare`);
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect(page.getByText("This Stayblz AI workflow isn't on this server yet. Nothing was generated.")).toBeVisible();
});

test("owner can fill blank public facts and leave a filled sire unchecked", async ({ page }) => {
  const api = await install(page, "ok");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: "Fill from public info" }).click();
  await expect(page.getByRole("heading", { name: "Fill from public info" })).toBeVisible();
  const sire = page.getByRole("button", { name: /Sire/ });
  const dam = page.getByRole("button", { name: /Dam/ });
  await expect(sire).toHaveAttribute("aria-pressed", "false");
  await expect(dam).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Equibase").first()).toBeVisible();
  await page.getByRole("button", { name: "Save selected fields" }).click();
  await expect.poll(() => api.patches.length).toBe(1);
  expect(api.patches[0]).toMatchObject({ dam: "Leslie's Lady", foaledYear: 2018, sire: "Into Mischief" });
  await expect.poll(() => api.records.length).toBe(1);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(1);
});

test("the horse editor offers Fill from public info", async ({ page }) => {
  await install(page, "ok");
  await page.goto(`/account/horses?edit=${HORSE}`);
  await expect(page.getByRole("button", { name: "Fill from public info" })).toBeVisible();
  await page.getByRole("button", { name: "Fill from public info" }).click();
  await expect(page.getByRole("heading", { name: "Fill from public info" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dam/ })).toHaveAttribute("aria-pressed", "true");
});

test("listing and public-facts screens fit phone and desktop", async ({ page }) => {
  await install(page, "ok");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/community/horses/${HORSE}`);
    await expect(page.getByRole("button", { name: "Fill from public info" })).toBeVisible();
    await expect(page.getByText("No catalog page found yet")).toBeVisible();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, `profile ${width}`).toBeLessThanOrEqual(1);
    await mkdir(ART, { recursive: true });
    await page.screenshot({ path: `${ART}/public-facts-profile-${width}.png`, fullPage: true });
  }
});

test("public facts empty state never says No results", async ({ page }) => {
  await install(page, "ok");
  await page.route(`**/api/horses/${HORSE}/public-facts`, (route) => route.fulfill({ json: { facts: [], raceRecords: [], sources: [] } }));
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: "Fill from public info" }).click();
  await expect(page.getByText("No public records match Sample Mare yet.")).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
});
