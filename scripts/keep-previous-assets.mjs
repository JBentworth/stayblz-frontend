#!/usr/bin/env node
/**
 * Copy the live site's hashed /assets files into a new build when the new build
 * does not already contain them. An open tab can keep asking for the previous
 * deploy's chunk names until it reloads; Vercel otherwise serves only the
 * current deployment's files.
 */
import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const LIVE = process.env.STAYBLZ_LIVE_ORIGIN || "https://stayblz-app.com";
const target = process.argv[2];
if (!target) {
  console.error("usage: node scripts/keep-previous-assets.mjs <static-dir>");
  process.exit(1);
}

const assetPath = /(?:\/)?assets\/[A-Za-z0-9._-]+\.(?:js|css|mjs|map|woff2?|png|jpg|jpeg|svg|webp)/g;

async function read(url) {
  const response = await fetch(url, { cache: "no-store", redirect: "follow" });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response;
}

function collect(text, into) {
  for (const match of text.matchAll(assetPath)) {
    into.add(match[0].startsWith("/") ? match[0] : `/${match[0]}`);
  }
}

async function mapPool(items, limit, worker) {
  const pending = new Set();
  for (const item of items) {
    const task = Promise.resolve()
      .then(() => worker(item))
      .finally(() => pending.delete(task));
    pending.add(task);
    if (pending.size >= limit) await Promise.race(pending);
  }
  await Promise.all(pending);
}

async function liveAssets() {
  const found = new Set();
  const html = await (await read(`${LIVE}/`)).text();
  collect(html, found);
  const seen = new Set();
  while (true) {
    const batch = [...found].filter((path) => /\.(?:js|css|mjs)$/.test(path) && !seen.has(path));
    if (!batch.length) break;
    for (const path of batch) seen.add(path);
    await mapPool(batch, 8, async (path) => {
      try {
        collect(await (await read(`${LIVE}${path}`)).text(), found);
      } catch {
        /* A missing live chunk is skipped; the new build still ships. */
      }
    });
  }
  return [...found];
}

async function main() {
  const assetsDir = join(target, "assets");
  mkdirSync(assetsDir, { recursive: true });
  let paths = [];
  try {
    paths = await liveAssets();
  } catch (error) {
    console.warn(`keep-previous-assets: live manifest unavailable (${error instanceof Error ? error.message : error})`);
    return;
  }
  let copied = 0;
  await mapPool(paths, 8, async (path) => {
    const dest = join(target, path.replace(/^\//, ""));
    if (existsSync(dest)) return;
    try {
      const response = await read(`${LIVE}${path}`);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
      copied += 1;
    } catch {
      /* Skip a file the live site no longer has. */
    }
  });
  console.log(`keep-previous-assets: kept ${copied} previous file(s) beside ${paths.length} live asset path(s)`);
}

await main();
