import { writeFileSync } from "node:fs";
import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";

// Every API is mocked: these tests prove the page flow, not the real backend.
type Row = Record<string, unknown> & { id: string; name: string; mine: boolean };
const row = (id: string, name: string, extra: Partial<Row> = {}): Row => ({
  id,
  name,
  price: 45000,
  breed: "thoroughbred",
  discipline: "flat-racing",
  type: "racehorse",
  gender: "gelding",
  color: "bay",
  age: 4,
  heightIn: 66,
  location: "Lexington, Kentucky",
  sellerName: "Alice Seller",
  mine: false,
  createdAt: "2026-11-10T12:00:00Z",
  updatedAt: "2026-11-10T12:00:00Z",
  ...extra,
});

async function mockApp(page: Page, { role = "member", listings = [] as Row[], videoBytes = 100 * 1024 * 1024 } = {}) {
  const state = {
    listings: [...listings],
    queries: [] as string[],
    posted: [] as unknown[],
    removed: [] as string[],
    dropped: [] as string[],
    messages: [] as { id: string; body: string; clientId: string }[],
    // Uploaded files by id, with what the browser sent.
    files: new Map<string, { kind: string; type: string; body: Buffer; query: Record<string, string>; poster?: Buffer }>(),
    serveVideo: null as Buffer | null,
  };
  let next = 0;
  const fileView = (id: string) => {
    const f = state.files.get(id)!;
    return {
      id,
      kind: f.kind,
      width: Number(f.query.width) || null,
      height: Number(f.query.height) || null,
      ...(f.kind === "video" ? { duration: f.query.duration ? Number(f.query.duration) : null, poster: !!f.poster } : {}),
      name: f.query.name ?? "",
      size: f.body.length,
    };
  };
  const mediaOf = (l: Row) => ((l.mediaIds as string[] | undefined) ?? []).filter((id) => state.files.has(id)).map(fileView);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: { user: { id: "member", username: "member", displayName: "Racing Member", role } },
      });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/marketplace/listings" && request.method() === "GET") {
      state.queries.push(url.search);
      const mine = url.searchParams.get("mine") === "1";
      const breed = url.searchParams.get("breed");
      const priceMin = Number(url.searchParams.get("priceMin") ?? 0);
      const shown = state.listings.filter(
        (l) => (!mine || l.mine) && (!breed || l.breed === breed) && Number(l.price) >= priceMin,
      );
      return route.fulfill({ json: { listings: shown, more: false } });
    }
    if (path === "/api/marketplace/limits") return route.fulfill({ json: { videoBytes, videoSeconds: 180, photos: 8, videos: 3, documents: 5 } });
    if (path === "/api/marketplace/uploads" && request.method() === "POST") {
      const id = `up-${++next}`;
      const query = Object.fromEntries(url.searchParams);
      state.files.set(id, { kind: query.kind, type: request.headers()["content-type"], body: request.postDataBuffer() ?? Buffer.alloc(0), query });
      return route.fulfill({ status: 201, json: { file: fileView(id) } });
    }
    const still = path.match(/^\/api\/marketplace\/uploads\/([^/]+)\/poster$/);
    if (still) {
      state.files.get(still[1])!.poster = request.postDataBuffer() ?? Buffer.alloc(0);
      return route.fulfill({ json: { ok: true } });
    }
    const drop = path.match(/^\/api\/marketplace\/uploads\/([^/]+)\/remove$/);
    if (drop) {
      state.dropped.push(drop[1]);
      return route.fulfill({ json: { ok: true } });
    }
    const file = path.match(/^\/api\/marketplace\/media\/([^/]+)(\/poster)?$/);
    if (file) {
      const f = state.files.get(file[1]);
      if (!f) return route.fulfill({ status: 404, json: { error: "File not found." } });
      if (file[2]) return route.fulfill({ status: 200, contentType: "image/jpeg", body: f.poster ?? Buffer.alloc(0) });
      return route.fulfill({ status: 200, contentType: f.type, body: f.kind === "video" ? (state.serveVideo ?? f.body) : f.body });
    }
    const one = path.match(/^\/api\/marketplace\/listings\/([^/]+)$/);
    if (one && request.method() === "GET") {
      const found = state.listings.find((l) => l.id === one[1]);
      if (!found) return route.fulfill({ status: 404, json: { error: "Listing not found." } });
      return route.fulfill({ json: { listing: { ...found, media: mediaOf(found), documents: [] } } });
    }
    if (path === "/api/marketplace/listings" && request.method() === "POST") {
      const body = request.postDataJSON();
      state.posted.push(body);
      const media = mediaOf(body);
      const created = row(`new-${state.posted.length}`, body.name, {
        ...body,
        sellerName: "Racing Member",
        mine: true,
        cover: media[0] ?? null,
        photoCount: media.filter((m) => m.kind === "photo").length,
        videoCount: media.filter((m) => m.kind === "video").length,
        documentCount: (body.documentIds ?? []).length,
      });
      state.listings.unshift(created);
      return route.fulfill({ status: 201, json: { listing: created } });
    }
    const edit = path.match(/^\/api\/marketplace\/listings\/([^/]+)$/);
    if (edit && request.method() === "PATCH") {
      const body = request.postDataJSON();
      const updated = { ...state.listings.find((l) => l.id === edit[1])!, ...body };
      state.listings = state.listings.map((l) => (l.id === edit[1] ? updated : l));
      return route.fulfill({ json: { listing: updated } });
    }
    const ask = path.match(/^\/api\/marketplace\/listings\/([^/]+)\/message$/);
    if (ask && request.method() === "POST") {
      state.messages.push({ id: ask[1], ...request.postDataJSON() });
      return route.fulfill({ status: 201, json: { conversationId: "c0ffee00-0000-4000-8000-000000000001", message: { id: "m1" } } });
    }
    const remove = path.match(/^\/api\/marketplace\/listings\/([^/]+)\/remove$/);
    if (remove) {
      state.removed.push(remove[1]);
      state.listings = state.listings.filter((l) => l.id !== remove[1]);
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
  return state;
}

async function closeSharePack(page: Page) {
  const pack = page.getByRole("dialog", { name: "Share to Facebook" });
  await expect(pack).toBeVisible();
  await pack.getByRole("button", { name: "Close" }).click();
  await expect(pack).toHaveCount(0);
}

test("sidebar lists Marketplace and Stayblz TV under My barn & sales", async ({ page }) => {
  await mockApp(page);
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByText("My barn & sales", { exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Stayblz TV", exact: true }).click();
  await expect(page).toHaveURL(/\/tv$/);
  await expect(page.getByRole("heading", { name: /STAYBLZ TV/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await nav.getByRole("link", { name: "Marketplace", exact: true }).click();
  await expect(page).toHaveURL(/\/marketplace$/);
  await expect(page.getByRole("heading", { name: /Marketplace/, level: 1 })).toBeVisible();
});

test("signed-out visitors are sent to log in", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
  for (const path of ["/marketplace", "/tv"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("listings show every field and filters go to the server in the address", async ({ page }) => {
  const state = await mockApp(page, {
    listings: [
      row("a", "Northern Ledger"),
      row("b", "Quiet Mare", {
        price: 8000,
        breed: "quarter-horse",
        discipline: "barrel-racing",
        type: "riding-horse",
        gender: "mare",
        color: "palomino",
        age: 9,
        heightIn: 60,
        location: "Ocala, Florida",
      }),
    ],
  });
  await page.goto("/marketplace");
  const card = page.getByRole("article", { name: /Quiet Mare/ });
  await expect(card).toContainText("$8,000");
  for (const text of ["Quarter Horse", "Barrel racing", "Riding horse", "Mare", "Palomino", "9 yrs", "15.0 hh", "Ocala, Florida", "Alice Seller"])
    await expect(card).toContainText(text);
  await expect(page.locator(".mp-count").getByText("2 horses")).toBeVisible();

  const filters = page.getByRole("complementary", { name: "Filter horses" });
  await filters.getByRole("combobox", { name: "Breed" }).selectOption("quarter-horse");
  await expect(page).toHaveURL(/breed=quarter-horse/);
  await expect(page.getByRole("article")).toHaveCount(1);
  await filters.getByRole("combobox", { name: "Price from" }).selectOption("10000");
  await expect(page.getByRole("heading", { name: "No horses match these filters." })).toBeVisible();
  await filters.getByRole("combobox", { name: "Height from" }).selectOption("60");
  await filters.getByRole("combobox", { name: "Age (years) up to" }).selectOption("10");
  for (const name of ["Discipline", "Type", "Gender", "Color"])
    await expect(filters.getByRole("combobox", { name })).toBeVisible();
  await filters.getByRole("searchbox").fill("Ocala");
  await expect.poll(() => state.queries.at(-1)).toContain("location=Ocala");
  const last = new URLSearchParams(state.queries.at(-1));
  expect(Object.fromEntries(last)).toMatchObject({
    breed: "quarter-horse",
    priceMin: "10000",
    heightMin: "60",
    ageMax: "10",
    location: "Ocala",
  });
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page).not.toHaveURL(/breed=/);
});

test("the price can be changed in the middle and cleared with the keyboard (the commas don't get in the way)", async ({ page }) => {
  await mockApp(page, { listings: [] });
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const price = page.getByRole("dialog", { name: "List a horse" }).getByLabel("Price (USD)");
  await price.click();
  await page.keyboard.type("25000");
  await expect(price).toHaveValue("25,000");
  // Cursor just after the comma: Backspace removes the 5 (the comma used to come straight back, so nothing changed).
  await price.evaluate((el: HTMLInputElement) => el.setSelectionRange(3, 3));
  await page.keyboard.press("Backspace");
  await expect(price).toHaveValue("2,000");
  // Typing goes where the cursor is (it used to jump to the end).
  await page.keyboard.type("7");
  await expect(price).toHaveValue("27,000");
  // A 10th digit is refused (it used to push the last digit off the end, silently changing the price).
  await price.fill("123,456,789");
  await price.evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 1));
  await page.keyboard.type("0");
  await expect(price).toHaveValue("123,456,789");
  await price.fill("27,000");
  // Clearing it completely works too.
  await page.keyboard.press("End");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
  await expect(price).toHaveValue("");
});

test("members list a horse with dropdowns, then edit and remove it", async ({ page }) => {
  const state = await mockApp(page, { listings: [row("a", "Northern Ledger")] });
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter the horse's name.");

  await dialog.getByLabel("Horse name").fill("Gold Furlong");
  await dialog.getByLabel("Price (USD)").fill("125000");
  await expect(dialog.getByLabel("Price (USD)")).toHaveValue("125,000");
  await dialog.getByLabel("Breed").selectOption("thoroughbred");
  await dialog.getByLabel("Discipline").selectOption("flat-racing");
  await dialog.getByLabel("Type").selectOption("yearling");
  await dialog.getByLabel("Gender").selectOption("colt");
  await dialog.getByLabel("Color").selectOption("chestnut");
  await dialog.getByLabel("Age (years)").fill("1");
  await dialog.getByLabel("Height (hands)").selectOption({ label: "15.2 hh" });
  await dialog.getByLabel("Location").fill("Newmarket, England");
  // Light theme: white fields on the white dialog have a visible border and a shadow.
  const field = await dialog.getByLabel("Horse name").evaluate((el) => {
    const css = getComputedStyle(el);
    return { border: css.borderTopColor, shadow: css.boxShadow };
  });
  expect(field.border).toBe("rgb(180, 192, 207)");
  expect(field.shadow).not.toBe("none");
  // The description sits below the documents.
  const documentsBox = await dialog.getByText("Documents", { exact: false }).first().boundingBox();
  const description = dialog.getByLabel(/^Description/);
  expect((await description.boundingBox())!.y).toBeGreaterThan(documentsBox!.y);
  await description.fill("  Big, kind colt.\nBreezed well.  ");
  await expect(dialog.getByText("33 / 2,000")).toBeVisible();
  // A new listing needs the Marketplace rules ticked first (the disclaimer links to them).
  await expect(dialog.getByRole("link", { name: "Marketplace rules" })).toHaveAttribute("href", "/terms#marketplace");
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Tick the box to agree to the Marketplace rules before you publish.");
  expect(state.posted).toHaveLength(0);
  await dialog.getByLabel(/I agree to the Marketplace rules/).check();
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  expect(state.posted[0]).toEqual({
    name: "Gold Furlong",
    price: 125000,
    breed: "thoroughbred",
    discipline: "flat-racing",
    type: "yearling",
    gender: "colt",
    color: "chestnut",
    age: 1,
    heightIn: 62,
    location: "Newmarket, England",
    description: "Big, kind colt.\nBreezed well.",
    // Photos, videos and documents are optional: a listing can be published with none.
    mediaIds: [],
    documentIds: [],
  });
  await expect(page.getByRole("status").filter({ hasText: "Gold Furlong is now listed" })).toBeVisible();
  const mine = page.getByRole("article", { name: /Gold Furlong/ });
  await expect(mine).toContainText("Your listing");
  // Someone else's listing has no edit or remove for a member.
  await expect(page.getByRole("button", { name: "Remove Northern Ledger" })).toHaveCount(0);

  await mine.getByRole("button", { name: "Edit Gold Furlong" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit Gold Furlong" });
  await expect(editDialog.getByLabel("Price (USD)")).toHaveValue("125,000");
  await expect(editDialog.getByLabel(/^Description/)).toHaveValue("Big, kind colt.\nBreezed well.");
  await editDialog.getByLabel("Price (USD)").fill("99000");
  await editDialog.getByLabel(/^Description/).fill("Big, kind colt. Ready to race.");
  await editDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(mine).toContainText("$99,000");
  expect(state.listings.find((l) => l.id === "new-1")!.description).toBe("Big, kind colt. Ready to race.");

  // Buyers see the description in the listing's details.
  await mine.getByRole("button", { name: /Gold Furlong/ }).first().click();
  const details = page.getByRole("dialog", { name: /Gold Furlong/ });
  await expect(details.getByText("Big, kind colt. Ready to race.")).toBeVisible();
  await details.getByRole("button", { name: /Close/ }).click();

  await mine.getByRole("button", { name: "Remove Gold Furlong" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove listing" }).click();
  await expect(page.getByRole("article", { name: /Gold Furlong/ })).toHaveCount(0);
  expect(state.removed).toEqual(["new-1"]);

  await page.getByRole("button", { name: "My listings" }).click();
  await expect(page).toHaveURL(/mine=1/);
  await expect(page.getByRole("heading", { name: "You haven't listed any horses yet." })).toBeVisible();
});

test("admins can remove any listing; layout fits a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mockApp(page, { role: "admin", listings: [row("a", "Northern Ledger")] });
  await page.goto("/marketplace");
  await expect(page.getByRole("button", { name: "Remove Northern Ledger" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Northern Ledger" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(page.getByRole("complementary", { name: "Filter horses" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

/* ---------- Photos and videos (optional) ---------- */

// A 1x1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Records a real, short WebM clip in the test browser (Chromium can't play MP4/H.264). */
async function recordClip(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext("2d")!;
    const recorder = new MediaRecorder(canvas.captureStream(15), { mimeType: "video/webm" });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    let frame = 0;
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        ctx.fillStyle = frame % 2 ? "#1f6b45" : "#c9a24a";
        ctx.fillRect(0, 0, 160, 90);
        if (++frame > 12) {
          clearInterval(timer);
          resolve();
        }
      }, 60);
    });
    recorder.stop();
    await stopped;
    const bytes = new Uint8Array(await new Blob(parts, { type: "video/webm" }).arrayBuffer());
    let text = "";
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text);
  });
  return Buffer.from(base64, "base64");
}

async function fillHorse(dialog: ReturnType<Page["getByRole"]>, name: string) {
  await dialog.getByLabel("Horse name").fill(name);
  await dialog.getByLabel("Price (USD)").fill("30000");
  await dialog.getByLabel("Breed").selectOption("thoroughbred");
  await dialog.getByLabel("Discipline").selectOption("flat-racing");
  await dialog.getByLabel("Type").selectOption("racing-prospect");
  await dialog.getByLabel("Gender").selectOption("filly");
  await dialog.getByLabel("Color").selectOption("bay");
  await dialog.getByLabel("Age (years)").fill("2");
  await dialog.getByLabel("Height (hands)").selectOption({ label: "15.2 hh" });
  await dialog.getByLabel("Location").fill("Ocala, Florida");
  await dialog.getByLabel(/I agree to the Marketplace rules/).check();
}
const mediaInput = (dialog: ReturnType<Page["getByRole"]>) => dialog.locator('input[type="file"][accept*="video/mp4"]');

test("sellers add photos and videos (optional); buyers see and play them", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto("/marketplace");
  const clip = await recordClip(page);
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = dialog.getByRole("group", { name: /Photos & videos/ });
  await expect(box).toContainText("Optional");
  await expect(box).not.toContainText("Required");
  await expect(box).toContainText("100 MB each");
  await fillHorse(dialog, "Reel Runner");

  await mediaInput(dialog).setInputFiles([
    { name: "side.png", mimeType: "image/png", buffer: PNG },
    { name: "jog.webm", mimeType: "video/webm", buffer: clip },
  ]);
  await expect(dialog.locator(".mkm-photo.is-ready")).toHaveCount(2);
  // A still frame was made in the browser and sent after the video.
  await expect.poll(() => [...state.files.values()].find((f) => f.kind === "video")?.poster?.length ?? 0).toBeGreaterThan(100);
  const [photoId] = [...state.files.entries()].find(([, f]) => f.kind === "photo")!;
  const [videoId, video] = [...state.files.entries()].find(([, f]) => f.kind === "video")!;
  expect(video.type).toBe("video/webm");
  expect(video.query).toMatchObject({ kind: "video", width: "160", height: "90" });
  expect(video.body.equals(clip)).toBe(true);

  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  expect(state.posted[0]).toMatchObject({ mediaIds: [photoId, videoId], documentIds: [] });

  const card = page.getByRole("article", { name: /Reel Runner/ });
  await card.getByRole("button", { name: "View Reel Runner: 1 photo, 1 video" }).click();
  const details = page.getByRole("dialog", { name: /Reel Runner/ });
  await details.getByRole("tab", { name: "Video 2" }).click();
  const player = details.locator("video").first();
  await expect(player).toHaveAttribute("src", `/api/marketplace/media/${videoId}`);
  // The browser really loads it.
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1);
});

test("a listing with only a video uses its still frame on the card", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto("/marketplace");
  const clip = await recordClip(page);
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await fillHorse(dialog, "Only Moving");
  await mediaInput(dialog).setInputFiles({ name: "walk.webm", mimeType: "video/webm", buffer: clip });
  await expect(dialog.locator(".mkm-photo.is-ready")).toHaveCount(1);
  await expect.poll(() => [...state.files.values()][0]?.poster?.length ?? 0).toBeGreaterThan(100);
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  const card = page.getByRole("article", { name: /Only Moving/ });
  const cover = card.locator("img.mkm-card-img");
  await expect(cover).toHaveAttribute("src", /\/api\/marketplace\/media\/up-\d+\/poster$/);
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(card.locator(".mkm-card-play")).toBeVisible();
});

test("while files are kept in Supabase, a video over 50 MB is stopped before it uploads", async ({ page }) => {
  const state = await mockApp(page, { videoBytes: 50 * 1024 * 1024 });
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await expect(dialog.getByRole("group", { name: /Photos & videos/ })).toContainText("50 MB each");
  // Playwright only passes files over 50 MB from disk.
  const big = test.info().outputPath("long.webm");
  writeFileSync(big, Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(50 * 1024 * 1024)]));
  await mediaInput(dialog).setInputFiles(big);
  await expect(dialog.getByRole("alert").filter({ hasText: "too big (videos up to 50 MB for now)" })).toBeVisible();
  expect(state.files.size).toBe(0);
});

test("removing an upload before saving drops it; the form fits a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const state = await mockApp(page);
  await page.goto("/marketplace");
  const clip = await recordClip(page);
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await mediaInput(dialog).setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: PNG },
    { name: "b.webm", mimeType: "video/webm", buffer: clip },
  ]);
  await expect(dialog.locator(".mkm-photo.is-ready")).toHaveCount(2);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll(".mk-form *")].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length,
  );
  expect(wide).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Remove video 2" }).click();
  await expect(dialog.locator(".mkm-photo")).toHaveCount(1);
  await expect.poll(() => state.dropped.length).toBe(1);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(() => state.dropped.length).toBe(2);
  expect(new Set(state.dropped)).toEqual(new Set(state.files.keys()));
});

/* ---------- Photos & videos: Add photo / Add video buttons ---------- */

const mediaBox = (dialog: ReturnType<Page["getByRole"]>) => dialog.getByRole("group", { name: /Photos & videos/ });
const pngFile = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

/** Clicks an Add button and picks `files` in the file chooser it opens (which allows several files). */
async function choose(page: Page, button: ReturnType<Page["getByRole"]>, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button.click()]);
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles(files);
}

test("photos & videos: separate Add photo and Add video buttons; empty is fine and the listing publishes without any", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = mediaBox(dialog);
  await expect(box).toContainText("Optional");
  await expect(box.getByRole("button", { name: "Add photo", exact: true })).toBeEnabled();
  await expect(box.getByRole("button", { name: "Add video", exact: true })).toBeEnabled();
  // No big upload box, no tiles, no meter and no counts until something is added.
  await expect(box.locator(".mkm-drop")).toHaveCount(0);
  await expect(box.locator(".mkm-meter")).toHaveCount(0);
  await expect(box.locator(".mkm-photo")).toHaveCount(0);
  await expect(box.locator(".mkm-photos")).toBeHidden();
  await expect(box.locator(".mkm-counts")).toBeHidden();
  // Each button has its own file input for its own kind of file.
  const accepts = await box.locator('input[type="file"]').evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).accept));
  expect(accepts).toHaveLength(2);
  expect(accepts[0]).toContain("image/");
  expect(accepts[0]).not.toContain("video/");
  expect(accepts[1]).toContain("video/mp4");
  expect(accepts[1]).not.toContain("image/");

  await fillHorse(dialog, "Plain Listing");
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  expect(state.posted[0]).toMatchObject({ name: "Plain Listing", mediaIds: [], documentIds: [] });
});

test("photos & videos: add files one at a time or several at once; tiles, cover and order work as before", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto("/marketplace");
  const clip = await recordClip(page);
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = mediaBox(dialog);
  const addPhoto = box.getByRole("button", { name: "Add photo", exact: true });
  const addVideo = box.getByRole("button", { name: "Add video", exact: true });

  // One photo.
  await choose(page, addPhoto, [pngFile("one.png")]);
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(1);
  await expect(box.locator(".mkm-photos")).toBeVisible();
  await expect(box.locator(".mkm-counts")).toHaveText("1 photo · 0 videos");
  // Later, two more at once.
  await choose(page, addPhoto, [pngFile("two.png"), pngFile("three.png")]);
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(3);
  // Then a video.
  await choose(page, addVideo, [{ name: "trot.webm", mimeType: "video/webm", buffer: clip }]);
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(4);
  await expect(box.locator(".mkm-counts")).toHaveText("3 photos · 1 video");
  await expect(box.locator(".mkm-photo").first().locator(".mkm-cover-tag")).toHaveText("Cover");

  // Cover, order and removal are unchanged.
  await box.getByRole("button", { name: "Make video 4 the cover" }).click();
  await expect(box.locator(".mkm-photo").first()).toHaveClass(/is-video/);
  await box.getByRole("button", { name: "Remove photo 4" }).click();
  await expect(box.locator(".mkm-photo")).toHaveCount(3);
  await expect.poll(() => state.dropped.length).toBe(1);

  await fillHorse(dialog, "Step By Step");
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  const [videoId] = [...state.files.entries()].find(([, f]) => f.kind === "video")!;
  expect((state.posted[0] as { mediaIds: string[] }).mediaIds).toHaveLength(3);
  expect((state.posted[0] as { mediaIds: string[] }).mediaIds[0]).toBe(videoId);
});

test("photos & videos: each button stops at its own limit (8 photos, 3 videos)", async ({ page }) => {
  await mockApp(page);
  await page.goto("/marketplace");
  const clip = await recordClip(page);
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = mediaBox(dialog);
  const addPhoto = box.getByRole("button", { name: "Add photo", exact: true });
  const addVideo = box.getByRole("button", { name: "Add video", exact: true });

  // Nine photos picked: eight are added, the ninth gets the usual message.
  await choose(page, addPhoto, Array.from({ length: 9 }, (_, i) => pngFile(`p${i}.png`)));
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(8);
  await expect(box.locator(".mkm-counts")).toContainText("8 photos (the most) · 0 videos");
  await expect(box.locator(".mkm-counts")).toContainText("Up to 8 photos.");
  await expect(addPhoto).toBeDisabled();
  await expect(addVideo).toBeEnabled();

  await choose(page, addVideo, [1, 2, 3].map((n) => ({ name: `v${n}.webm`, mimeType: "video/webm", buffer: clip })));
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(11);
  await expect(addVideo).toBeDisabled();
  await expect(box.locator(".mkm-counts")).toContainText("8 photos (the most) · 3 videos (the most)");

  // Removing a photo makes room for a photo again; videos stay full.
  await box.getByRole("button", { name: "Remove photo 2" }).click();
  await expect(addPhoto).toBeEnabled();
  await expect(addVideo).toBeDisabled();
});

test("photos & videos: files dropped anywhere on the section are added (and checked)", async ({ page }) => {
  await mockApp(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = mediaBox(dialog);
  const files = await page.evaluateHandle((png) => {
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "dropped.png", { type: "image/png" }));
    data.items.add(new File([new Uint8Array([37, 80, 68, 70])], "papers.pdf", { type: "application/pdf" }));
    return data;
  }, PNG.toString("base64"));
  // A visible drop area says files can be dropped (on a computer).
  const zone = box.locator(".mkm-add-zone");
  await expect(zone).toBeVisible();
  await expect(zone).toContainText("Drop photos or videos here, or");
  await expect(zone.locator(".mkm-hint-touch")).toBeHidden();
  // Dropped on the help text, not on a button: the whole section takes files, and the area lights up meanwhile.
  const help = box.locator(".mkm-help");
  await help.dispatchEvent("dragover", { dataTransfer: files });
  await expect(box).toHaveClass(/is-drag/);
  await expect(zone).toContainText("Drop to add them");
  await expect.poll(() => zone.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)"); // fades in
  await help.dispatchEvent("drop", { dataTransfer: files });
  await expect(box).not.toHaveClass(/is-drag/);
  // With files in, the area becomes a slim row under the tiles.
  await expect(zone).toHaveClass(/is-compact/);
  await expect(zone).toContainText("Drop more here, or");
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(1);
  await expect(box.locator(".mkm-counts")).toContainText("1 photo · 0 videos");
  await expect(box.locator(".mkm-counts")).toContainText("papers.pdf isn't a photo or video (add PDFs under Documents).");
});

test("photos & videos: the Add buttons share one row and fit a 320px phone, empty and with files", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mockApp(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  const box = mediaBox(dialog);
  const fits = async () => {
    // Both measured at the same moment (the dialog may still be sliding in).
    const [photo, video] = await box
      .locator(".mkm-add-media")
      .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
    expect(Math.abs(photo.y - video.y)).toBeLessThan(1);
    expect(photo.height).toBeGreaterThanOrEqual(44);
    expect(video.height).toBeGreaterThanOrEqual(44);
    expect(video.x + video.width).toBeLessThanOrEqual(320);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll(".mk-form *")].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length,
    );
    expect(wide).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  };
  await fits();
  await choose(page, box.getByRole("button", { name: "Add photo", exact: true }), [pngFile("a.png"), pngFile("b.png")]);
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(2);
  await fits();
});

test("photos & videos: on a phone (no mouse to drag with) the area says Add photos or videos instead", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await mockApp(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const box = mediaBox(page.getByRole("dialog", { name: "List a horse" }));
  const zone = box.locator(".mkm-add-zone");
  await expect(zone.locator(".mkm-hint-touch")).toHaveText("Add photos or videos");
  await expect(zone.locator(".mkm-hint-drag")).toBeHidden();
  await choose(page, box.getByRole("button", { name: "Add photo", exact: true }), [pngFile("a.png")]);
  await expect(box.locator(".mkm-photo.is-ready")).toHaveCount(1);
  // Once there are files, just the two buttons.
  await expect(zone.locator(".mkm-add-hint")).toBeHidden();
  await expect(box.getByRole("button", { name: "Add video", exact: true })).toBeVisible();
  await context.close();
});

/* ---------- Listing form dropdowns on phones (in-page lists where supported) ---------- */

/** The List a horse form on a phone (touch, 390×844), in the given theme. Skips where the browser has no in-page select list. */
async function phoneForm(browser: Browser, theme: "light" | "dark" = "light") {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const state = await mockApp(page);
  await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
  await page.goto("/marketplace");
  test.skip(!(await page.evaluate(() => CSS.supports("appearance", "base-select"))), "This browser keeps the phone's own picker.");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await expect(dialog.getByLabel("Breed")).toBeVisible();
  return { context, page, state, dialog };
}

/** Where an open select's list sits: the select, its first option, and how high the list may grow. */
const listBox = (select: Locator) =>
  select.evaluate((s: HTMLSelectElement) => {
    const box = s.getBoundingClientRect();
    const first = s.options[0].getBoundingClientRect();
    const picker = getComputedStyle(s, "::picker(select)");
    return {
      open: s.matches(":open"),
      select: { top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width },
      first: { top: first.top, bottom: first.bottom, left: first.left, right: first.right, width: first.width },
      maxHeight: parseFloat(picker.maxBlockSize),
      viewport: { width: innerWidth, height: innerHeight },
    };
  });

test("phone dropdowns: the list opens right under its field, as wide as the field, with a capped height", async ({ browser }) => {
  const { context, dialog } = await phoneForm(browser);
  const breed = dialog.getByLabel("Breed");
  expect(await breed.evaluate((s) => getComputedStyle(s).appearance)).toBe("base-select");
  await breed.evaluate((s) => s.scrollIntoView({ block: "center" }));
  await breed.click();
  const at = await listBox(breed);
  expect(at.open).toBe(true);
  // Connected: the list starts just below the field (a small gap), lines up with it and is about as wide.
  expect(at.first.top - at.select.bottom).toBeGreaterThanOrEqual(0);
  expect(at.first.top - at.select.bottom).toBeLessThanOrEqual(14);
  expect(Math.abs(at.first.left - at.select.left)).toBeLessThanOrEqual(10);
  expect(at.first.width).toBeGreaterThanOrEqual(at.select.width - 20);
  expect(at.first.right).toBeLessThanOrEqual(at.viewport.width);
  // A reasonable height on a phone, not the whole screen.
  expect(at.maxHeight).toBeLessThanOrEqual(320);
  expect(at.maxHeight).toBeLessThanOrEqual(at.viewport.height * 0.45 + 1);
  await context.close();
});

test("phone dropdowns: Discipline's long list scrolls inside the menu; the tapped option is chosen and sent", async ({ browser }) => {
  const { context, page, state, dialog } = await phoneForm(browser);
  await fillHorse(dialog, "Scroll Test"); // selectOption still works on these selects
  const discipline = dialog.getByLabel("Discipline");
  await discipline.evaluate((s) => s.scrollIntoView({ block: "center" }));
  const fieldTop = (await discipline.boundingBox())!.y;
  await discipline.click();
  const at = await listBox(discipline);
  expect(at.open).toBe(true);
  // The last choice is further down than the list is tall: it's reached by scrolling the list, not the page.
  const last = discipline.getByRole("option", { name: "Unstarted / none yet" });
  const lastTop = await last.evaluate((o) => o.getBoundingClientRect().top);
  expect(lastTop - at.first.top).toBeGreaterThan(at.maxHeight);
  const scrolled = await discipline.evaluate((s: HTMLSelectElement) => {
    const option = [...s.options].at(-1)!;
    option.scrollIntoView({ block: "nearest" });
    const r = option.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, hit: document.elementFromPoint(r.left + 10, (r.top + r.bottom) / 2) === option };
  });
  expect(scrolled.hit).toBe(true);
  expect(scrolled.bottom).toBeLessThanOrEqual(at.viewport.height);
  expect(Math.abs((await discipline.boundingBox())!.y - fieldTop)).toBeLessThan(2); // the form didn't move
  await last.click();
  await expect(discipline).toHaveValue("unstarted");
  expect(await discipline.evaluate((s) => s.matches(":open"))).toBe(false);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Publish listing" }).click();
  await closeSharePack(page);
  expect(state.posted[0]).toMatchObject({ name: "Scroll Test", discipline: "unstarted" });
  await context.close();
});

test("phone dropdowns: near the bottom of the screen the list opens above its field and stays on screen", async ({ browser }) => {
  const { context, dialog } = await phoneForm(browser);
  const height = dialog.getByLabel("Height (hands)");
  await height.evaluate((s) => s.scrollIntoView({ block: "end" }));
  await height.click();
  const at = await listBox(height);
  expect(at.open).toBe(true);
  expect(at.viewport.height - at.select.bottom).toBeLessThan(at.maxHeight); // no room below
  expect(at.first.bottom).toBeLessThanOrEqual(at.select.top); // so it opened above
  expect(at.first.top).toBeGreaterThanOrEqual(0);
  expect(at.select.top - at.first.top).toBeLessThanOrEqual(at.maxHeight + 16);
  await context.close();
});

test("phone dropdowns: Escape or a tap outside an open list closes only the list, not the form", async ({ browser }) => {
  const { context, page, dialog } = await phoneForm(browser);
  const breed = dialog.getByLabel("Breed");
  await breed.click();
  expect(await breed.evaluate((s) => s.matches(":open"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await breed.evaluate((s) => s.matches(":open"))).toBe(false);
  await breed.click();
  await page.mouse.click(195, 40); // the dimmed page above the form
  await expect(dialog).toBeVisible();
  expect(await breed.evaluate((s) => s.matches(":open"))).toBe(false);
  // With no list open, Escape still closes the form as before.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await context.close();
});

for (const [theme, colors] of [
  ["dark", { background: "rgb(10, 29, 19)", border: "rgb(36, 69, 58)", text: "rgb(236, 245, 239)" }],
  ["light", { background: "rgb(255, 255, 255)", border: "rgb(219, 226, 236)", text: "rgb(11, 19, 36)" }],
] as const)
  test(`phone dropdowns: the list uses the ${theme} theme's field colours`, async ({ browser }) => {
    const { context, dialog } = await phoneForm(browser, theme);
    const color = dialog.getByLabel("Color");
    await color.click();
    const look = await color.evaluate((s: HTMLSelectElement) => {
      const picker = getComputedStyle(s, "::picker(select)");
      return { background: picker.backgroundColor, border: picker.borderTopColor, text: getComputedStyle(s.options[1]).color };
    });
    expect(look).toEqual(colors);
    await context.close();
  });

test("dropdowns: desktop, and the Marketplace sort and filters, keep the usual select", async ({ page, browser }) => {
  await mockApp(page);
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  for (const label of ["Breed", "Discipline", "Height (hands)"])
    expect(await dialog.getByLabel(label).evaluate((s) => getComputedStyle(s).appearance)).not.toBe("base-select");
  // On a phone the form's selects change, but the page's sort and filters don't.
  const { context, page: phone } = await phoneForm(browser);
  const others = await phone
    .locator("select")
    .evaluateAll((all) => all.filter((s) => !s.closest(".mk-form")).map((s) => getComputedStyle(s).appearance));
  expect(others.length).toBeGreaterThan(0);
  expect(others).not.toContain("base-select");
  await context.close();
});

const SELLER = "5e11e700-0000-4000-8000-000000000001";

test("message seller: a quick reply goes to the seller and opens the chat", async ({ page }) => {
  const state = await mockApp(page, { listings: [row(SELLER, "Northern Ledger"), row("mine-1", "My Own Horse", { mine: true })] });
  await page.goto("/marketplace");
  // Your own listing has no Message button.
  await expect(page.getByRole("article", { name: /My Own Horse/ }).getByRole("button", { name: /^Message/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Northern Ledger", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const form = dialog.getByRole("form", { name: "Message Alice Seller" });
  const box = form.getByRole("textbox", { name: "Your message" });
  await expect(box).toHaveValue("Hi, is this still available?");
  await form.getByRole("button", { name: "Is the price negotiable?" }).click();
  await expect(box).toHaveValue("Is the price negotiable?");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/messages\/c0ffee00-0000-4000-8000-000000000001$/);
  expect(state.messages).toHaveLength(1);
  expect(state.messages[0].id).toBe(SELLER);
  expect(state.messages[0].body).toBe("Is the price negotiable?");
  expect(state.messages[0].clientId).toMatch(/^[0-9a-f-]{36}$/);
});

test("message seller: the card's Message button opens the message box at once; own listings have none", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const state = await mockApp(page, { listings: [row(SELLER, "Northern Ledger"), row("mine-1", "My Own Horse", { mine: true })] });
  const detailLoads: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/marketplace\/listings\/[^/]+$/.test(new URL(r.url()).pathname)) detailLoads.push(r.url());
  });
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "Message Alice Seller about Northern Ledger" }).click();
  const dialog = page.getByRole("dialog");
  const box = dialog.getByRole("textbox", { name: "Your message" });
  // The box is ready and on screen right away: no gallery, nothing loaded first.
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("region", { name: "Photos and videos" })).toHaveCount(0);
  expect(detailLoads).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // The full listing is one tap away.
  await dialog.getByRole("button", { name: "View listing" }).click();
  await expect(page.getByRole("dialog").getByRole("region", { name: "Photos and videos" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /close/i }).first().click();

  // Sending from the quick dialog opens the chat.
  await page.getByRole("button", { name: "Message Alice Seller about Northern Ledger" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/messages\/c0ffee00-0000-4000-8000-000000000001$/);
  expect(state.messages).toHaveLength(1);
  expect(state.messages[0].body).toBe("Hi, is this still available?");

  await page.goto("/marketplace");
  await page.getByRole("button", { name: "My Own Horse", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("form", { name: /^Message/ })).toHaveCount(0);
});

test("a chat's listing card link opens that listing; a removed one says so", async ({ page }) => {
  await mockApp(page, { listings: [row(SELLER, "Northern Ledger")] });
  await page.goto(`/marketplace?listing=${SELLER}`);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Northern Ledger" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /close/i }).first().click();
  await expect(page).toHaveURL(/\/marketplace$/);
  await page.goto("/marketplace?listing=99999999-9999-4999-8999-999999999999");
  await expect(page.getByRole("alert")).toContainText("This listing is no longer available.");
  await expect(page).toHaveURL(/\/marketplace$/);
});
