import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { decode as decodeJpeg } from "jpeg-js";
import handler from "../api/og/post/[id]/[imageId].ts";
import payHandler from "../api/og/pay/[token].ts";
import { pngToJpeg } from "../api/_og/jpeg.ts";
import { decodePng, encodePng, imageSize } from "../api/_og/raster.ts";
import { renderFramedPng } from "../api/_og/renderCard.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const POST_ID = "8c1a0c2e-6b4a-4f0e-9c1d-2a4b6d8e0f11";
const IMAGE_ID = "91b2c3d4-e5f6-4789-a012-b3c4d5e6f708";
const FALLBACK_PNG = readFileSync(join(ROOT, "public/share/stayblz-og.png"));

function walkRoutableApiFiles(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name.startsWith("_") || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walkRoutableApiFiles(path, files);
    else if (/\.(t|j)sx?$/.test(name)) files.push(path);
  }
  return files;
}

function pngMagic(bytes: Uint8Array): boolean {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function jpegMagic(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function samplePhoto(width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 40;
    rgba[i + 1] = 90;
    rgba[i + 2] = 70;
    rgba[i + 3] = 255;
  }
  return encodePng(width, height, rgba);
}

async function readBody(response: Response): Promise<Uint8Array> {
  return new Uint8Array(await response.arrayBuffer());
}

function withUrl(response: Response, url: string): Response {
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("Vercel only publishes OG helpers that export a default handler", async () => {
  const files = walkRoutableApiFiles(join(ROOT, "api"));
  assert.deepEqual(
    files.map((file) => relative(ROOT, file)).sort(),
    ["api/og/pay-share/[token].ts", "api/og/pay/[token].ts", "api/og/post/[id]/[imageId].ts"],
  );
  for (const file of files) {
    const mod = (await import(pathToFileURL(file).href)) as { default?: unknown };
    assert.equal(typeof mod.default, "function", `${relative(ROOT, file)} must export a default handler`);
  }
  for (const helper of ["logo.ts", "jpeg.ts", "raster.ts", "renderCard.ts"]) {
    assert.equal(statSync(join(ROOT, "api/_og", helper)).isFile(), true);
    assert.throws(() => statSync(join(ROOT, "api/og", helper)));
  }
  assert.equal(statSync(join(ROOT, "api/_og/fonts/Archivo-SemiBold.ttf")).isFile(), true);
});

test("OG post handler returns a branded PNG for missing or invalid ids, never 500", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "https://stayblz-app.com/share/stayblz-og.png") {
      return new Response(FALLBACK_PNG, { status: 200, headers: { "content-type": "image/png" } });
    }
    return originalFetch(input);
  }) as typeof fetch;
  try {
    for (const path of [
      "/api/og/post/not-an-id/also-bad",
      "/api/og/post/only-one",
      "/api/og/post/",
      `/api/og/post/${POST_ID}/bad id`,
    ]) {
      const response = await handler(new Request(`https://stayblz-app.com${path}`));
      assert.notEqual(response.status, 500);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.equal(response.headers.get("x-stayblz-og"), "fallback");
      const bytes = await readBody(response);
      assert.equal(pngMagic(bytes), true);
      assert.ok(bytes.byteLength > 100);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OG pay handler returns a PNG and never 500", async () => {
  const originalFetch = globalThis.fetch;
  const payPng = readFileSync(join(ROOT, "public/images/og-pay.png"));
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "https://stayblz-app.com/images/og-pay.png") {
      return new Response(payPng, { status: 200, headers: { "content-type": "image/png" } });
    }
    return new Response("missing", { status: 404 });
  }) as typeof fetch;
  try {
    for (const path of ["/api/og/pay/not-a-token", "/api/og/pay/k7Qm2nX9pL4vR8wY3tZ1uA"]) {
      const response = await payHandler(new Request(`https://stayblz-app.com${path}`));
      assert.notEqual(response.status, 500);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.equal(pngMagic(await readBody(response)), true);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OG post handler returns a 1200×630 JPEG for a public post photo", async () => {
  const photo = samplePhoto(640, 800);
  const originalFetch = globalThis.fetch;
  const source = `https://api.stayblz-app.com/api/public/posts/${POST_ID}/images/${IMAGE_ID}`;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === source) {
      return withUrl(
        new Response(photo, { status: 200, headers: { "content-type": "image/png" } }),
        source,
      );
    }
    if (url === "https://stayblz-app.com/share/stayblz-og.png") {
      return new Response(FALLBACK_PNG, { status: 200, headers: { "content-type": "image/png" } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  const previousFlag = process.env.STAYBLZ_OG_JPEG;
  delete process.env.STAYBLZ_OG_JPEG;
  try {
    const response = await handler(new Request(`https://stayblz-app.com/api/og/post/${POST_ID}/${IMAGE_ID}`));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-stayblz-og"), "framed");
    const bytes = await readBody(response);
    assert.equal(jpegMagic(bytes), true);
    assert.ok(bytes.byteLength > 1000);
    assert.ok(bytes.byteLength <= 300_000);
    const decoded = decodeJpeg(bytes, { useTArray: true });
    assert.equal(decoded.width, 1200);
    assert.equal(decoded.height, 630);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousFlag === undefined) delete process.env.STAYBLZ_OG_JPEG;
    else process.env.STAYBLZ_OG_JPEG = previousFlag;
  }
});

test("OG post handler can still serve the framed PNG when JPEG cards are off", async () => {
  const photo = samplePhoto(1200, 630);
  const originalFetch = globalThis.fetch;
  const source = `https://api.stayblz-app.com/api/public/posts/${POST_ID}/images/${IMAGE_ID}`;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === source) {
      return withUrl(
        new Response(photo, { status: 200, headers: { "content-type": "image/png" } }),
        source,
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  const previousFlag = process.env.STAYBLZ_OG_JPEG;
  process.env.STAYBLZ_OG_JPEG = "0";
  try {
    const response = await handler(new Request(`https://stayblz-app.com/api/og/post/${POST_ID}/${IMAGE_ID}`));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("x-stayblz-og"), "framed");
    const bytes = await readBody(response);
    assert.equal(pngMagic(bytes), true);
    const decoded = decodePng(bytes);
    assert.equal(decoded.width, 1200);
    assert.equal(decoded.height, 630);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousFlag === undefined) delete process.env.STAYBLZ_OG_JPEG;
    else process.env.STAYBLZ_OG_JPEG = previousFlag;
  }
});

test("OG post handler falls back when the source photo is missing", async () => {
  const originalFetch = globalThis.fetch;
  const source = `https://api.stayblz-app.com/api/public/posts/${POST_ID}/images/${IMAGE_ID}`;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === source) {
      return withUrl(new Response("missing", { status: 404 }), source);
    }
    if (url === "https://stayblz-app.com/share/stayblz-og.png") {
      return new Response(FALLBACK_PNG, { status: 200, headers: { "content-type": "image/png" } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    const response = await handler(new Request(`https://stayblz-app.com/api/og/post/${POST_ID}/${IMAGE_ID}`));
    assert.notEqual(response.status, 500);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-stayblz-og"), "fallback");
    assert.equal(pngMagic(await readBody(response)), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("OG renderer and JPEG helper still emit valid image bytes", async () => {
  const photo = samplePhoto(400, 500);
  const png = await renderFramedPng(photo, "image/png");
  assert.equal(pngMagic(png), true);
  const size = imageSize(png);
  assert.equal(size?.width, 1200);
  assert.equal(size?.height, 630);
  const jpeg = pngToJpeg(png);
  assert.equal(jpegMagic(jpeg), true);
  const decoded = decodeJpeg(jpeg, { useTArray: true });
  assert.equal(decoded.width, 1200);
  assert.equal(decoded.height, 630);
});
