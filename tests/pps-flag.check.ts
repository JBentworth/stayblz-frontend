import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("Past Performances stays off unless /api/features sends pps on", () => {
  const flags = readFileSync("src/features/flags.ts", "utf8");
  assert.match(flags, /pps: boolean/);
  assert.match(flags, /pps: false/);
  assert.match(flags, /next\.pps = flagOn\(source\.pps\) \|\| flagOn\(source\.FEATURE_PPS\)/);
});

test("vercel, robots, and the hidden-route gate send /pps to Stayblz Data", () => {
  const vercel = readFileSync("vercel.json", "utf8");
  assert.match(vercel, /"source":"\/pps","destination":"\/stayblz-data\/entries"/);
  assert.match(vercel, /"source":"\/pps\/:path\*","destination":"\/stayblz-data\/entries"/);
  assert.match(vercel, /"source":"\/entries","destination":"\/stayblz-data\/entries"/);
  assert.match(vercel, /"source":"\/results","destination":"\/stayblz-data\/results"/);
  assert.match(vercel, /"source":"\/stakes","destination":"\/nominations\?tab=shop"/);
  assert.match(vercel, /"source":"\/speed-figures","destination":"\/stayblz-data\/entries"/);
  assert.match(vercel, /"source":"\/betting","destination":"\/stayblz-data\/entries"/);
  const robots = readFileSync("public/robots.txt", "utf8");
  assert.match(robots, /Disallow: \/pps/);
  const sitemap = readFileSync("public/sitemap.xml", "utf8");
  assert.doesNotMatch(sitemap, /\/pps/);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /Navigate to="\/stayblz-data\/entries"/);
  assert.match(app, /PastPerformancesGate/);
});
