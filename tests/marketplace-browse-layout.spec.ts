import { mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { test, expect, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts/marketplace-browse";

function crc32(buf: Buffer) {
  let crc = ~0;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

function png(width: number, height: number, paint: (x: number, y: number) => [number, number, number]) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      const i = row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const FLYER = png(420, 680, (x, y) => {
  if (y < 70) return [28, 42, 74];
  if (y > 610) return [92, 28, 36];
  if (x < 18 || x > 401 || y < 88 || y > 592) return [214, 196, 150];
  if (y > 120 && y < 168) return [36, 52, 88];
  if (y > 200 && y < 430 && x > 70 && x < 350) return [168, 132, 78];
  return [244, 236, 214];
});

const HORSE = png(960, 540, (x, y) => {
  const sky = y < 250;
  if (sky) return [126, 168, 196];
  if (y > 430) return [74, 112, 62];
  const body = x > 280 && x < 700 && y > 250 && y < 430;
  if (body) return [122, 74, 42];
  return [92, 138, 78];
});

type Row = Record<string, unknown> & { id: string; name: string };

const listings: Row[] = [
  {
    id: "foal",
    name: "Foal In Utero",
    price: 100000,
    breed: "thoroughbred",
    discipline: "flat-racing",
    type: "foal",
    gender: "filly",
    color: "bay",
    age: 0,
    heightIn: 0,
    location: "Lexington, Kentucky",
    sellerName: "Racing Member",
    mine: true,
    createdAt: "2026-03-12T12:00:00Z",
    updatedAt: "2026-03-12T12:00:00Z",
    cover: { id: "flyer", kind: "photo", width: 420, height: 680, poster: false },
    photoCount: 2,
    videoCount: 0,
    documentCount: 0,
  },
  {
    id: "marfa",
    name: "Go Marfa Go (Wyoming Bred)",
    price: 6500,
    breed: "quarter-horse",
    discipline: "barrel-racing",
    type: "racehorse",
    gender: "gelding",
    color: "sorrel",
    age: 6,
    heightIn: 60,
    location: "Casper, Wyoming",
    sellerName: "Racing Member",
    mine: true,
    createdAt: "2026-04-02T12:00:00Z",
    updatedAt: "2026-04-02T12:00:00Z",
    cover: { id: "horse-a", kind: "photo", width: 960, height: 540, poster: false },
    photoCount: 8,
    videoCount: 0,
    documentCount: 0,
  },
  {
    id: "night",
    name: "Night Time ($700k+ LTE)",
    price: 25000,
    breed: "thoroughbred",
    discipline: "flat-racing",
    type: "retired-racehorse",
    gender: "mare",
    color: "dark-bay-brown",
    age: 11,
    heightIn: 64,
    location: "Louisville, Kentucky",
    sellerName: "Racing Member",
    mine: true,
    createdAt: "2026-05-18T12:00:00Z",
    updatedAt: "2026-05-18T12:00:00Z",
    cover: { id: "horse-b", kind: "photo", width: 960, height: 540, poster: false },
    photoCount: 4,
    videoCount: 1,
    documentCount: 0,
  },
];

const files: Record<string, Buffer> = {
  flyer: FLYER,
  "horse-a": HORSE,
  "horse-b": HORSE,
};

async function mockBrowse(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } },
      });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/marketplace/listings" && request.method() === "GET")
      return route.fulfill({ json: { listings, more: false } });
    const media = path.match(/^\/api\/marketplace\/media\/([^/]+)$/);
    if (media && files[media[1]]) return route.fulfill({ status: 200, contentType: "image/png", body: files[media[1]] });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
}

function overlaps(a: DOMRect, b: DOMRect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function assertCardLayout(page: Page) {
  const cards = page.locator(".mp-card");
  await expect(cards).toHaveCount(3);
  await expect(page.locator(".mkm-card-img")).toHaveCount(3);
  await expect.poll(async () =>
    page.locator(".mkm-card-img").evaluateAll((images) => images.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
  ).toBe(true);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  for (const name of ["Foal In Utero", "Go Marfa Go (Wyoming Bred)", "Night Time ($700k+ LTE)"]) {
    const card = page.getByRole("article", { name: new RegExp(name.replace(/[()$+]/g, "\\$&")) });
    await expect(card.getByText("Your listing")).toBeVisible();
    await expect(card.getByRole("button", { name: /Share .* to Facebook/ })).toBeVisible();
    const boxes = await card.evaluate((article) => {
      const rect = (selector: string) => article.querySelector(selector)?.getBoundingClientRect() ?? null;
      return {
        type: rect(".mp-type"),
        mine: rect(".mp-mine"),
        counts: rect(".mkm-card-counts"),
        seller: rect(".mp-seller"),
        share: [...article.querySelectorAll("button")].find((button) => /Share/.test(button.textContent ?? ""))?.getBoundingClientRect() ?? null,
        edit: article.querySelector('[aria-label^="Edit"]')?.getBoundingClientRect() ?? null,
        remove: article.querySelector('[aria-label^="Remove"]')?.getBoundingClientRect() ?? null,
        price: rect(".mp-price"),
        img: article.querySelector(".mkm-card-img")
          ? {
              fit: getComputedStyle(article.querySelector(".mkm-card-img")!).objectFit,
              naturalWidth: (article.querySelector(".mkm-card-img") as HTMLImageElement).naturalWidth,
              naturalHeight: (article.querySelector(".mkm-card-img") as HTMLImageElement).naturalHeight,
            }
          : null,
      };
    });
    expect(boxes.type && boxes.mine && boxes.seller && boxes.share && boxes.edit && boxes.remove).toBeTruthy();
    expect(overlaps(boxes.type!, boxes.mine!)).toBe(false);
    const typeFit = await card.locator(".mp-type").evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        title: el.getAttribute("title"),
        text: el.textContent ?? "",
        width: el.getBoundingClientRect().width,
        cardWidth: el.closest(".mp-card")!.getBoundingClientRect().width,
        overflow: style.overflow,
        ellipsis: style.textOverflow,
        clipped: el.scrollWidth > el.clientWidth + 1,
      };
    });
    expect(typeFit.title).toBe(typeFit.text);
    expect(typeFit.overflow).toBe("hidden");
    expect(typeFit.ellipsis).toBe("ellipsis");
    if (typeFit.text === "Foal") expect(typeFit.width).toBeLessThan(typeFit.cardWidth * 0.4);
    if (typeFit.clipped) expect(typeFit.ellipsis).toBe("ellipsis");
    expect(overlaps(boxes.seller!, boxes.share!)).toBe(false);
    expect(overlaps(boxes.share!, boxes.edit!)).toBe(false);
    expect(overlaps(boxes.edit!, boxes.remove!)).toBe(false);
    if (boxes.counts) {
      expect(overlaps(boxes.counts, boxes.type!)).toBe(false);
      expect(overlaps(boxes.counts, boxes.mine!)).toBe(false);
    }
    expect(boxes.seller!.bottom).toBeLessThanOrEqual(boxes.share!.top + 1);
    const colors = await card.evaluate((article) => {
      const price = getComputedStyle(article.querySelector(".mp-price")!).color;
      const text = getComputedStyle(article).color;
      return { price, text };
    });
    expect(colors.price).toBe(colors.text);
    expect(boxes.img?.fit).toBe("contain");
  }

  const flyer = page.getByRole("article", { name: /Foal In Utero/ }).locator(".mkm-card-img");
  await expect(flyer).toHaveJSProperty("naturalWidth", 420);
  await expect(flyer).toHaveJSProperty("naturalHeight", 680);
  const flyerBox = await flyer.evaluate((img) => {
    const image = img as HTMLImageElement;
    const box = image.getBoundingClientRect();
    const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    return { drawnHeight: image.naturalHeight * scale, boxHeight: box.height, drawnWidth: image.naturalWidth * scale, boxWidth: box.width };
  });
  expect(flyerBox.drawnHeight).toBeLessThanOrEqual(flyerBox.boxHeight + 1);
  expect(flyerBox.drawnWidth).toBeLessThanOrEqual(flyerBox.boxWidth + 1);

  const rules = page.getByRole("link", { name: "Marketplace rules" });
  const ruleTone = await rules.evaluate((el) => {
    const color = getComputedStyle(el).color;
    const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return { greenLead: false };
    const [, r, g, b] = match.map(Number);
    return { greenLead: g > r + 40 && g > b + 20 };
  });
  expect(ruleTone.greenLead).toBe(false);
}

async function shot(page: Page, name: string, fullPage = true) {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage });
}

for (const theme of ["light", "dark"] as const) {
  for (const width of [1280, 390] as const) {
    test(`browse grid layout ${width}px ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await mockBrowse(page, theme);
      await page.goto("/marketplace");
      await expect(page.getByRole("article", { name: /Foal In Utero/ })).toBeVisible();
      await expect(page.locator(".mp select")).toHaveCount(0);
      await expect(page.getByText("Racehorse (in training)")).toBeVisible();
      await expect(page.getByText("Retired racehorse")).toBeVisible();
      await assertCardLayout(page);
      await shot(page, `grid-${width}-${theme}`);

      if (width === 1280) {
        await page.getByRole("button", { name: "Breed", exact: true }).click();
        await expect(page.getByRole("listbox", { name: "Breed" })).toBeVisible();
        await shot(page, `dropdown-${width}-${theme}`, false);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("listbox", { name: "Breed" })).toHaveCount(0);
      } else {
        await page.getByRole("button", { name: "Filters" }).click();
        await page.getByRole("button", { name: "Breed", exact: true }).click();
        await expect(page.getByRole("listbox", { name: "Breed" })).toBeVisible();
        await shot(page, `dropdown-${width}-${theme}`, false);
        await page.keyboard.press("Escape");
        await page.getByRole("complementary", { name: "Filter horses" }).getByRole("button", { name: "Close filters" }).click();
        await expect(page.getByRole("complementary", { name: "Filter horses" })).toBeHidden();
      }

      await page.getByRole("button", { name: "List view" }).click();
      await expect(page.locator(".mp-grid.is-list")).toBeVisible();
      await assertCardLayout(page);
      await shot(page, `list-${width}-${theme}`);
    });
  }
}

for (const width of [768, 1440] as const) {
  test(`browse grid stays clear at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockBrowse(page, "light");
    await page.goto("/marketplace");
    await expect(page.getByRole("article", { name: /Foal In Utero/ })).toBeVisible();
    await assertCardLayout(page);
    await page.getByRole("button", { name: "List view" }).click();
    await assertCardLayout(page);
  });
}

test("browse sort and filters use glass lists with keyboard and Escape", async ({ page }) => {
  await mockBrowse(page, "light");
  await page.goto("/marketplace");
  await expect(page.locator(".mp select")).toHaveCount(0);
  const sort = page.getByRole("button", { name: "Sort", exact: true });
  await sort.click();
  await expect(page.getByRole("listbox", { name: "Sort" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/sort=price-asc/);
  await page.getByRole("button", { name: "Breed", exact: true }).click();
  await expect(page.getByRole("listbox", { name: "Breed" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox", { name: "Breed" })).toHaveCount(0);
});
