import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";

// Unclaimed stallions, claims, a held breeding request, and the admin import. APIs are mocked.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const WEBP = Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=", "base64");
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PENDING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OWNED = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FARM = "11111111-1111-4111-8111-111111111111";

const jetPhoto = {
  url: "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/easy-jet.webp",
  credit: "Jane Photographer",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  pageUrl: "https://lazy.example/easy-jet",
  source: "Lazy E",
};

const contact = {
  id: FARM,
  name: "Lazy E Ranch",
  phone: "405-555-0100",
  email: "office@lazy.example",
  website: "https://lazy.example",
  location: "Guthrie, Oklahoma",
  region: "US-OK",
  claimed: false,
};

const card = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  breed: "quarter_horse",
  foaled: 1967,
  color: "Sorrel",
  heightIn: null,
  country: "US",
  sire: "Jet Deck",
  dam: "Lena's Bar",
  damSire: "",
  farm: "Lazy E Ranch",
  location: "Guthrie, Oklahoma",
  region: "US-OK",
  seasonYear: 2026,
  fee: 500000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover", "cooled"],
  firstSeason: 1971,
  ownerName: "",
  unclaimed: true,
  listedBy: "stayblz",
  claimPending: false,
  farmContact: contact,
  source: "Lazy E roster",
  sourceUrl: "https://lazy.example/stallions",
  sourceUpdatedAt: "2026-03-01",
  raceRecord: {},
  featured: false,
  saves: 0,
  saved: false,
  mine: false,
  status: "published",
  cover: null,
  photoCount: 0,
  videoCount: 0,
  publishedAt: "2026-03-01T12:00:00Z",
  updatedAt: "2026-03-02T12:00:00Z",
  ...extra,
});

const profile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  ...card(id, name),
  registry: "",
  registration: "",
  feeNote: "",
  bookingFee: null,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Jet Deck", d: "Lena's Bar" },
  highlights: [],
  genetics: {},
  fertilityRate: null,
  fertilityNote: "",
  description: "",
  inquiriesOpen: true,
  racingHorseId: null,
  racing: null,
  hiddenReason: "",
  media: [],
  documents: [],
  offspring: null,
  owner: null,
  claim: { pending: false, mine: null },
  ...extra,
});

async function mockApp(page: Page, { role = "member" }: { role?: string } = {}) {
  const state = { claims: [] as unknown[], requests: [] as unknown[], imports: [] as unknown[] };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("https://sxeienenawvnysnrtgyd.supabase.co/**", async (route) => {
    const webp = route.request().url().endsWith(".webp");
    return route.fulfill({ status: 200, contentType: webp ? "image/webp" : "image/png", body: webp ? WEBP : PNG });
  });
  await page.route("https://images.example/**", async (route) => {
    const webp = route.request().url().endsWith(".webp");
    return route.fulfill({ status: 200, contentType: webp ? "image/webp" : "image/png", body: webp ? WEBP : PNG });
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (path === "/api/auth/me") {
      if (!role) return route.fulfill({ status: 401, json: { error: "Not signed in." } });
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Bree Breeder", role } } });
    }
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/public/stallions" && method === "GET") {
      return route.fulfill({
        json: {
          stallions: [
            card(ID, "Easy Jet", { photo: jetPhoto, discipline: "racing" }),
            card(OWNED, "Dash For Cash", {
              unclaimed: false,
              listedBy: "owner",
              ownerName: "Olive Owner",
              cover: { id: "p9", kind: "photo", poster: false },
              photo: { url: "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/dash.png", credit: "Someone", licenseUrl: "https://creativecommons.org/licenses/by/4.0/", pageUrl: "https://example.com/dash", source: "X" },
              farmContact: { ...contact, id: null },
            }),
          ],
          total: 2,
          page: 0,
          more: false,
          facets: { total: 2, breeds: [{ value: "quarter_horse", count: 2 }], regions: [] },
        },
      });
    }
    if (path === `/api/public/stallions/farms/${FARM}`) {
      return route.fulfill({
        json: {
          farm: {
            ...contact,
            listedBy: "stayblz",
            canEdit: role === "admin" || role === "superadmin",
            claimPending: false,
            unclaimedStallions: 1,
            mine: null,
            stallions: [card(ID, "Easy Jet")],
            total: 1,
            page: 0,
            more: false,
          },
        },
      });
    }
    if (path === `/api/public/stallions/${ID}`) return route.fulfill({ json: { stallion: profile(ID, "Easy Jet", { photo: jetPhoto }) } });
    if (path === `/api/public/stallions/${PENDING}`)
      return route.fulfill({ json: { stallion: profile(PENDING, "Waiting Horse", { claimPending: true, claim: { pending: true, mine: { id: "claim-1", status: "pending", scope: "farm", createdAt: "2026-03-02T12:00:00Z" } } }) } });
    if (path === `/api/public/stallions/${OWNED}`) return route.fulfill({ json: { stallion: profile(OWNED, "Dash For Cash", { unclaimed: false, listedBy: "owner", ownerName: "Olive Owner", source: "", sourceUrl: "", farmContact: null }) } });
    if (!role) return route.fulfill({ status: 401, json: { error: "Not signed in." } });
    if (path === "/api/stallions/mares") return route.fulfill({ json: { mares: [] } });
    if (path === "/api/stallions/claims/mine") return route.fulfill({ json: { claims: [] } });
    const ask = path.match(/^\/api\/stallions\/([^/]+)\/request$/);
    if (ask && method === "POST") {
      state.requests.push(request.postDataJSON());
      return route.fulfill({
        status: 201,
        json: {
          requestId: "r1",
          conversationId: null,
          held: true,
          notice: "This farm isn't on Stayblz yet, so this wasn't sent as a chat. Use the farm's phone, email or website.",
          farm: contact,
        },
      });
    }
    const claim = path.match(/^\/api\/stallions\/([^/]+)\/claim$/);
    if (claim && method === "POST") {
      const body = request.postDataJSON();
      state.claims.push(body);
      if (body.phone === "405-555-0199") return route.fulfill({ status: 409, json: { error: "conflict", code: "farm_claim_pending" } });
      return route.fulfill({ status: 201, json: { claim: { id: "claim-9", status: "pending", scope: body.scope ?? "farm", createdAt: "2026-03-02T12:00:00Z" } } });
    }
    if (path === "/api/stallions/import" && method === "POST") {
      const body = request.postDataJSON();
      state.imports.push(body);
      if (Array.isArray(body.rows)) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const n = body.rows.length;
        return route.fulfill({
          json: {
            format: "json",
            batches: 1,
            rows: n,
            created: Math.max(0, n - 1),
            createdAssigned: 0,
            updated: 0,
            updatedAssigned: 0,
            assigned: 0,
            skippedClaimed: 0,
            duplicates: 0,
            errors: 0,
            rehosted: Math.max(0, n - 1),
            failed: 1,
            skipped_owner_photo: 0,
            kept: 0,
            results: [{ row: n, status: "created", photo: "failed", photoReason: "not an image" }],
          },
        });
      }
      return route.fulfill({
        json: {
          format: "csv",
          batches: 1,
          rows: 2,
          created: 1,
          createdAssigned: 0,
          updated: 0,
          updatedAssigned: 0,
          assigned: 0,
          skippedClaimed: 0,
          duplicates: 0,
          errors: 1,
          rehosted: 0,
          failed: 0,
          skipped_owner_photo: 0,
          kept: 0,
          results: [
            { row: 2, status: "created", message: "" },
            { row: 3, status: "error", message: "Add the farm where he stands." },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return state;
}

test("an unclaimed stallion shows the Stayblz badge, farm contact and source, and hides an empty owner", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/quarter-horses");
  const listed = page.locator(".st-card").filter({ hasText: "Easy Jet" });
  await expect(listed.getByText("Listed by Stayblz")).toBeVisible();
  await expect(listed.getByText("Racing")).toBeVisible();
  await expect(listed).toContainText("405-555-0100");
  await expect(listed).toContainText("office@lazy.example");
  await expect(listed).toContainText("Info from Lazy E roster, updated Mar 1, 2026");
  await expect(listed.getByRole("link", { name: "Lazy E Ranch" })).toHaveAttribute("href", `/stallions/farms/${FARM}`);
  await expect(listed.locator("img")).toHaveAttribute("src", "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/easy-jet.webp");
  await expect(listed.getByRole("link", { name: "Jane Photographer" })).toHaveAttribute("href", "https://lazy.example/easy-jet");
  await expect(listed.getByRole("link", { name: "license" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/");
  const owned = page.locator(".st-card").filter({ hasText: "Dash For Cash" });
  await expect(owned.getByText("Listed by Stayblz")).toHaveCount(0);
  await expect(owned.getByRole("link", { name: "license" })).toHaveCount(0);

  await page.goto(`/stallions/${ID}`);
  await expect(page.getByRole("heading", { name: "Easy Jet", level: 1 })).toContainText("Listed by Stayblz");
  await expect(page.getByText("Stayblz does not own or manage this stallion.")).toBeVisible();
  await expect(page.locator(".st-fee-card")).toContainText("405-555-0100");
  await expect(page.locator(".st-fee-card")).toContainText("office@lazy.example");
  await expect(page.locator(".st-fee-card")).toContainText("lazy.example");
  await expect(page.locator(".st-fee-card")).toContainText("Guthrie, Oklahoma");
  await expect(page.locator(".st-fee-card")).toContainText("Sources");
  await expect(page.locator(".st-fee-card")).toContainText("Lazy E roster");
  await expect(page.locator(".st-fee-card")).not.toContainText("Listed by Olive");
  await expect(page.getByRole("button", { name: "Claim this stallion / farm" })).toBeVisible();
  await expect(page.locator(".st-public-photo img")).toHaveAttribute("src", "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/easy-jet.webp");
  await expect(page.locator(".st-public-photo").getByRole("link", { name: "Jane Photographer" })).toHaveAttribute("href", "https://lazy.example/easy-jet");
  await expect(page.locator(".st-public-photo").getByRole("link", { name: "license" })).toBeVisible();

  await page.goto(`/stallions/${OWNED}`);
  await expect(page.locator(".st-fee-card")).toContainText("Listed by Olive Owner");
  await expect(page.getByRole("button", { name: "Claim this stallion / farm" })).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of [`/stallions/${ID}`, `/stallions/farms/${FARM}`]) {
    await page.goto(path);
    await expect(page.locator(".st-page").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("claiming an unclaimed stallion posts the form, and a 409 explains the conflict", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto(`/stallions/${ID}`);
  await page.getByRole("button", { name: "Claim this stallion / farm" }).click();
  const dialog = page.getByRole("dialog", { name: "Claim Easy Jet" });
  await expect(dialog.getByRole("radio", { name: "The whole farm" })).toBeChecked();
  await dialog.getByLabel("Your name").fill("Bree Breeder");
  await dialog.getByLabel("Your role at the farm").fill("Farm manager");
  await dialog.getByLabel("Phone", { exact: true }).fill("405-555-0177");
  await dialog.getByRole("checkbox", { name: /I represent this farm/ }).check();
  await dialog.getByRole("button", { name: "Send claim" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Claim sent" })).toBeVisible();
  expect(state.claims).toHaveLength(1);
  expect(state.claims[0]).toMatchObject({ confirm: true, contactName: "Bree Breeder", roleAtFarm: "Farm manager", phone: "405-555-0177" });
  expect(state.claims[0]).not.toHaveProperty("scope");

  await page.getByRole("button", { name: "Claim this stallion / farm" }).click();
  const again = page.getByRole("dialog", { name: "Claim Easy Jet" });
  await again.getByRole("radio", { name: "This stallion only" }).check();
  await again.getByLabel("Your name").fill("Bree Breeder");
  await again.getByLabel("Your role at the farm").fill("Owner");
  await again.getByLabel("Phone", { exact: true }).fill("405-555-0199");
  await again.getByRole("checkbox", { name: /I represent this farm/ }).check();
  await again.getByRole("button", { name: "Send claim" }).click();
  await expect(again.getByRole("alert")).toContainText("A claim for this farm is already waiting for review.");
  expect(state.claims[1]).toMatchObject({ scope: "stallion", phone: "405-555-0199" });
});

test("a claim that is already waiting is disabled", async ({ page }) => {
  await mockApp(page);
  await page.goto(`/stallions/${PENDING}`);
  await expect(page.getByRole("button", { name: "Claim pending" })).toBeDisabled();
  await expect(page.getByText("Your claim is Waiting for review (the whole farm).")).toBeVisible();
});

test("a guest is sent to log in to claim a stallion", async ({ page }) => {
  await mockApp(page, { role: "" });
  await page.goto(`/stallions/${ID}`);
  await page.getByRole("link", { name: "Log in to claim this stallion / farm" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("a breeding request for an unclaimed stallion shows the farm contact instead of a chat", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto(`/stallions/${ID}`);
  await page.locator(".st-fee-card").getByRole("button", { name: "Ask about a breeding" }).click();
  const dialog = page.getByRole("dialog", { name: "Ask about breeding to Easy Jet" });
  await dialog.getByLabel("Mare's name").fill("My Mare");
  await dialog.getByLabel("Her sire").fill("Jet Deck");
  await dialog.getByLabel("Breeding method").selectOption("live_cover");
  await dialog.getByRole("button", { name: "Send request" }).click();
  const saved = page.getByRole("dialog", { name: "Request saved" });
  await expect(saved).toContainText("wasn't sent as a chat");
  await expect(saved).toContainText("405-555-0100");
  await expect(saved).toContainText("office@lazy.example");
  await expect(saved.getByRole("link", { name: "Open the chat" })).toHaveCount(0);
  expect(state.requests).toHaveLength(1);
});

test("admins preview a roster and import it; members do not get the page", async ({ page }) => {
  await mockApp(page);
  await page.goto("/stallions/admin/import");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();

  const state = await mockApp(page, { role: "admin" });
  await page.goto("/stallions/admin/import");
  await expect(page.getByRole("heading", { name: "Import stallions" })).toBeVisible();
  const copyPhotos = page.getByRole("switch", { name: "Copy photos to Stayblz" });
  const replacePhotos = page.getByRole("switch", { name: "Replace stored photos" });
  await expect(copyPhotos).toHaveAttribute("aria-checked", "false");
  await expect(replacePhotos).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("checkbox", { name: "Copy photos to Stayblz" })).toHaveCount(0);
  expect((await copyPhotos.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect((await replacePhotos.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const [template] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download template CSV" }).click()]);
  const templateText = await readFile(await template.path(), "utf8");
  expect(templateText.split("\n")[0]).toContain("photo_url,photo_credit,photo_license_url,photo_page_url,photo_source");
  await page.getByLabel("Roster file").setInputFiles({ name: "big.csv", mimeType: "text/csv", buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await expect(page.getByRole("alert")).toContainText("8 MB");
  const tooMany = `name,breed,foaled,farm,location,region\n${"Horse,quarter_horse,1967,Lazy E,Guthrie,Oklahoma\n".repeat(8001)}`;
  await page.getByLabel("Roster file").setInputFiles({ name: "too-many.csv", mimeType: "text/csv", buffer: Buffer.from(tooMany) });
  await expect(page.getByRole("alert")).toContainText("8,000");
  await expect(page.getByRole("button", { name: "Import" })).toBeDisabled();

  const csv = "name,breed,foaled,farm,location,region,photo_url,photo_credit,photo_license_url,photo_page_url,photo_source\nEasy Jet,quarter_horse,1967,Lazy E Ranch,Guthrie,Oklahoma,https://images.example/easy-jet.webp,Jane Photographer,https://creativecommons.org/licenses/by-sa/4.0/,https://lazy.example/easy-jet,Lazy E\nDash For Cash,quarter_horse,1973,Lazy E Ranch,Guthrie,Oklahoma,,,,,\n";
  await page.getByLabel("Roster file").setInputFiles({ name: "roster.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByRole("status")).toContainText("2 stallions");
  await expect(page.getByRole("table", { name: "First rows" })).toContainText("Easy Jet");
  await page.getByRole("button", { name: "Import" }).click();
  await expect(page.getByRole("alert")).toContainText("where this roster came from");
  await page.getByLabel("Source", { exact: true }).fill("Lazy E roster");
  await page.getByLabel("Source link").fill("https://lazy.example/stallions");
  await page.getByRole("button", { name: "Import" }).click();
  await expect(page.getByRole("alert")).toContainText("public farm information");
  await page.getByRole("checkbox", { name: "These details come from public farm information" }).check();
  await page.getByRole("button", { name: "Import" }).click();
  const result = page.getByRole("region", { name: "Import result" });
  await expect(result).toContainText("Created");
  await expect(result.getByText("1", { exact: true }).first()).toBeVisible();
  await expect(result).toContainText("Add the farm where he stands.");
  expect(state.imports).toHaveLength(1);
  expect(state.imports[0]).toMatchObject({
    attestPublic: true,
    source: "Lazy E roster",
    sourceUrl: "https://lazy.example/stallions",
    csv,
    rehostPhotos: false,
    overrideStoredPhotos: false,
  });
  expect(String((state.imports[0] as { csv?: string }).csv)).toContain("photo_license_url");

  const [download] = await Promise.all([page.waitForEvent("download"), result.getByRole("button", { name: "Download errors" }).click()]);
  expect(download.suggestedFilename()).toBe("stallion-import-errors.csv");
  expect(await readFile(await download.path(), "utf8")).toContain("Add the farm where he stands.");
});

test("copying photos for a long roster posts 25 rows at a time and adds up the photo results", async ({ page }) => {
  const state = await mockApp(page, { role: "admin" });
  await page.goto("/stallions/admin/import");
  const lines = ["name,breed,foaled,farm,location,region,photo_url"];
  for (let i = 1; i <= 26; i++) lines.push(`Horse ${i},quarter_horse,2016,Lazy E,Guthrie,Oklahoma,https://photos.example/h${i}.jpg`);
  await page.getByLabel("Roster file").setInputFiles({ name: "roster.csv", mimeType: "text/csv", buffer: Buffer.from(`${lines.join("\n")}\n`) });
  await expect(page.getByRole("status")).toContainText("26 stallions");
  await page.getByLabel("Source", { exact: true }).fill("Lazy E roster");
  await page.getByLabel("Source link").fill("https://lazy.example/stallions");
  await page.getByRole("checkbox", { name: "These details come from public farm information" }).check();
  await page.getByRole("switch", { name: "Copy photos to Stayblz" }).click();
  await page.getByRole("button", { name: "Import" }).click();
  await expect(page.getByText("Importing 25 of 26")).toBeVisible();
  await expect(page.getByText("Importing 26 of 26")).toBeVisible();
  const result = page.getByRole("region", { name: "Import result" });
  await expect(result).toBeVisible();
  await expect(result.getByText("Photos copied").locator("xpath=..")).toContainText("24");
  await expect(result.getByText("Photos not copied").locator("xpath=..")).toContainText("2");
  const failed = result.getByRole("list", { name: "Rows that failed" });
  await expect(failed).toContainText("Row 26");
  await expect(failed).toContainText("Row 27");
  await expect(failed).toContainText("not an image");
  expect(state.imports).toHaveLength(2);
  expect(state.imports[0]).toMatchObject({ rehostPhotos: true, overrideStoredPhotos: false, attestPublic: true });
  expect((state.imports[0] as { rows: unknown[] }).rows).toHaveLength(25);
  expect((state.imports[1] as { rows: unknown[] }).rows).toHaveLength(1);
  expect((state.imports[1] as { rehostPhotos: boolean }).rehostPhotos).toBe(true);
});
