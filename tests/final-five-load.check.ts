import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("billing starts overview and consents together and does not wait to mount consents", () => {
  const billing = readFileSync("src/pages/Billing.tsx", "utf8");
  const consents = readFileSync("src/components/billing/ConsentHistory.tsx", "utf8");
  const prefetch = readFileSync("src/routeDataPrefetch.ts", "utf8");
  assert.match(billing, /Promise\.all\(\[load\(\), loadBillingConsents/);
  assert.match(billing, /section === "" \|\| section === "methods"/);
  assert.match(billing, /lazy\(\(\) => import\("\.\.\/components\/billing\/CheckoutDialog"\)\)/);
  assert.match(consents, /export function loadBillingConsents/);
  assert.match(prefetch, /\/api\/billing\/overview/);
  assert.match(prefetch, /\/api\/billing\/consents/);
});

test("marketplace splits secondary views and prefetches listings", () => {
  const page = readFileSync("src/pages/Marketplace.tsx", "utf8");
  const prefetch = readFileSync("src/routeDataPrefetch.ts", "utf8");
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(page, /lazy\(\(\) => import\("\.\.\/components\/marketplace\/ListingDetails"\)\)/);
  assert.match(page, /lazy\(\(\) => import\("\.\.\/components\/marketplace\/MessageSellerDialog"\)\)/);
  assert.match(page, /lazy\(\(\) => import\("\.\.\/components\/marketplace\/FollowedHorsesTab"\)\)/);
  assert.match(prefetch, /\/api\/marketplace\/listings/);
  assert.match(page, /prefetchRouteData\(`\/marketplace/);
  assert.doesNotMatch(app, /prefetchRouteData\("\/marketplace"\)/);
});

test("my horses starts cover photos as soon as the list resolves", () => {
  const page = readFileSync("src/pages/MyHorses.tsx", "utf8");
  const cover = readFileSync("src/components/community/horseCover.tsx", "utf8");
  assert.doesNotMatch(page, /preloadHorseCovers/);
  assert.match(page, /eagerPhoto=\{index < 6\}/);
  assert.match(page, /void caringPromise\.then/);
  assert.equal(page.includes("await Promise.all([horsesPromise, caringPromise])"), false);
  assert.match(cover, /loading=\{eager \? "eager" : "lazy"\}/);
  assert.match(cover, /fetchPriority=\{eager \? "high" : "low"\}/);
  assert.match(page, /lazy\(\(\) => import\("\.\.\/components\/community\/HorseEditor"\)\)/);
  assert.match(readFileSync("src/nominations/NominationsHub.tsx", "utf8"), /lazy\(\(\) => import\("\.\/TrackDirectory"\)\)/);
});

test("nominations starts races and filters without waiting on my-schedule", () => {
  const hub = readFileSync("src/nominations/NominationsHub.tsx", "utf8");
  const gate = readFileSync("src/nominations/Gate.tsx", "utf8");
  const cache = readFileSync("src/nominations/scheduleCache.ts", "utf8");
  assert.match(hub, /nominationsApi\.filters/);
  assert.match(hub, /nominationsApi\.races/);
  assert.match(hub, /loadScheduleBrowse/);
  assert.match(hub, /tabParam \?\? "shop"|: "shop"/);
  assert.match(gate, /nominationsApi\.filters/);
  assert.equal(gate.includes("loadSchedule"), false);
  assert.match(cache, /export function loadScheduleBrowse/);
});

test("challenge defers payout-ledger and secondary reads", () => {
  const page = readFileSync("src/challenge/LeaderboardPage.tsx", "utf8");
  assert.equal(page.includes("fetchYearPoolPayouts"), false);
  assert.equal(page.includes("payout-ledger"), false);
  assert.match(page, /afterShellIdle/);
  assert.match(page, /lazy\(\(\) => import\("\.\/HorseChallengeDrawer"\)\)/);
  assert.match(page, /lazy\(\(\) => import\("\.\/ActivityTicker"\)\)/);
});
