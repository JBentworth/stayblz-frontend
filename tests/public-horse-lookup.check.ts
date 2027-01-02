import assert from "node:assert/strict";
import test from "node:test";
import { parsePublicFacts } from "../src/horses/publicFactsParse.ts";
import {
  ageFromYear,
  foalingStateCode,
  matchChoice,
  parsePublicProfile,
  planLookupWrites,
  yearFrom,
} from "../src/horses/publicProfile.ts";

const POOLBOY = {
  horseName: "KCross Poolboy",
  matched: true,
  suggestions: [
    { field: "breed", suggested: "Quarter Horse", source: "Equibase", blank: true },
    { field: "sex", suggested: "Gelding", source: "Equibase" },
    { field: "careerRecord", suggested: "12-4-3-2", source: "Equibase" },
  ],
  profileFields: {
    breed: "Quarter Horse",
    sex: "Gelding",
    color: "Sorrel",
    foalingDate: "2019-04-12",
    foalingYear: 2019,
    foaledIn: "Oklahoma",
    breeder: "K Cross Farms",
    sire: "Poolboy",
    dam: "KCross Dream",
    damSire: "First Down Dash",
    owner: "K Cross Racing",
    trainer: "A. Trainer",
    jockey: "J. Rider",
    careerRecord: "12-4-3-2",
    careerEarnings: "$186,420",
    peakSpeedFigure: "98",
  },
  facts: [{ label: "Sire", value: "Poolboy", source: "Equibase" }],
  raceHistory: [
    { date: "2024-05-18", track: "Los Alamitos", race: "Grade 1 Derby", finish: "1", speedFigure: "98", chartUrl: "https://www.equibase.com/premium/eqbPDFChart.cfm?RACE=1" },
  ],
  suggestedBio: "KCross Poolboy is a 2019 Quarter Horse gelding by Poolboy.",
  referenceLinks: [
    { label: "Equibase", url: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1" },
    { label: "Stud farm", url: "https://www.example.com/kcross" },
  ],
  sources: ["Equibase", "FormFav", "Stud farm"],
};

const horse = {
  breed: "",
  sex: "",
  foaledYear: null,
  color: "Bay",
  sire: "",
  dam: "",
  trainer: "",
  location: "",
  description: "",
  records: [],
};

test("a rich lookup fills the public profile and keeps official links", () => {
  const profile = parsePublicProfile(POOLBOY);
  assert.equal(profile.matched, true);
  assert.equal(profile.horseName, "KCross Poolboy");
  assert.equal(profile.fields.breed, "Quarter Horse");
  assert.equal(profile.fields.sire, "Poolboy");
  assert.equal(profile.fields.foaledIn, "Oklahoma");
  assert.equal(profile.fields.careerEarnings, "$186,420");
  assert.equal(profile.suggestedBio.includes("Poolboy"), true);
  assert.equal(profile.raceHistory[0]?.speedFigure, "98");
  assert.equal(profile.raceHistory[0]?.chartUrl.startsWith("https://www.equibase.com/"), true);
  assert.deepEqual(profile.referenceLinks.map((link) => link.label), ["Equibase", "Stud farm"]);
  assert.ok(profile.sources.includes("Equibase"));
  assert.ok(profile.sources.includes("FormFav"));
  assert.ok(profile.sources.includes("Stud farm"));
});

test("a lookup registration number maps onto the public profile", () => {
  const rooted = parsePublicProfile({
    matched: true,
    horseName: "Bundle Doe",
    registrationNumber: 4847210,
    profileFields: { breed: "Quarter Horse" },
  });
  assert.equal(rooted.matched, true);
  assert.equal(rooted.fields.registrationNumber, "4847210");
  const nested = parsePublicProfile({
    matched: true,
    horseName: "Bundle Doe",
    profileFields: { registration_number: "4847210", breed: "Quarter Horse" },
  });
  assert.equal(nested.fields.registrationNumber, "4847210");
});

test("an empty or unmatched lookup does not invent a profile", () => {
  assert.equal(parsePublicProfile({}).matched, false);
  assert.equal(parsePublicProfile({ matched: false, suggestions: [], facts: [], sources: [] }).matched, false);
  assert.equal(parsePublicProfile({ matched: false, profileFields: { breed: "Quarter Horse" } }).matched, false);
  assert.equal(parsePublicProfile({ facts: [], raceRecords: [], sources: [] }).raceHistory.length, 0);
});

test("lookup writes skip a typed field and refresh an auto-filled one", () => {
  const skipped = planLookupWrites([
    { id: "color", label: "Color", current: "Bay", blank: false, next: "Sorrel", owned: null },
    { id: "breed", label: "Breed", current: "", blank: true, next: "Quarter Horse", owned: null },
  ]);
  assert.deepEqual(skipped.map((row) => row.id), ["breed"]);
  const refreshed = planLookupWrites([
    { id: "breed", label: "Breed", current: "Quarter Horse", blank: false, next: "Quarter Horse", owned: "Quarter Horse" },
    { id: "sire", label: "Sire", current: "Wrong Sire", blank: false, next: "Poolboy", owned: "Wrong Sire" },
  ]);
  assert.deepEqual(refreshed.map((row) => row.id), ["sire"]);
  assert.equal(refreshed[0]?.previous, "Wrong Sire");
});

test("public facts keep the older suggestion shape and add the richer fields", () => {
  const older = parsePublicFacts(
    {
      facts: [
        { field: "sire", value: "Into Mischief", source: "Equibase" },
        { field: "dam", value: "Leslie's Lady", source: "Equibase" },
        { field: "foalYear", value: 2018, source: "Catalog" },
      ],
      raceRecords: [{ raceDate: "2024-06-01", track: "Churchill Downs", raceName: "Allowance", finish: 1, source: "Chart" }],
    },
    { ...horse, sire: "Into Mischief" },
  );
  assert.equal(older.fields.find((row) => row.field === "sire")?.blank, false);
  assert.equal(older.fields.find((row) => row.field === "dam")?.blank, true);
  assert.equal(older.records.length, 1);
  assert.equal(older.raceHistory[0]?.track, "Churchill Downs");

  const rich = parsePublicFacts(POOLBOY, horse);
  assert.equal(rich.fields.find((row) => row.field === "breeder")?.value, "K Cross Farms");
  assert.equal(rich.fields.find((row) => row.field === "description")?.value.includes("gelding"), true);
  assert.equal(rich.fields.find((row) => row.field === "color")?.blank, false);
  assert.equal(rich.fields.find((row) => row.field === "sire")?.blank, true);
  assert.equal(rich.referenceLinks.length, 2);
  assert.equal(rich.records[0]?.record.notes.includes("98"), true);
});

test("a suggested bio stays whole past 255 characters", () => {
  const bio = `KCross Poolboy is a 2019 Quarter Horse gelding.\n\n${"He won at Los Alamitos and stayed sound in training. ".repeat(24)}`.trim();
  assert.ok(bio.length > 1200);
  const profile = parsePublicProfile({ ...POOLBOY, suggestedBio: bio });
  assert.equal(profile.suggestedBio, bio);
  assert.ok(profile.suggestedBio.length > 255);
  assert.equal(profile.suggestedBio.includes("\n\n"), true);
});

test("foaling year, state, and age come from the public values", () => {
  assert.equal(yearFrom("2019-04-12"), "2019");
  assert.equal(foalingStateCode("Oklahoma"), "OK");
  assert.equal(foalingStateCode("ok"), "OK");
  assert.equal(ageFromYear("2019", 2026), "7");
  assert.equal(matchChoice("Quarter Horse", [{ value: "quarter-horse", label: "Quarter Horse" }]), "quarter-horse");
  assert.equal(matchChoice("Sorrel", [{ value: "chestnut", label: "Chestnut" }]), "");
});
