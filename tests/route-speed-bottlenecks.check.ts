import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("my horses does not preload every cover photo and keeps later cards lazy", () => {
  const page = readFileSync("src/pages/MyHorses.tsx", "utf8");
  const cover = readFileSync("src/components/community/horseCover.tsx", "utf8");
  assert.doesNotMatch(page, /preloadHorseCovers/);
  assert.match(page, /eagerPhoto=\{index < 6\}/);
  assert.match(page, /lazy\(\(\) => import\("\.\.\/components\/community\/HorseEditor"\)\)/);
  assert.match(cover, /loading=\{eager \? "eager" : "lazy"\}/);
  assert.match(cover, /decoding="async"/);
});

test("marketplace listing cards lazy-load off-screen photos", () => {
  const source = readFileSync("src/pages/Marketplace.tsx", "utf8");
  assert.match(source, /loading=\{eager \? "eager" : "lazy"\}/);
  assert.match(source, /decoding="async"/);
  assert.match(source, /eager=\{index < 6\}/);
  assert.match(source, /lazy\(\(\) => import\("\.\.\/components\/marketplace\/FollowedHorsesTab"\)\)/);
  assert.doesNotMatch(source, /mkm-card-img" src=\{picture\} alt="" loading="eager"/);
});

test("nominations shop loads the first race page and leaves later pages on demand", () => {
  const source = readFileSync("src/nominations/StakesDirectory.tsx", "utf8");
  const hub = readFileSync("src/nominations/NominationsHub.tsx", "utf8");
  assert.match(source, /loadFirstPage/);
  assert.match(source, /Show more stakes/);
  assert.doesNotMatch(source, /for \(let offset = 100/);
  assert.doesNotMatch(source, /Promise\.all\(offsets\.map/);
  assert.match(hub, /import StakesDirectory from "\.\/StakesDirectory"/);
  assert.match(hub, /lazy\(\(\) => import\("\.\/TrackDirectory"\)\)/);
});

test("messages paints the chat list before folders and profile", () => {
  const source = readFileSync("src/components/messenger/Messenger.tsx", "utf8");
  assert.match(source, /list\.status !== "ready"/);
  assert.match(source, /afterShellIdle/);
  assert.match(source, /lazy\(\(\) => import\("\.\/ChatInfo"\)\)/);
  assert.match(source, /lazy\(\(\) => import\("\.\/PeoplePanel"\)\)/);
});

test("stallions directory lazy-loads later photos and does not wait on racing overview", () => {
  const page = readFileSync("src/pages/Stallions.tsx", "utf8");
  const directory = readFileSync("src/components/stallions/Directory.tsx", "utf8");
  const card = readFileSync("src/components/stallions/StallionCard.tsx", "utf8");
  const home = readFileSync("src/components/stallions/BreedHome.tsx", "utf8");
  assert.doesNotMatch(page, /racing-overview|useRacingOverview/);
  assert.doesNotMatch(directory, /racing-overview|useRacingOverview/);
  assert.doesNotMatch(home, /racing-overview|useRacingOverview/);
  assert.match(directory, /eagerPhoto=\{index < 6\}/);
  assert.match(card, /loading=\{eager \? "eager" : "lazy"\}/);
  assert.match(card, /decoding="async"/);
});
