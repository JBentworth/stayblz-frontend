import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "admin" };
const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Sample Mare",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2018,
  color: "Bay",
  sire: "Into Mischief",
  dam: "Leslie's Lady",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  visibility: "members",
  coverImageId: "",
  imageCount: 0,
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  mine: true,
};

async function install(page: Page, listing: "ok" | "missing-horse" | "missing-route" | "slow" = "ok") {
  const runs: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: {} });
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
      runs.push(route.request().postDataJSON());
      if (listing === "missing-horse") {
        return route.fulfill({ status: 404, json: { error: "That horse was not found.", code: "horse_not_found" } });
      }
      if (listing === "missing-route") {
        return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      }
      if (listing === "slow") await new Promise((resolve) => setTimeout(resolve, 400));
      const body = route.request().postDataJSON() as { kind?: string };
      return route.fulfill({
        json: {
          title: body.kind === "syndicate" ? "Syndicate update" : "Sale listing",
          body:
            body.kind === "syndicate"
              ? "Sample Mare worked well this morning."
              : "Sample Mare is a Thoroughbred by Into Mischief.",
          highlights: ["Unraced mare by Into Mischief"],
          facts: [{ label: "Sire", value: "Into Mischief", source: "Stayblz" }],
          sources: ["Stayblz"],
          notChecked: ["vet"],
        },
      });
    }
    if (path === "/api/horses/lookup-public") return route.fulfill({ json: { matched: false } });
    if (path === "/api/marketplace/listings" && method === "GET") return route.fulfill({ json: { listings: [], more: false } });
    if (path === "/api/marketplace/limits") return route.fulfill({ json: { videoBytes: 100 * 1024 * 1024, videoSeconds: 180, photos: 8, videos: 3, documents: 5 } });
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
          person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
        },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [horse], restricted: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path === "/api/community/feed" || path === "/api/community/feed/new" || path.endsWith("/posts")) {
      return route.fulfill({ json: { posts: [], next: null, count: 0 } });
    }
    return route.fulfill({ json: {} });
  });
  return { runs };
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("marketplace listing form drafts a description and never publishes it", async ({ page }) => {
  const api = await install(page, "slow");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const write = dialog.getByRole("button", { name: "Write description with Stayblz AI" });
  await expect(write).toBeVisible();
  await expect(write).not.toContainText("$");
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await write.click();
  await expect(dialog.getByText("Writing description…").first()).toBeVisible();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("Sample Mare is a Thoroughbred by Into Mischief.");
  await expect(dialog.getByText("Draft only — review before posting")).toBeVisible();
  await expect(dialog.getByText("Stayblz").first()).toBeVisible();
  await expect(dialog.getByText("Unraced mare by Into Mischief")).toBeVisible();
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", kind: "listing" });
  await expect(dialog.getByRole("button", { name: "Publish listing" })).toBeVisible();
});

test("a listing 404 for a missing horse shows the server error", async ({ page }) => {
  await install(page, "missing-horse");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await dialog.getByRole("button", { name: "Write description with Stayblz AI" }).click();
  await expect(dialog.getByText("That horse was not found.")).toBeVisible();
  await expect(dialog.getByText("This Stayblz AI workflow isn't on this server yet")).toHaveCount(0);
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("");
});

test("a missing listing route still says the workflow is not on this server", async ({ page }) => {
  await install(page, "missing-route");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await dialog.getByRole("button", { name: "Write description with Stayblz AI" }).click();
  await expect(dialog.getByText("This Stayblz AI workflow isn't on this server yet. Nothing was generated.")).toBeVisible();
});

test("feed composer drafts a syndicate update after a horse is tagged", async ({ page }) => {
  const api = await install(page);
  await page.goto("/community");
  await page.getByLabel("Write a post").click();
  await expect(page.getByRole("button", { name: "Draft update with Stayblz AI" })).toHaveCount(0);
  await page.getByRole("button", { name: "Tag one of your horses" }).click();
  await page.getByRole("option", { name: "Sample Mare" }).click();
  const draft = page.getByRole("button", { name: "Draft update with Stayblz AI" });
  await expect(draft).toBeVisible();
  await expect(draft).not.toContainText("$");
  await draft.click();
  await expect(page.getByLabel("Write a post")).toHaveValue("Sample Mare worked well this morning.");
  await expect(page.getByText("Draft only — review before posting")).toBeVisible();
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", sire: "Into Mischief", dam: "Leslie's Lady", horseId: HORSE, kind: "syndicate" });
  await expect(page.getByRole("button", { name: "Post" })).toBeVisible();
});

test("share horse to feed drafts a caption without posting it", async ({ page }) => {
  const api = await install(page);
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue("Sample Mare worked well this morning.");
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", horseId: HORSE, kind: "syndicate" });
  await expect(dialog.getByRole("button", { name: "Share to Feed" })).toBeVisible();
});

test("listing draft controls fit phone and desktop", async ({ page }) => {
  await install(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/marketplace");
    await page.getByRole("button", { name: "List a horse" }).first().click();
    const dialog = page.getByRole("dialog", { name: "List a horse" });
    await dialog.getByLabel("Horse name").fill("Sample Mare");
    await dialog.getByRole("button", { name: "Write description with Stayblz AI" }).click();
    await expect(dialog.getByLabel(/^Description/)).toHaveValue("Sample Mare is a Thoroughbred by Into Mischief.");
    expect(await overflow(page), `marketplace ${width}`).toBeLessThanOrEqual(1);
    const tap = await dialog.getByRole("button", { name: "Write description with Stayblz AI" }).boundingBox();
    expect(tap!.height).toBeGreaterThanOrEqual(44);
    expect(tap!.width).toBeGreaterThanOrEqual(44);
  }
});
