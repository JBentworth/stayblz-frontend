import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isLinkPreviewCrawler } from "../src/share/horseOg.ts";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FACEBOOK = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

test("people opening a horse page are not treated as link-preview crawlers", () => {
  assert.equal(isLinkPreviewCrawler(CHROME), false);
  assert.equal(isLinkPreviewCrawler(IPHONE), false);
  assert.equal(isLinkPreviewCrawler(""), false);
});

test("social crawlers still count as link-preview clients", () => {
  assert.equal(isLinkPreviewCrawler(FACEBOOK), true);
  assert.equal(isLinkPreviewCrawler("Facebot/1.0"), true);
  assert.equal(isLinkPreviewCrawler("Twitterbot/1.0"), true);
  assert.equal(isLinkPreviewCrawler("Slackbot-LinkExpanding 1.0"), true);
  assert.equal(isLinkPreviewCrawler("WhatsApp/2.0"), true);
  assert.equal(isLinkPreviewCrawler("Applebot/0.1"), true);
});

test("horse middleware waits for share data only for crawlers", () => {
  const source = readFileSync("middleware.ts", "utf8");
  assert.match(source, /isLinkPreviewCrawler/);
  assert.match(source, /crawler && HORSE_OG_ID\.test\(id\)/);
  assert.match(source, /await loadHorseShare\(id\)/);
});

test("shared horse pages can open before the session check finishes", () => {
  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(source, /pathname\.startsWith\("\/h\/"\)/);
  assert.match(source, /publicFirstPaint/);
  assert.match(source, /PublicHorse\.preload\(\)/);
});

test("signed-out horse pages skip FormFav race-card lookups", () => {
  const source = readFileSync("src/pages/PublicHorse.tsx", "utf8");
  assert.match(source, /if \(!user\) \{\s*setCardPedigree\(\{\}\);\s*setCardLookup\("done"\);/s);
});

test("a refreshing horse history is polled again within a second", () => {
  const source = readFileSync("src/pages/PublicHorse.tsx", "utf8");
  assert.match(source, /setTimeout\(\(\) => load\(\), (750|HISTORY_POLL_MS)\)/);
  assert.match(source, /HISTORY_POLL_MS = 750/);
  assert.match(source, /cache: polls > 1 \? "no-store"/);
});

test("stored horse content stays visible while background refresh continues", () => {
  const facts = readFileSync("src/pages/HorseProfileFacts.tsx", "utf8");
  const history = readFileSync("src/pages/PublicHorseHistory.tsx", "utf8");
  assert.match(facts, /Updating…/);
  assert.doesNotMatch(facts, /Updating stored profile/);
  assert.match(history, /storedHistoryVisible/);
  assert.match(history, /Updating…/);
});

test("UUID horse pages start claim-value with the route id", () => {
  const source = readFileSync("src/pages/PublicHorse.tsx", "utf8");
  assert.match(source, /\/api\/public\/horses\/\$\{encodeURIComponent\(id\)\}\/claim-value/);
  assert.match(source, /if \(!isHorseShareId\(id\)\) \{\s*setClaimCareer\(null\);/s);
});

test("boot.js starts public horse share and claim-value on /h/ loads", () => {
  const boot = readFileSync("public/boot.js", "utf8");
  const api = readFileSync("src/api.ts", "utf8");
  assert.match(boot, /__stayblzHorseGets/);
  assert.match(boot, /\/api\/public\/horses\//);
  assert.match(boot, /claim-value/);
  assert.match(api, /takePrimedHorseGet/);
});
