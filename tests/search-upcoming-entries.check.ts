import assert from "node:assert/strict";
import { test } from "node:test";
import { entryHitsFromBody, entryPageFromBody, entrySubtitle, hideRowsCoveredByEntries } from "../src/components/community/entrySearch.ts";
import { registeredPedigreeName } from "../src/share/horseDisplay.ts";

const liveClassic = {
  query: "Classic Legacy",
  limit: 20,
  offset: 0,
  total: 1,
  hasMore: false,
  results: [
    {
      horseName: "Classic Legacy",
      horseKey: "gallops|classic legacy",
      code: "gallops",
      sex: null,
      foalYear: null,
      age: 0,
      sire: "Into Mischief",
      dam: "Distorted Legacy",
      trainer: "Cipriano Contreras",
      nextEntry: {
        track: "Oaklawn Park",
        raceDate: "2026-12-26",
        raceNumber: 7,
        postPosition: 7,
        finishPosition: null,
        trainer: "Cipriano Contreras",
      },
      lastRace: null,
      when: "Entered",
      isFollowed: false,
      profilePath: "/h/gallops%7Cclassic%20legacy",
      historyPath: "/api/public/racing-horses/history?code=gallops&name=Classic%20Legacy",
      follow: { source: "formfav", formfavName: "Classic Legacy", formfavCode: "gallops" },
    },
  ],
};

test("entry search labels future and past rows and keeps one row per horse", () => {
  assert.equal(
    entrySubtitle({ when: "future", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7 }),
    "Oaklawn Park · Sat Dec 26 · Race 7",
  );
  assert.equal(
    entrySubtitle({ when: "past", track: "Oaklawn Park", raceDate: "2026-12-12", raceNumber: 3 }),
    "Oaklawn Park · Dec 12, 2026",
  );
  assert.equal(
    entrySubtitle({ when: "future", track: "Oaklawn Park", raceDate: "", raceNumber: 7, postPosition: 7 }),
    "Oaklawn Park · Race 7 · Post 7",
  );
  const hits = entryHitsFromBody([
    { horseName: "Classic Legacy", track: "Oaklawn Park", raceDate: "2026-12-12", raceNumber: 3, when: "past", trainer: "Kenneth McPeek" },
    { horseName: "Classic Legacy", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, when: "future", trainer: "Kenneth McPeek" },
    { horseName: "Other Horse", track: "Churchill Downs", raceDate: "2026-11-01", raceNumber: 2, when: "past" },
    { horseName: "Offsite", track: "Oaklawn Park", raceDate: "2026-12-26", raceNumber: 7, when: "future", link: "https://www.equibase.com/horse" },
  ]);
  assert.equal(hits[0]?.name, "Classic Legacy");
  assert.equal(hits[0]?.subtitle, "Oaklawn Park · Sat Dec 26 · Race 7");
  assert.equal(hits[0]?.to.startsWith("/h/ff_"), true);
  assert.equal(hits.some((hit) => hit.to.includes("equibase")), false);
  assert.equal(hits.filter((hit) => hit.name === "Classic Legacy").length, 1);
  assert.deepEqual(hideRowsCoveredByEntries([{ name: "Classic Legacy" }, { name: "Kept Horse" }], hits).map((row) => row.name), ["Kept Horse"]);
});

test("live upcoming-entries payload keeps nested entry facts and a working horse page", () => {
  const page = entryPageFromBody(liveClassic);
  assert.equal(page.total, 1);
  assert.equal(page.hasMore, false);
  assert.equal(page.latestDate, "2026-12-26");
  assert.equal(page.hits.length, 1);
  const hit = page.hits[0];
  assert.equal(hit?.name, "Classic Legacy");
  assert.equal(hit?.subtitle, "Oaklawn Park · Sat Dec 26 · Race 7 · Post 7");
  assert.equal(hit?.pedigree, "Into Mischief × Distorted Legacy");
  assert.equal(hit?.trainer, "Cipriano Contreras");
  assert.equal(hit?.badge, "Entered");
  assert.equal(hit?.to.startsWith("/h/ff_"), true);
  assert.equal(hit?.to.includes("gallops|"), false);
  assert.equal(hit?.to.includes("%7C"), false);
});

test("partial Chiringo payload keeps the entry row with next and last race", () => {
  const page = entryPageFromBody({
    query: "Chiringo",
    partial: true,
    total: 1,
    results: [
      {
        horseName: "Chiringo",
        code: "gallops",
        sire: "Bolt d'Oro",
        dam: "Street Love",
        trainer: "Genaro Garcia",
        nextEntry: { track: "Oaklawn Park", raceDate: "2026-12-27", raceNumber: 5, postPosition: 14 },
        lastRace: { track: "oaklawn-park", raceDate: "2026-12-18", raceNumber: 10, finishPosition: 3 },
        when: "Entered",
        profilePath: "/h/gallops%7Cchiringo",
        follow: { formfavName: "Chiringo", formfavCode: "gallops" },
      },
    ],
  });
  assert.equal(page.hits.length, 1);
  assert.equal(page.hits[0]?.subtitle, "Oaklawn Park · Sun Dec 27 · Race 5 · Post 14");
  assert.equal(page.hits[0]?.lastLine, "Last ran Oaklawn Park · Dec 18, 2026 · Finished 3rd");
  assert.equal(page.hits[0]?.followName, "Chiringo");
  assert.deepEqual(hideRowsCoveredByEntries([{ name: "Chiringo" }], page.hits), []);
  assert.equal(registeredPedigreeName("Bolt Doro", "Bolt D'Oro", "Bolt d'Oro"), "Bolt D'Oro");
});
