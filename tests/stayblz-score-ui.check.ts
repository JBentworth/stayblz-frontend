import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/stayblz/stayblz-score.css"), "utf8");
const card = readFileSync(join(root, "src/stayblz/StayblzScoreCard.tsx"), "utf8");

test("mobile factor rows stack in one column and desktop labels keep a minimum width", () => {
  assert.match(css, /\.ss-factor\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*\.ss-factor\s*\{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*\.ss-factor-value[\s\S]*grid-column:\s*1/);
  assert.match(css, /@media\s*\(max-width:\s*767px\)\s*\{[\s\S]*\.ss-factor-points[\s\S]*text-align:\s*left/);
  assert.match(css, /\.ss-factor-label\s*\{[^}]*min-width:\s*8\.5rem/s);
  assert.doesNotMatch(css, /\.ss-factor-label\s*\{[^}]*overflow-wrap:\s*anywhere/s);
});

test("score card hides a factor note that repeats the bold value", () => {
  assert.match(card, /sameFactorText\(factor\.value,\s*note\)/);
  assert.match(card, /showNote \? <span className="ss-factor-note">/);
});
