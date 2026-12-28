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

const FULL_DESCRIPTION = [
  "Go Marfa Go is a Wyoming-bred runner with a steady work pattern.",
  "He has trained forwardly and is offered as a race prospect.",
].join("\n\n");

async function install(
  page: Page,
  listing: "ok" | "missing-horse" | "missing-route" | "slow" | "hang" | "fail-then-ok" | "headline-only" | "full-description" = "ok",
  theme: "light" | "dark" = "light",
) {
  const runs: unknown[] = [];
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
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
      if (listing === "hang") {
        await new Promise(() => undefined);
        return;
      }
      if (listing === "fail-then-ok" && runs.length === 1) {
        return route.fulfill({ status: 500, json: { error: "Stayblz AI couldn't finish that. Try again." } });
      }
      if (listing === "slow") await new Promise((resolve) => setTimeout(resolve, 400));
      const body = route.request().postDataJSON() as { kind?: string; notes?: string };
      if (listing === "full-description" || listing === "headline-only") {
        return route.fulfill({
          json: {
            title: "Go Marfa Go (Wyoming Bred)",
            headline: "Go Marfa Go (Wyoming Bred)",
            summary: "Go Marfa Go (Wyoming Bred)",
            description: listing === "full-description" ? FULL_DESCRIPTION : undefined,
            highlights: ["Wyoming Bred"],
            sources: ["Stayblz"],
          },
        });
      }
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";
      const grounded =
        body.kind === "syndicate"
          ? "Sample Mare is a Thoroughbred on Stayblz. The status on file is racing."
          : "Sample Mare is a Thoroughbred by Into Mischief.";
      return route.fulfill({
        json: {
          title: body.kind === "syndicate" ? "Syndicate update" : "Sale listing",
          body: notes
            ? `${notes.replace(/\.$/, "")}. ${grounded}`
            : body.kind === "syndicate"
              ? "Sample Mare worked well this morning."
              : grounded,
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
      return route.fulfill({
        json: {
          posts: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              author: { id: ME, name: "Demo Owner", headline: "", isFollowing: false, me: true },
              body: "A feed card that used to cover the horse picker.",
              kind: "update",
              result: null,
              horse: null,
              images: [],
              likes: 0,
              comments: 0,
              liked: false,
              mine: true,
              editedAt: null,
              createdAt: "2026-12-20T12:00:00Z",
              visibility: "members",
              shareable: true,
            },
          ],
          next: null,
          count: 1,
        },
      });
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
  const write = dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" });
  await expect(write).toBeVisible();
  await expect(write).not.toContainText("$");
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await write.click();
  await expect(dialog.getByText("Writing a Fasig-Tipton–style catalog description…").first()).toBeVisible();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("Sample Mare is a Thoroughbred by Into Mischief.");
  await expect(dialog.getByText("Draft only — review before posting")).toBeVisible();
  await expect(dialog.getByText("Stayblz").first()).toBeVisible();
  await expect(dialog.getByText("Unraced mare by Into Mischief")).toBeVisible();
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", name: "Sample Mare", kind: "listing" });
  await expect(dialog.getByRole("button", { name: "Publish listing" })).toBeVisible();
});

test("marketplace listing form sends every populated field to the listing writer", async ({ page }) => {
  const api = await install(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Go Marfa Go");
  await dialog.getByLabel("Price (USD)").fill("25000");
  await dialog.getByLabel("Breed").click();
  await dialog.getByRole("option", { name: "Thoroughbred" }).click();
  await dialog.getByLabel("Discipline").click();
  await dialog.getByRole("option", { name: "Flat racing" }).click();
  await dialog.getByLabel("Type").click();
  await dialog.getByRole("option", { name: "Racehorse (in training)" }).click();
  await dialog.getByLabel("Gender").click();
  await dialog.getByRole("option", { name: "Gelding" }).click();
  await dialog.getByLabel("Color").click();
  await dialog.getByRole("option", { name: "Bay", exact: true }).click();
  await dialog.getByLabel("Age (years)").fill("6");
  await dialog.getByLabel("Height (hands)").click();
  await dialog.getByRole("option", { name: "16.1 hh" }).click();
  await dialog.getByLabel("Location").fill("Casper, WY");
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("Sample Mare is a Thoroughbred by Into Mischief.");
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({
    horse: "Go Marfa Go",
    name: "Go Marfa Go",
    breed: "Thoroughbred",
    sex: "Gelding",
    color: "Bay",
    age: 6,
    foaledYear: 2020,
    type: "Racehorse (in training)",
    category: "Racehorse (in training)",
    discipline: "Flat racing",
    price: 25000,
    location: "Casper, WY",
    height: "16.1 hh",
    kind: "listing",
    style: "fasig-tipton-catalog",
  });
});

test("a listing 404 for a missing horse shows the server error", async ({ page }) => {
  await install(page, "missing-horse");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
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
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByText("This Stayblz AI workflow isn't on this server yet. Nothing was generated.")).toBeVisible();
});

test("feed composer drafts a syndicate update after a horse is tagged", async ({ page }) => {
  const api = await install(page);
  await page.goto("/community");
  await page.getByLabel("Write a post").click();
  await expect(page.getByRole("button", { name: "Draft update with Stayblz AI" })).toHaveCount(0);
  await page.getByRole("button", { name: "Tag one of your horses" }).click();
  const option = page.getByRole("option", { name: "Sample Mare" });
  await expect(option).toBeVisible();
  const tap = await option.boundingBox();
  expect(tap!.height).toBeGreaterThanOrEqual(44);
  expect(tap!.width).toBeGreaterThanOrEqual(44);
  const hitsOption = await option.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === node || node.contains(hit);
  });
  expect(hitsOption).toBe(true);
  await option.click();
  const draft = page.getByRole("button", { name: "Draft update with Stayblz AI" });
  await expect(draft).toBeVisible();
  await expect(draft).not.toContainText("$");
  await draft.click();
  await expect(page.getByLabel("Write a post")).toHaveValue("Sample Mare worked well this morning.");
  await expect(page.getByText("Draft only — review before posting")).toBeVisible();
  expect(api.runs[0]).toMatchObject({
    horse: "Sample Mare",
    name: "Sample Mare",
    sire: "Into Mischief",
    dam: "Leslie's Lady",
    horseId: HORSE,
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2018,
    color: "Bay",
    kind: "syndicate",
  });
  expect(api.runs[0]).not.toHaveProperty("notes");
  await expect(page.getByRole("button", { name: "Post", exact: true })).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
});

test("feed horse picker click works on a phone and does not use a native select", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/community");
  await page.getByLabel("Write a post").click();
  await page.getByRole("button", { name: "Tag one of your horses" }).click();
  const option = page.getByRole("option", { name: "Sample Mare" });
  await expect(option).toBeVisible();
  const tap = await option.boundingBox();
  expect(tap!.height).toBeGreaterThanOrEqual(44);
  expect(tap!.width).toBeGreaterThanOrEqual(44);
  await option.click();
  await expect(page.getByRole("button", { name: "Draft update with Stayblz AI" })).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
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
  expect(api.runs[0]).toMatchObject({
    horse: "Sample Mare",
    horseId: HORSE,
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2018,
    color: "Bay",
    kind: "syndicate",
  });
  expect(api.runs[0]).not.toHaveProperty("notes");
  await expect(dialog.getByRole("button", { name: "Share to Feed" })).toBeVisible();
});

test("marketplace listing form fills the full multi-paragraph description", async ({ page }) => {
  const api = await install(page, "full-description");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Go Marfa Go");
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue(FULL_DESCRIPTION);
  await expect(dialog.getByLabel(/^Description/)).not.toHaveValue("Go Marfa Go (Wyoming Bred)");
  expect(api.runs[0]).toMatchObject({ horse: "Go Marfa Go", name: "Go Marfa Go", kind: "listing" });
});

test("marketplace listing form does not fill only a headline", async ({ page }) => {
  await install(page, "headline-only");
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Go Marfa Go");
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByText("Stayblz AI returned no catalog draft.")).toBeVisible();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("");
  await expect(dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" })).toBeEnabled();
});

test("share horse feed draft posts the listing request and recovers after a timeout", async ({ page }) => {
  test.setTimeout(60_000);
  const api = await install(page, "hang");
  await page.clock.install();
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  const draft = dialog.getByRole("button", { name: "Draft update with Stayblz AI" });
  await draft.click();
  await expect(dialog.getByRole("button", { name: "Drafting update…" })).toBeDisabled();
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", horseId: HORSE, kind: "syndicate" });
  await page.clock.fastForward(35_000);
  await expect(dialog.getByText("Stayblz AI took too long to draft this. Try again.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Draft update with Stayblz AI" })).toBeEnabled();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue("");
});

test("share horse feed draft recovers after an error and can retry", async ({ page }) => {
  const api = await install(page, "fail-then-ok", "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Draft update with Stayblz AI" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue("Sample Mare worked well this morning.");
  expect(api.runs).toHaveLength(2);
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", sire: "Into Mischief", dam: "Leslie's Lady", horseId: HORSE, kind: "syndicate" });
  const tap = await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).boundingBox();
  expect(tap!.height).toBeGreaterThanOrEqual(44);
});

const CUE = "Morning gallop went well";
const CUE_DRAFT = "Morning gallop went well. Sample Mare is a Thoroughbred on Stayblz. The status on file is racing.";

async function tagSampleMare(page: Page) {
  await page.getByLabel("Write a post").click();
  await page.getByRole("button", { name: "Tag one of your horses" }).click();
  await page.getByRole("option", { name: "Sample Mare" }).click();
  await expect(page.getByRole("button", { name: "Draft update with Stayblz AI" })).toBeVisible();
}

test("feed composer sends a typed cue as notes and keeps the returned draft", async ({ page }) => {
  const api = await install(page);
  await page.goto("/community");
  await page.getByLabel("Write a post").click();
  await page.getByLabel("Write a post").fill(`  ${CUE}  `);
  await tagSampleMare(page);
  await expect(page.getByLabel("Write a post")).toHaveValue(`  ${CUE}  `);
  await page.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(page.getByLabel("Write a post")).toHaveValue(CUE_DRAFT);
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({
    horse: "Sample Mare",
    horseId: HORSE,
    kind: "syndicate",
    notes: CUE,
  });
});

test("feed composer omits blank notes and still fills a grounded draft", async ({ page }) => {
  const api = await install(page);
  await page.goto("/community");
  await tagSampleMare(page);
  await page.getByLabel("Write a post").fill("   ");
  await page.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(page.getByLabel("Write a post")).toHaveValue("Sample Mare worked well this morning.");
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({ horse: "Sample Mare", horseId: HORSE, kind: "syndicate" });
  expect(api.runs[0]).not.toHaveProperty("notes");
});

test("feed composer keeps a typed cue after an error and does not double it on retry", async ({ page }) => {
  const api = await install(page, "fail-then-ok");
  await page.goto("/community");
  await page.getByLabel("Write a post").click();
  await page.getByLabel("Write a post").fill(CUE);
  await tagSampleMare(page);
  await page.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(page.locator(".cm-composer").getByRole("alert")).toHaveText("Stayblz AI couldn't finish that. Try again.");
  await expect(page.getByLabel("Write a post")).toHaveValue(CUE);
  await expect(page.getByRole("button", { name: "Draft update with Stayblz AI" })).toBeEnabled();
  await page.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(page.getByLabel("Write a post")).toHaveValue(CUE_DRAFT);
  expect(api.runs).toHaveLength(2);
  expect(api.runs[0]).toMatchObject({ notes: CUE, kind: "syndicate" });
  expect(api.runs[1]).toMatchObject({ notes: CUE, kind: "syndicate" });
  expect(String((api.runs[1] as { notes?: string }).notes)).not.toContain(`${CUE}. ${CUE}`);
});

test("share horse dialog sends a typed caption as notes and keeps the returned draft", async ({ page }) => {
  const api = await install(page);
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  await dialog.getByLabel("Caption (optional)").fill(`  ${CUE}  `);
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue(CUE_DRAFT);
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({
    horse: "Sample Mare",
    horseId: HORSE,
    kind: "syndicate",
    notes: CUE,
  });
});

test("share horse dialog omits blank notes and still fills a grounded draft", async ({ page }) => {
  const api = await install(page);
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue("Sample Mare worked well this morning.");
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).not.toHaveProperty("notes");
});

test("share horse dialog keeps a typed caption after an error and does not double it on retry", async ({ page }) => {
  const api = await install(page, "fail-then-ok");
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Sample Mare", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Share Sample Mare" });
  await sheet.getByRole("button", { name: "Post to the Feed" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Sample Mare to the Feed" });
  await dialog.getByLabel("Caption (optional)").fill(CUE);
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue(CUE);
  await dialog.getByRole("button", { name: "Draft update with Stayblz AI" }).click();
  await expect(dialog.getByLabel("Caption (optional)")).toHaveValue(CUE_DRAFT);
  expect(api.runs).toHaveLength(2);
  expect(api.runs[0]).toMatchObject({ notes: CUE });
  expect(api.runs[1]).toMatchObject({ notes: CUE });
});

test("marketplace listing form still sends description notes and does not drop them", async ({ page }) => {
  const api = await install(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByLabel("Horse name").fill("Sample Mare");
  await dialog.getByLabel(/^Description/).fill("Steady worker.");
  await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
  await expect(dialog.getByLabel(/^Description/)).toHaveValue("Steady worker. Sample Mare is a Thoroughbred by Into Mischief.");
  expect(api.runs).toHaveLength(1);
  expect(api.runs[0]).toMatchObject({
    horse: "Sample Mare",
    kind: "listing",
    notes: "Steady worker.",
    description: "Steady worker.",
  });
});

test("listing draft controls fit phone and desktop", async ({ page }) => {
  await install(page);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/marketplace");
    await page.getByRole("button", { name: "List a horse" }).first().click();
    const dialog = page.getByRole("dialog", { name: "List a horse" });
    await dialog.getByLabel("Horse name").fill("Sample Mare");
    await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).click();
    await expect(dialog.getByLabel(/^Description/)).toHaveValue("Sample Mare is a Thoroughbred by Into Mischief.");
    expect(await overflow(page), `marketplace ${width}`).toBeLessThanOrEqual(1);
    const tap = await dialog.getByRole("button", { name: "1-Click Enhance with Stayblz AI" }).boundingBox();
    expect(tap!.height).toBeGreaterThanOrEqual(44);
    expect(tap!.width).toBeGreaterThanOrEqual(44);
  }
});
