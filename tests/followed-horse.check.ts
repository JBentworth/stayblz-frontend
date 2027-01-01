import assert from "node:assert/strict";
import test from "node:test";
import { careerSummaryLinked } from "../src/horses/careerSummary.ts";
import { followedHorsePath, isFollowedHorse } from "../src/horses/followedHorse.ts";

const CHIRINGO = "83f5985a-758d-48ce-87a9-3cf5965f0dea";

test("a Virtual Stable follow is not an owned horse, even when the list still says mine", () => {
  assert.equal(isFollowedHorse({ id: CHIRINGO, mine: true, source: "formfav", virtual: true, virtualHorseId: CHIRINGO }), true);
  assert.equal(isFollowedHorse({ id: CHIRINGO, following: true, mine: false }), true);
  assert.equal(isFollowedHorse({ id: "22222222-2222-4222-8222-222222222222", mine: true, source: "owner" }), false);
});

test("followed cards use profilePath, then the virtual id", () => {
  assert.equal(
    followedHorsePath({ id: CHIRINGO, profilePath: "/h/gallops%7CChiringo" }),
    "/h/gallops%7CChiringo",
  );
  assert.equal(followedHorsePath({ id: CHIRINGO, virtual: true }), `/h/${CHIRINGO}`);
  assert.equal(
    followedHorsePath({ id: CHIRINGO, raceData: { code: "gallops", name: "Chiringo" } }),
    "/h/gallops%7CChiringo",
  );
});

test("career summary is not requested for a followed virtual id", () => {
  assert.equal(careerSummaryLinked({ id: CHIRINGO, virtual: true, source: "formfav" }), false);
  assert.equal(careerSummaryLinked({ id: "22222222-2222-4222-8222-222222222222", source: "owner" }), true);
});
