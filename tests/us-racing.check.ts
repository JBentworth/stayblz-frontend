import assert from "node:assert/strict";
import test from "node:test";
import { horseInUsRacing, isCanadianTrack, isUsRacingCountry, isUsTrack } from "../src/components/stayblz-data/usRacing.ts";

test("US racing keeps us/usa and blank countries, and drops Canada", () => {
  assert.equal(isUsRacingCountry("us"), true);
  assert.equal(isUsRacingCountry("USA"), true);
  assert.equal(isUsRacingCountry(""), true);
  assert.equal(isUsRacingCountry(null), true);
  assert.equal(isUsRacingCountry("ca"), false);
  assert.equal(isUsRacingCountry("CAN"), false);
  assert.equal(isUsRacingCountry("gb"), false);
});

test("Canadian tracks are dropped even when the country field is missing", () => {
  assert.equal(isCanadianTrack("woodbine", "Woodbine"), true);
  assert.equal(isCanadianTrack("woodbine-mohawk-park", "Woodbine Mohawk Park"), true);
  assert.equal(isUsTrack({ country: "us", slug: "del-mar", track: "Del Mar" }), true);
  assert.equal(isUsTrack({ country: "ca", slug: "woodbine", track: "Woodbine" }), false);
  assert.equal(isUsTrack({ country: null, slug: "mohawk", track: "Mohawk" }), false);
});

test("horses stay when any listed country is US", () => {
  assert.equal(horseInUsRacing(["us"]), true);
  assert.equal(horseInUsRacing(["us", "ca"]), true);
  assert.equal(horseInUsRacing(["ca"]), false);
  assert.equal(horseInUsRacing([]), true);
});
