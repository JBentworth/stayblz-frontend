import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { listingMatchesKeyword, listingMatchesLocation, cardThumbUrl } from "../src/components/marketplace/listingQuery.ts";
import { previewLine } from "../src/components/messenger/format.tsx";
import { reconnectDelayMs } from "../src/barn-watch/playback.ts";

test("SB-127 keyword and Utah location filters hide listings that do not match", () => {
  const utah = { name: "Desert Star", location: "Ogden, Utah", sellerName: "Ann", sire: "Tapit", dam: "Mare" };
  const florida = { name: "Public Mare", location: "Ocala, Florida", sellerName: "Seller" };
  assert.equal(listingMatchesLocation(utah, "Utah"), true);
  assert.equal(listingMatchesLocation(florida, "Utah"), false);
  assert.equal(listingMatchesKeyword(utah, "tapit"), true);
  assert.equal(listingMatchesKeyword(florida, "tapit"), false);
  assert.equal(cardThumbUrl("/api/marketplace/media/abc"), "/api/marketplace/media/abc?w=640");
});

test("SB-126 chat previews drop raw bold markers", () => {
  assert.equal(previewLine({ lastMessage: "**On my way**", lastMessageMine: true }), "You: On my way");
  assert.equal(previewLine({ lastMessage: "**On my way**", lastMessageMine: false }).includes("**"), false);
});

test("SB-124 first reconnect retry is allowed to start without the later backoff ladder", () => {
  assert.ok(reconnectDelayMs(2, () => 0.5) >= 1_000);
});

test("SB-125 Claim Game starts picks before remote rules and reloads only when they differ", () => {
  const board = readFileSync("src/claim-game/Board.tsx", "utf8");
  assert.match(board, /loadPicks\(local, dayWindowRef\.current/);
  assert.match(board, /if \(!sameScoutRules\(next, local\)\) await loadPicks\(next/);
});

test("SB-122 nominations shop loads one upcoming page and shows the skeleton first", () => {
  const directory = readFileSync("src/nominations/StakesDirectory.tsx", "utf8");
  const hub = readFileSync("src/nominations/NominationsHub.tsx", "utf8");
  assert.match(directory, /loadFirstPage\(filter\)/);
  assert.doesNotMatch(directory, /loadEveryPage/);
  assert.match(directory, /LoadState loading=\{races === null/);
  assert.match(hub, /nominationsApi\.filters\(breed\)/);
  assert.match(hub, /loadScheduleBrowse\(\)/);
  assert.match(hub, /status: "upcoming"/);
});

test("SB-127 marketplace calls one listings endpoint after auth settles", () => {
  const page = readFileSync("src/pages/Marketplace.tsx", "utf8");
  assert.match(page, /signedIn \? `\/api\/marketplace\/listings/);
  assert.match(page, /\/api\/public\/marketplace/);
  assert.match(page, /auth\.loading/);
  assert.match(page, /placeholder="Horse, sire, or dam"/);
  assert.doesNotMatch(page, /mkm-card-blur/);
});

test("FE #664 tab bar side margins stay symmetric with safe-area insets", () => {
  const css = readFileSync("src/components/layout-glass.css", "utf8");
  assert.match(css, /left: max\(10px, env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\)\)/);
  assert.match(css, /right: max\(10px, env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\)\)/);
});

test("FE #652 Add to group waits for the group list", () => {
  const source = readFileSync("src/watch-groups/AddToGroupButton.tsx", "utf8");
  assert.match(source, /Loading groups/);
  assert.match(source, /groupsReady/);
});
