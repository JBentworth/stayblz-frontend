import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("catalog, marketplace, and stallions do not block first paint on session or avatars", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  const catalog = readFileSync("src/components/auction/StayblzCatalogView.tsx", "utf8");
  const landing = readFileSync("src/components/auction/CatalogLanding.tsx", "utf8");
  const marketplace = readFileSync("src/pages/Marketplace.tsx", "utf8");
  const avatars = readFileSync("src/components/account/avatars.ts", "utf8");
  const prefetch = readFileSync("src/routeDataPrefetch.ts", "utf8");
  assert.match(app, /publicFirstPaint/);
  assert.match(app, /pathname === "\/marketplace"/);
  assert.match(app, /<Route path="\/marketplace" element=\{<Marketplace standalone \/>\} \/>/);
  assert.match(catalog, /return <CatalogLanding \/>/);
  assert.doesNotMatch(landing, /Loading sale catalogs/);
  assert.match(marketplace, /\/api\/public\/marketplace/);
  assert.match(marketplace, /\/api\/marketplace\/listings/);
  assert.match(avatars, /lookupsArmed/);
  assert.match(avatars, /armAvatarLookups/);
  assert.match(prefetch, /\/api\/catalog\/recent/);
  assert.match(prefetch, /\/api\/public\/stallions/);
});
