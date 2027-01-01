import assert from "node:assert/strict";
import { test } from "node:test";
import { entryPageFromBody } from "../src/components/community/entrySearch.ts";
import { canonicalHorseOgUrl, previewHorseFromShareId } from "../src/share/horseOg.ts";
import {
  canonicalHorseShareUrl,
  cleanHorseShareUrl,
  horseShareLoginPath,
} from "../src/share/horseShare.ts";
import {
  canonicalRaceHorseShareId,
  decodeHorseShareId,
  horseSharePagePath,
  isHorseShareId,
  isLowercaseRaceHorseShareId,
  isRaceDataHorseShareId,
  parseRaceHorseShareId,
} from "../src/share/horseShareId.ts";

const FF =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDaGlyaW5nbyIsImJyZWVkIjoiIiwidHJhaW5lciI6IiIsInN0YXJ0cyI6bnVsbCwid2lucyI6bnVsbCwicGxhY2VzIjpudWxsLCJsb2ciOm51bGx9";
const RACE = "gallops|classic legacy";
const ENCODED = "gallops%7Cclassic%20legacy";

test("legacy ff_ ids and race-data keys are accepted encoded or decoded", () => {
  assert.equal(isHorseShareId(FF), true);
  assert.equal(isHorseShareId(RACE), true);
  assert.equal(isHorseShareId(ENCODED), true);
  assert.equal(isHorseShareId("harness|some horse"), true);
  assert.equal(isHorseShareId("nonexistent-qa-test"), true);
  assert.equal(decodeHorseShareId(ENCODED), RACE);
  assert.equal(decodeHorseShareId(RACE), RACE);
  assert.deepEqual(parseRaceHorseShareId(ENCODED), { code: "gallops", name: "classic legacy" });
  assert.equal(isRaceDataHorseShareId(FF), true);
  assert.equal(isRaceDataHorseShareId(RACE), true);
  assert.equal(isRaceDataHorseShareId("member-horse-1"), false);
});

test("invalid or malicious horse ids stay rejected", () => {
  assert.equal(isHorseShareId(""), false);
  assert.equal(isHorseShareId("   "), false);
  assert.equal(isHorseShareId("gallops|"), false);
  assert.equal(isHorseShareId("gallops|   "), false);
  assert.equal(isHorseShareId("../etc/passwd"), false);
  assert.equal(isHorseShareId("gallops|../secret"), false);
  assert.equal(isHorseShareId("foo/bar"), false);
  assert.equal(isHorseShareId("foo\\bar"), false);
  assert.equal(isHorseShareId("%2e%2e%2fhidden"), false);
  assert.equal(isHorseShareId("a".repeat(481)), false);
  assert.equal(isHorseShareId(`gallops|${"n".repeat(201)}`), false);
  assert.equal(isHorseShareId("not a horse"), false);
  assert.equal(horseSharePagePath("../x"), "");
});

test("generated horse paths and share links stay URL-encoded", () => {
  assert.equal(horseSharePagePath(RACE), "/h/gallops%7Cclassic%20legacy");
  assert.equal(horseSharePagePath(ENCODED), "/h/gallops%7Cclassic%20legacy");
  assert.equal(horseSharePagePath(FF), `/h/${FF}`);
  assert.equal(canonicalHorseShareUrl(RACE), "https://stayblz-app.com/h/gallops%7Cclassic%20legacy");
  assert.equal(canonicalHorseOgUrl(ENCODED), "https://stayblz-app.com/h/gallops%7Cclassic%20legacy");
  assert.equal(
    cleanHorseShareUrl("https://stayblz-app.com/h/gallops%7Cclassic%20legacy?promptFollow=1"),
    "https://stayblz-app.com/h/gallops%7Cclassic%20legacy",
  );
  assert.equal(
    horseShareLoginPath(RACE),
    `/login?returnTo=${encodeURIComponent("/h/gallops%7Cclassic%20legacy")}`,
  );
});

test("lowercase race-data keys canonicalize to the stored horse name", () => {
  assert.equal(isLowercaseRaceHorseShareId("gallops|aero star"), true);
  assert.equal(isLowercaseRaceHorseShareId("gallops|Aero Star"), false);
  assert.equal(isLowercaseRaceHorseShareId(FF), false);
  assert.equal(canonicalRaceHorseShareId("gallops", "Aero Star"), "gallops|Aero Star");
  assert.equal(horseSharePagePath("gallops|Aero Star"), "/h/gallops%7CAero%20Star");
});

test("race-data keys seed a preview and search keeps the encoded profile path", () => {
  const og = previewHorseFromShareId(ENCODED);
  assert.equal(og?.name, "classic legacy");
  assert.equal(og?.code, "gallops");
  assert.equal(og?.raceData, true);
  assert.equal(previewHorseFromShareId(FF)?.name, "Chiringo");
  const page = entryPageFromBody({
    results: [
      {
        horseName: "Classic Legacy",
        horseKey: RACE,
        code: "gallops",
        profilePath: "/h/gallops%7Cclassic%20legacy",
      },
    ],
  });
  assert.equal(page.hits[0]?.to, "/h/gallops%7Cclassic%20legacy");
});
