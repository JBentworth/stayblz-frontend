import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { boxesSeparated, cardLayout, containSize, FRAME_BOX, FRAME_EDGE, FRAME_HEIGHT, FRAME_WIDTH, publicImageId } from "../src/share/frame";
import { decodePng, encodePng, blurAndDarken } from "../api/_og/raster";
import { pngToJpeg } from "../api/_og/jpeg";
import { buildShareMeta, injectShareMeta, parsePublicPost, previewCardHtml, shareDescription, withFramedImage } from "../src/share/ogDocument";
import { attributionFromSearch, isShareablePost, shareUrl } from "../src/share/links";
import { examplePublicPost } from "../src/share/examples";
import { warmFramedCards } from "../src/share/warmCard";

const ME = "11111111-1111-4111-8111-111111111111";
const ART = "/opt/cursor/artifacts";

const followersPost = {
  id: "33333333-3333-4333-8333-333333333333",
  kind: "update",
  body: "Followers only: this one stays inside Stayblz.",
  result: null,
  visibility: "followers",
  createdAt: "2026-12-11T12:00:00Z",
  editedAt: null,
  mine: false,
  author: { id: "44444444-4444-4444-8444-444444444444", name: "Sam Seller", headline: "Trainer" },
  horse: null,
  images: [],
  likes: 1,
  liked: false,
  comments: 0,
};

const person = {
  id: ME,
  name: "Rita Owner",
  headline: "Owner",
  me: true,
  horses: 1,
  starts: 0,
  wins: 0,
  earningsCents: 0,
  followers: 2,
  followingCount: 1,
  posts: 1,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
};

async function mockSignedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const user = { id: ME, username: "rita", displayName: "Rita Owner", role: "member" };
    if (path === "/api/auth/session") return route.fulfill({ json: { user } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/community/me")
      return route.fulfill({ json: { settings: { headline: "Owner", inventoryVisibility: "members", showEarnings: true, listed: true }, person } });
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [], restricted: false } });
    if (path === "/api/community/people") return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [followersPost], next: null } });
    if (path === "/api/community/feed/new") return route.fulfill({ json: { count: 0 } });
    if (path === "/api/public/posts/example-post/share" && method === "POST")
      return route.fulfill({ json: { shares: 9 } });
    if (path === "/api/public/posts/example-post")
      return route.fulfill({
        json: {
          id: "example-post",
          author: { name: "Ava Calder", avatar_url: null, type: "Owner" },
          text: "Northern Hymn worked an easy half-mile this morning and came back looking like herself.",
          images: ["/images/racing-editorial.jpg"],
          horse: { id: "example-horse", name: "Northern Hymn", breed: "Thoroughbred" },
          created_at: "2026-12-12T08:00:00Z",
          counts: { likes: 24, comments: 6, shares: 3 },
        },
      });
    if (path === "/api/community/posts/example-post")
      return route.fulfill({
        json: {
          post: {
            ...followersPost,
            id: "example-post",
            body: "Northern Hymn worked an easy half-mile this morning and came back looking like herself.",
            visibility: "public",
            shareable: true,
            author: { id: "example-ava", name: "Ava Calder", headline: "Owner" },
            horse: { id: "example-horse", name: "Northern Hymn", breed: "Thoroughbred", status: "racing", coverImageId: null },
            likes: 24,
            comments: 6,
            shares: 3,
          },
        },
      });
    return route.fulfill({ json: {} });
  });
}

async function mockSignedOut(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "0");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: null } });
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/auth/signup" && route.request().method() === "POST") {
      return route.fulfill({ json: { requiresVerification: true, message: "Check your email." } });
    }
    if (path === "/api/public/posts/example-post") return route.fulfill({ status: 404, json: { error: "Not found" } });
    return route.fulfill({ json: {} });
  });
}

test("share links, attribution, and preview tags", () => {
  expect(shareUrl(ME, "sharer-1", "x")).toBe(
    `https://stayblz-app.com/p/${ME}?ref=sharer-1&utm_source=x&utm_medium=social&utm_campaign=feed_share`,
  );
  expect(shareUrl("example-post", "", "copy")).not.toContain("ref=");
  expect(isShareablePost({ visibility: "members" })).toBe(true);
  expect(isShareablePost({ visibility: "followers" })).toBe(false);
  expect(isShareablePost({ visibility: "members", shareable: false })).toBe(false);
  expect(isShareablePost({ visibility: "public" })).toBe(true);
  expect(isShareablePost({ visibility: "members", shareable: true })).toBe(true);
  expect(isShareablePost({ visibility: "public", shareable: false })).toBe(false);
  expect(attributionFromSearch("?ref=sharer-1&utm_source=facebook&utm_medium=social&utm_campaign=feed_share&utm_content=a&next=../x")).toEqual({
    ref: "sharer-1",
    utm_source: "facebook",
    utm_medium: "social",
    utm_campaign: "feed_share",
    utm_content: "a",
  });

  const sample = examplePublicPost();
  const parsed = parsePublicPost({
    id: sample.id,
    author: { name: sample.author.name, avatar_url: null, type: sample.author.type },
    text: sample.text,
    images: sample.images,
    horse: sample.horse,
    created_at: sample.createdAt,
    counts: sample.counts,
  });
  expect(parsed?.horse?.name).toBe("Northern Hymn");
  expect(parsePublicPost({ text: "no id" })).toBeNull();

  const flyer = "https://stayblz-app.com/api/public/posts/8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11/images/91b2c3d4-e5f6-4789-a012-b3c4d5e6f708";
  const body = `Perfect Practice is booking Apollitical Jess. ${"Season notes ".repeat(30)}`;
  const card = parsePublicPost({
    post: {
      id: "8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11",
      author: { name: "Jason Berry", type: "user" },
      text: `  <p>${body}</p>  `,
      images: [{ id: "91b2c3d4-e5f6-4789-a012-b3c4d5e6f708", url: "https://api.stayblz-app.com/api/public/posts/8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11/images/91b2c3d4-e5f6-4789-a012-b3c4d5e6f708", width: 1080, height: 1350 }],
      created_at: "2026-12-12T18:00:00.000Z",
      counts: { likes: 1, comments: 0, shares: 0 },
    },
  });
  const flyerMeta = buildShareMeta(card);
  expect(flyerMeta.image).toBe(flyer);
  expect(flyerMeta.imageWidth).toBe(1080);
  expect(flyerMeta.imageHeight).toBe(1350);
  expect(flyerMeta.title).toBe("Jason Berry on Stayblz");
  expect(flyerMeta.description.startsWith("Perfect Practice is booking Apollitical Jess.")).toBe(true);
  expect(flyerMeta.description.endsWith("…")).toBe(true);
  expect(flyerMeta.description.length).toBeLessThanOrEqual(200);
  expect(flyerMeta.description).not.toContain("<");
  expect(shareDescription("   ")).toBe("");
  expect(buildShareMeta(card ? { ...card, text: "  <b></b>  ", images: [] } : null).description).toContain("horse profiles");
  expect(buildShareMeta(card ? { ...card, text: "  <b></b>  ", images: [] } : null).image).toBe("https://stayblz-app.com/share/stayblz-og.png");

  const framed = withFramedImage(flyerMeta, card, "https://stayblz-preview.example");
  expect(framed.description).toBe(flyerMeta.description);
  expect(framed.title).toBe(flyerMeta.title);
  expect(framed.image).toBe(
    "https://stayblz-preview.example/api/og/post/8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11/91b2c3d4-e5f6-4789-a012-b3c4d5e6f708",
  );
  expect(framed.imageWidth).toBe(1200);
  expect(framed.imageHeight).toBe(630);
  expect(framed.imageType).toBe("image/jpeg");
  const framedHtml = injectShareMeta("<html><head><title>x</title></head><body></body></html>", framed);
  expect(framedHtml).toContain('property="og:image:type" content="image/jpeg"');
  expect(framedHtml).toContain(`property="og:image:secure_url" content="${framed.image}"`);
  expect(framedHtml).toContain('property="og:image:width" content="1200"');
  expect(framedHtml).toContain('property="og:image:height" content="630"');
  expect(framedHtml).not.toContain("fb:app_id");
  const previousFlag = process.env.STAYBLZ_OG_JPEG;
  process.env.STAYBLZ_OG_JPEG = "0";
  expect(withFramedImage(flyerMeta, card, "https://stayblz-preview.example").imageType).toBe("image/png");
  if (previousFlag === undefined) delete process.env.STAYBLZ_OG_JPEG;
  else process.env.STAYBLZ_OG_JPEG = previousFlag;
  const seen: string[] = [];
  const previousFetch = globalThis.fetch;
  const previousLocation = (globalThis as { location?: { origin: string } }).location;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    seen.push(String(input));
    return Promise.resolve(new Response(null, { status: 200 }));
  }) as typeof fetch;
  (globalThis as { location: { origin: string } }).location = { origin: "https://stayblz-preview.example" };
  warmFramedCards("8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11", ["91b2c3d4-e5f6-4789-a012-b3c4d5e6f708"]);
  expect(seen).toEqual([
    "https://stayblz-preview.example/api/og/post/8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11/91b2c3d4-e5f6-4789-a012-b3c4d5e6f708",
  ]);
  warmFramedCards("not an id", ["91b2c3d4-e5f6-4789-a012-b3c4d5e6f708"]);
  expect(seen).toHaveLength(1);
  process.env.STAYBLZ_OG_JPEG = "0";
  warmFramedCards("8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11", ["91b2c3d4-e5f6-4789-a012-b3c4d5e6f708"]);
  expect(seen).toHaveLength(1);
  if (previousFlag === undefined) delete process.env.STAYBLZ_OG_JPEG;
  else process.env.STAYBLZ_OG_JPEG = previousFlag;
  globalThis.fetch = previousFetch;
  (globalThis as { location?: { origin: string } }).location = previousLocation;
  expect(framedHtml).toContain('name="twitter:card" content="summary_large_image"');
  expect(framedHtml).toContain(`name="twitter:image" content="${framed.image}"`);
  expect(publicImageId(flyer, card?.id ?? "")).toBe("91b2c3d4-e5f6-4789-a012-b3c4d5e6f708");
  expect(publicImageId(flyer, "someone-else")).toBeNull();
  const fitted = containSize(1080, 1350);
  expect(fitted?.height).toBe(FRAME_BOX.height);
  expect(fitted && fitted.width < FRAME_BOX.width).toBe(true);
  expect(fitted && fitted.height / 630).toBeGreaterThan(0.89);

  const onCard = (layout: NonNullable<ReturnType<typeof cardLayout>>) => {
    for (const part of [layout.flyer, layout.brand]) {
      expect(part.x).toBeGreaterThanOrEqual(FRAME_EDGE - 8);
      expect(part.y).toBeGreaterThanOrEqual(24);
      expect(part.x + part.width).toBeLessThanOrEqual(FRAME_WIDTH - (FRAME_EDGE - 8));
      expect(part.y + part.height).toBeLessThanOrEqual(FRAME_HEIGHT - 24);
    }
    expect(boxesSeparated(layout.flyer, layout.brand, 12)).toBe(true);
  };
  const portrait = cardLayout(1080, 1350);
  expect(portrait?.mode).toBe("panel");
  expect(portrait && portrait.flyer.height / FRAME_HEIGHT).toBeGreaterThan(0.89);
  expect(portrait && Math.abs(portrait.flyer.width / portrait.flyer.height - 1080 / 1350)).toBeLessThan(0.01);
  if (portrait) onCard(portrait);
  const square = cardLayout(1000, 1000);
  expect(square?.mode).toBe("panel");
  if (square) onCard(square);
  const wide = cardLayout(1536, 1024);
  expect(wide?.mode).toBe("badge");
  expect(wide && wide.flyer.height / FRAME_HEIGHT).toBeGreaterThan(0.89);
  expect(wide && Math.abs(wide.flyer.width / wide.flyer.height - 1536 / 1024)).toBeLessThan(0.01);
  if (wide) onCard(wide);
  const cinema = cardLayout(1920, 1080);
  expect(cinema?.mode).toBe("badge");
  if (cinema) onCard(cinema);
  const banner = cardLayout(3000, 800);
  expect(banner?.mode).toBe("badge");
  expect(banner && Math.abs(banner.flyer.width / banner.flyer.height - 3000 / 800)).toBeLessThan(0.02);
  if (banner) onCard(banner);

  const swatch = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
  const roundTrip = decodePng(encodePng(2, 2, swatch));
  expect(roundTrip.width).toBe(2);
  expect(roundTrip.height).toBe(2);
  expect(Array.from(roundTrip.rgba)).toEqual(Array.from(swatch));
  const washed = new Uint8Array(8 * 8 * 4).fill(255);
  blurAndDarken(washed, 8, 8);
  expect(washed[0]).toBeLessThan(180);
  const jpeg = pngToJpeg(encodePng(8, 8, washed));
  expect(jpeg[0]).toBe(0xff);
  expect(jpeg[1]).toBe(0xd8);
  expect(jpeg.byteLength).toBeLessThan(300_000);
  const textless = card ? { ...card, text: "", images: [] } : null;
  const bareCard = withFramedImage(buildShareMeta(textless), textless, "https://stayblz-app.com");
  expect(bareCard.image).toBe("https://stayblz-app.com/share/stayblz-og.png");
  expect(bareCard.imageType).toBe("image/png");
  expect(bareCard.description).toContain("horse profiles");

  const html = readFileSync("index.html", "utf8").replace(/\r\n/g, "\n");
  const before = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const meta = buildShareMeta(parsed, "https://stayblz-app.com/p/example-post?ref=x");
  const out = injectShareMeta(html, meta);
  expect(meta.url).toBe("https://stayblz-app.com/p/example-post");
  expect(meta.image).toBe("https://stayblz-app.com/images/racing-editorial.jpg");
  expect(out.match(/property="og:title"/g)).toHaveLength(1);
  expect(out).toContain(`content="${meta.title}"`);
  expect(out).toContain('name="twitter:card" content="summary_large_image"');
  expect(out).toContain(`property="og:url" content="${meta.url}"`);
  expect(out).not.toContain("Horse Racing, Horses, and Stables in One Place");
  expect([...out.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1])).toEqual(before);
  const hash = "sha256-" + createHash("sha256").update(before[0]).digest("base64");
  const csp = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers.find(
    (header: { key: string }) => header.key === "Content-Security-Policy",
  ).value as string;
  expect(csp).toContain(`'${hash}'`);

  const bare = buildShareMeta(parsed ? { ...parsed, images: [] } : null);
  expect(bare.image).toBe("https://stayblz-app.com/share/stayblz-og.png");
  expect(bare.imageWidth).toBe(1200);
  expect(bare.imageHeight).toBe(630);

  expect(readFileSync("public/sw.js", "utf8")).toContain('const VERSION = "stayblz-v14"');
  expect(readFileSync("public/sw.js", "utf8")).toContain('!url.pathname.startsWith("/p/")');
  expect(readFileSync("public/sw.js", "utf8")).toContain('!url.pathname.startsWith("/h/")');
});

test("a public feed post shares outside Stayblz; a followers post does not", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/community?examples=1");
  const example = page.locator("article", { hasText: "Example — sample post for review" });
  await expect(example).toBeVisible();
  await example.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.getByLabel("Write a post").click();
  await expect(page.getByText("Posts can be shared with a public link.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Who can see this post" })).toHaveCount(0);
  await expect(example.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(page.getByText("Followers only: this one stays inside Stayblz.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Share", exact: true })).toHaveCount(1);

  await example.getByRole("button", { name: "Share" }).click();
  const menu = page.getByRole("menu", { name: "Share this post" });
  await expect(menu).toBeVisible();
  const facebook = menu.getByRole("menuitem", { name: "Facebook" });
  await expect(facebook).toHaveAttribute("href", /utm_source%3Dfacebook/);
  await expect(facebook).toHaveAttribute("href", new RegExp(`ref%3D${ME}`));
  await expect(facebook).toHaveAttribute("href", /utm_medium%3Dsocial/);
  await expect(facebook).toHaveAttribute("href", /utm_campaign%3Dfeed_share/);
  await expect(facebook).toHaveAttribute("target", "_blank");
  await expect(facebook).toHaveAttribute("rel", /noopener/);
  await expect(menu.getByRole("menuitem", { name: "X", exact: true })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "LinkedIn" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "WhatsApp" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Text message" })).toHaveAttribute("href", /^sms:/);
  await expect(menu.getByRole("menuitem", { name: "Email" })).toHaveAttribute("href", /^mailto:/);
  await expect(menu.locator("svg")).toHaveCount(7);

  mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/share-feed-desktop.png` });

  const shared = page.waitForRequest((request) => request.method() === "POST" && request.url().includes("/api/public/posts/example-post/share"));
  await menu.getByRole("menuitem", { name: "Copy link" }).click();
  const request = await shared;
  expect(request.postDataJSON()).toEqual({ network: "copy" });
  await expect(menu.getByRole("menuitem", { name: "Link copied" })).toBeVisible();
  await expect(example.getByRole("button", { name: "Share" })).toContainText("9");
});

test("on a phone, the share menu is the fallback when there is no system share sheet", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/community?examples=1");
  const example = page.locator("article", { hasText: "Example — sample post for review" });
  await example.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await example.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("menu", { name: "Share this post" })).toBeVisible();
  mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/share-feed-mobile.png` });
});

test("a phone with the system share sheet uses it and counts the share", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        (window as unknown as { __shared?: string }).__shared = "yes";
      },
    });
  });
  await mockSignedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const shared = page.waitForRequest((request) => request.method() === "POST" && request.url().includes("/api/public/posts/example-post/share"));
  await page.goto("/community?examples=1");
  await page.locator("article", { hasText: "Example — sample post for review" }).getByRole("button", { name: "Share" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared?: string }).__shared)).toBe("yes");
  expect((await shared).postDataJSON()).toEqual({ network: "native" });
  await expect(page.getByRole("menu", { name: "Share this post" })).toHaveCount(0);
});

test("a logged-out visitor can read a public post and carry the share into sign-up", async ({ page }) => {
  await mockSignedOut(page);
  const query = `examples=1&ref=${ME}&utm_source=facebook&utm_medium=social&utm_campaign=feed_share`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/p/example-post?${query}`);
  await expect(page.getByText("Northern Hymn worked an easy half-mile")).toBeVisible();
  await expect(page.getByText("Northern Hymn").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Join Stayblz free" })).toHaveAttribute("href", new RegExp(`ref=${ME}`));
  await expect(page.getByRole("link", { name: "Join Stayblz free" })).toHaveAttribute("href", /utm_source=facebook/);
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", /utm_campaign=feed_share/);
  mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/share-public-desktop.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${ART}/share-public-mobile.png`, fullPage: true });

  await page.getByRole("link", { name: "Join Stayblz free" }).click();
  await expect(page).toHaveURL(new RegExp(`/signup\\?.*ref=${ME}`));
  await page.getByLabel("First name").fill("Nora");
  await page.getByLabel("Last name").fill("Guest");
  await page.getByLabel("Email address").fill("nora.guest@example.com");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("Stayblz-share1");
  await page.getByRole("textbox", { name: "Confirm password" }).fill("Stayblz-share1");
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  const signup = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/api/auth/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  const body = (await signup).postDataJSON() as Record<string, string>;
  expect(body.ref).toBe(ME);
  expect(body.utm_source).toBe("facebook");
  expect(body.utm_medium).toBe("social");
  expect(body.utm_campaign).toBe("feed_share");
  expect(body.email).toBe("nora.guest@example.com");
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
});

test("a signed-in visitor sees the post and a link back to Feeds", async ({ page }) => {
  await mockSignedIn(page);
  await page.goto("/p/example-post");
  await expect(page.getByRole("link", { name: "Back to Feeds" })).toHaveAttribute("href", "/community");
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Join Stayblz free" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Feeds" }).click();
  await expect(page).toHaveURL(/\/community$/);
});

test("the preview card shows the tags a crawler would read", async ({ page }) => {
  const meta = buildShareMeta(examplePublicPost());
  const html = previewCardHtml(meta, "http://127.0.0.1:5178/images/racing-editorial.jpg").replace(
    "</main>",
    `<h1>No photo on the post</h1><img src="http://127.0.0.1:5178/share/stayblz-og.png" alt="Stayblz share image, 1200 by 630" style="width:100%;border-radius:16px;margin-top:8px" /></main>`,
  );
  await page.setViewportSize({ width: 900, height: 1200 });
  await page.setContent(html, { waitUntil: "load" });
  await expect(page.getByText("og:title")).toBeVisible();
  await expect(page.getByText("summary_large_image", { exact: true })).toBeVisible();
  await expect(page.getByText(meta.url)).toBeVisible();
  mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/share-preview-card.png`, fullPage: true });
});
