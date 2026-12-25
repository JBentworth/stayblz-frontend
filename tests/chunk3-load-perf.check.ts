import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("community feed paints from /feed without waiting on sidebar people or horses", () => {
  const source = readFileSync("src/pages/Feeds.tsx", "utf8");
  assert.match(source, /community\.feed\(scope/);
  assert.match(source, /onReady=\{\(\) => setFeedReady\(true\)\}/);
  assert.match(source, /sideReady \?/);
  assert.match(source, /personHorses\(me\.id\)/);
  assert.match(source, /stayblz\.load\.community-feed/);
  assert.doesNotMatch(source, /await community\.personHorses/);
});

test("messages starts list, profile, and folders together and defers chat photos", () => {
  const messenger = readFileSync("src/components/messenger/Messenger.tsx", "utf8");
  const avatar = readFileSync("src/components/messenger/ChatAvatar.tsx", "utf8");
  assert.match(messenger, /Promise\.allSettled/);
  assert.match(messenger, /peopleApi\.folders/);
  assert.match(messenger, /peopleApi\.profile/);
  assert.match(messenger, /afterShellIdle/);
  assert.match(messenger, /list\.status !== "ready"/);
  assert.match(messenger, /ChatMediaReadyContext/);
  assert.match(avatar, /IntersectionObserver/);
  assert.match(avatar, /mediaReady && inView/);
});

test("slow nav routes prefetch on intent and split heavy chunks", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  const prefetch = readFileSync("src/routePrefetch.ts", "utf8");
  const stallions = readFileSync("src/pages/Stallions.tsx", "utf8");
  const auctions = readFileSync("src/pages/Auctions.tsx", "utf8");
  const tv = readFileSync("src/pages/StayblzTV.tsx", "utf8");
  const paddock = readFileSync("src/pages/Paddock.tsx", "utf8");
  assert.match(app, /bindRoutePrefetch\(\)/);
  assert.match(app, /prefetchNavChunks\(\)/);
  assert.match(prefetch, /pointerover/);
  assert.match(prefetch, /focusin/);
  assert.match(stallions, /lazy\(\(\) => import\("\.\.\/components\/stallions\/StallionPage"\)\)/);
  assert.match(auctions, /lazy\(\(\) => import\("\.\.\/components\/auction\/SaleHipsPage"\)\)/);
  assert.match(tv, /lazy\(\(\) => import\("\.\.\/components\/stayblz-data\/FormFavLists"\)/);
  assert.match(paddock, /lazy\(\(\) => import\("\.\.\/components\/paddock\/PaddockMeeting"\)\)/);
});
