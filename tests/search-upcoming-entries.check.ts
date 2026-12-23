import assert from "node:assert/strict";
import { test } from "node:test";
import { dedupeEntryHits, entryHitsFromBody, entrySubtitle } from "../src/components/community/entrySearch.ts";

test("entry search labels future and past rows and keeps one row per horse", () => {
  assert.equal(
    entrySubtitle({ when: "future", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7 }),
    "Entered Oaklawn Park · Sat Dec 26 · R7",
  );
  assert.equal(
    entrySubtitle({ when: "past", track: "Oaklawn Park", raceDate: "2026-12-12", raceNumber: 3 }),
    "Last ran Oaklawn Park · Dec 12, 2026",
  );
  const hits = entryHitsFromBody([
    { horseName: "Classic Legacy", track: "Oaklawn Park", raceDate: "2026-12-12", raceNumber: 3, when: "past", trainer: "Kenneth McPeek" },
    { horseName: "Classic Legacy", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, when: "future", trainer: "Kenneth McPeek" },
    { horseName: "Other Horse", track: "Churchill Downs", raceDate: "2026-11-01", raceNumber: 2, when: "past" },
    { horseName: "Offsite", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, when: "future", link: "https://www.equibase.com/horse" },
  ]);
  assert.equal(hits[0]?.name, "Classic Legacy");
  assert.equal(hits[0]?.subtitle, "Entered Oaklawn Park · Sat Dec 26 · R7");
  assert.equal(hits[0]?.to.startsWith("/h/ff_"), true);
  assert.equal(hits.some((hit) => hit.to.includes("equibase")), false);
  assert.equal(hits.filter((hit) => hit.name === "Classic Legacy").length, 1);
  assert.deepEqual(dedupeEntryHits(hits, ["Classic Legacy"]).map((hit) => hit.name), ["Offsite", "Other Horse"]);
});
