import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blackTypeRows,
  commercialValueView,
  dedupeRaceLabel,
  factorRowsFor,
  flagWord,
  hasBlackTypeCopy,
  mergeAbortSignals,
  stakesGradeFor,
  studFeeLine,
  uniqueRaceLabels,
  watchOutsFor,
  whatsGoodFor,
} from "../src/claim-game/cardDisplay.ts";
import { parseEntry, shownClaimPhoto } from "../src/claim-game/parse.ts";
import { valueMeterFor } from "../src/claim-game/picks.ts";

const PHOTO_URL = "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4d/Cat_November_2010-1a.jpg/120px-Cat_November_2010-1a.jpg";

test("race-type lines drop repeated class names", () => {
  assert.equal(dedupeRaceLabel("CLAIMING / CLAIMING"), "CLAIMING");
  assert.equal(dedupeRaceLabel("Claiming | Claiming"), "Claiming");
  assert.deepEqual(uniqueRaceLabels("CLAIMING", "CLAIMING"), ["CLAIMING"]);
  assert.deepEqual(uniqueRaceLabels("Handicap", "Meadowlands Handicap"), ["Meadowlands Handicap"]);
  assert.deepEqual(uniqueRaceLabels("CLM", "Claiming"), ["CLM", "Claiming"]);
});

test("black-type flags parse from the Claim Game board payload", () => {
  const entry = parseEntry({
    id: "bt",
    horseName: "Flag Horse",
    claimingPrice: 12000,
    ownBlackType: true,
    ownBlackTypeText: "At 3: 1st Test S.",
    damBlackType: true,
    damBlackTypeText: "Dam won the Frizette S.",
    ownStakesWinner: true,
    ownStakesPlaced: true,
    damStakesWinner: false,
    damStakesPlaced: true,
  });
  assert.equal(entry?.ownStakesWinner, true);
  assert.equal(entry?.ownStakesPlaced, true);
  assert.equal(entry?.damStakesWinner, false);
  assert.equal(entry?.damStakesPlaced, true);
  assert.deepEqual(
    blackTypeRows(entry!).map((row) => [row.label, flagWord(row.value)]),
    [
      ["Own black type", "Yes"],
      ["Dam black type", "Yes"],
      ["Horse stakes winner", "Yes"],
      ["Horse stakes placed", "Yes"],
      ["Dam stakes winner", "No"],
      ["Dam stakes placed", "Yes"],
    ],
  );
  assert.equal(hasBlackTypeCopy(entry!), true);
});

test("unknown stakes flags stay blank instead of false", () => {
  const entry = parseEntry({
    id: "unknown",
    horseName: "Unknown Flag",
    claimingPrice: 8000,
    ownBlackType: false,
    damBlackType: false,
    ownStakesWinner: null,
    dam_stakes_placed: null,
  });
  assert.equal(entry?.ownStakesWinner, null);
  assert.equal(entry?.damStakesPlaced, null);
  assert.equal(flagWord(entry!.ownStakesWinner), "—");
});

test("unchecked own and dam black type stay unknown instead of No", () => {
  assert.equal(flagWord(true), "Yes");
  assert.equal(flagWord(false), "No");
  assert.equal(flagWord(null), "—");
  assert.equal(flagWord(undefined), "—");

  const missing = parseEntry({
    id: "missing-bt",
    horseName: "Missing Flag",
    claimingPrice: 8000,
  });
  assert.equal(missing?.ownBlackType, null);
  assert.equal(missing?.damBlackType, null);
  assert.deepEqual(
    blackTypeRows(missing!).slice(0, 2).map((row) => [row.label, flagWord(row.value)]),
    [
      ["Own black type", "—"],
      ["Dam black type", "—"],
    ],
  );

  const unchecked = parseEntry({
    id: "null-bt",
    horseName: "Unchecked Flag",
    claimingPrice: 8000,
    ownBlackType: null,
    damBlackType: null,
  });
  assert.equal(unchecked?.ownBlackType, null);
  assert.equal(unchecked?.damBlackType, null);
  assert.equal(flagWord(unchecked!.ownBlackType), "—");
  assert.equal(flagWord(unchecked!.damBlackType), "—");

  const denied = parseEntry({
    id: "false-bt",
    horseName: "No Black Type",
    claimingPrice: 8000,
    ownBlackType: false,
    damBlackType: false,
  });
  assert.equal(denied?.ownBlackType, false);
  assert.equal(denied?.damBlackType, false);
  assert.equal(flagWord(denied!.ownBlackType), "No");
  assert.equal(flagWord(denied!.damBlackType), "No");
});

test("stakes-placed text fills a missing placed flag", () => {
  const entry = parseEntry({
    id: "placed",
    horseName: "Placed Horse",
    claimingPrice: 62500,
    ownBlackType: true,
    ownBlackTypeText: "At 3: G3 Placed in the Honeybee S.",
    ownStakesWinner: null,
    ownStakesPlaced: null,
  });
  assert.equal(entry?.ownStakesPlaced, true);
  assert.equal(flagWord(entry!.ownStakesPlaced), "Yes");
  assert.equal(stakesGradeFor(entry!)?.highest, "G3");
});

test("pick card reads stud fee, overall score, factors, and callouts", () => {
  const entry = parseEntry({
    id: "value-1",
    horseName: "Lucky Heiress",
    sire: "Lookin At Lucky",
    dam: "Worldly Heiress",
    damSire: "Wildcat Heir",
    claimingPrice: 62500,
    sireStudFeeLabel: "$80,000",
    sireStudFeeCents: 8000000,
    sireStudFeeYear: 2027,
    sireFarmName: "Coolmore America",
    overallScore: 78,
    valueTier: 4,
    valueTierLabel: "Strong Value",
    commercialValueEstimate: {
      label: "$85K – $125K",
      lowUsd: 85000,
      highUsd: 125000,
      vsClaimPercent: 36,
      basis: "Recent claiming and auction comps",
    },
    valueFactors: [
      { id: "stallionFee", tone: "strong", value: "$80,000", note: "2027 fee on file" },
      { id: "raceRecord", tone: "good", value: "3-1-2-4" },
      { id: "salesHistory", tone: "neutral", value: "$45,000 yearling" },
      { id: "siblings", tone: "unavailable", value: "" },
      { id: "stakesWins", tone: "neutral", value: "0" },
      { id: "stakesPlaced", tone: "good", value: "G3 Placed" },
      { id: "winRatio", tone: "good", value: "10.7% (3-for-28)" },
      { id: "earningsPerStart", tone: "good", value: "$24.4K / start" },
    ],
    whatsGood: ["Stakes-placed this year", "Sire fee supports the tag"],
    whatsNotGood: ["Light recent form"],
    highestStakesGrade: "G3",
    stakesWins: 0,
    stakesPlaced: 1,
    ownBlackTypeText: "G3 Placed",
  });
  assert.ok(entry);
  assert.equal(studFeeLine(entry!), "2027 Stud Fee: $80,000 · Coolmore America");
  assert.equal(valueMeterFor(entry!)?.score, 78);
  assert.equal(valueMeterFor(entry!)?.line, "78 / 100");
  assert.equal(commercialValueView(entry!)?.label, "$85K – $125K");
  assert.match(commercialValueView(entry!)?.vsClaim ?? "", /\+68%/);
  const factors = factorRowsFor(entry!);
  assert.equal(factors.length, 8);
  assert.equal(factors[3]?.value, "Not on file (neutral)");
  assert.equal(factors[7]?.value, "$24.4K / start");
  assert.deepEqual(whatsGoodFor(entry!, []), ["Stakes-placed this year", "Sire fee supports the tag"]);
  assert.deepEqual(watchOutsFor(entry!, []), ["Light recent form"]);
});

test("live picks payload reads scoreBreakdown.factors, stakes count objects, and commercialValueEstimate", () => {
  const entry = parseEntry({
    id: "live-1",
    horseName: "She's Lookin Lucky",
    sire: "Lookin At Lucky",
    claimingPrice: 20000,
    sireStudFeeLabel: "$80,000",
    sireStudFeeCents: 8000000,
    sireStudFeeYear: 2027,
    sireFarm: "Lane's End",
    overallScore: 49,
    valueTier: 2,
    valueTierLabel: "Playable",
    valueTierPhrase: "Overall 49 · Playable",
    highestStakesGrade: "G3",
    stakesWins: { g1: 0, g2: 0, g3: 0, listed: 0, blackType: 0, total: 0 },
    stakesPlaced: { g1: 0, g2: 0, g3: 1, listed: 0, blackType: 0, total: 1 },
    ownBlackType: true,
    ownBlackTypeText: "At 4: 2nd Cardinal S. [G3]",
    ownStakesWinner: false,
    ownStakesPlaced: true,
    scoreBreakdown: {
      factors: [
        { key: "stallionFee", label: "Stallion fee", score: 8.4, maxWeight: 12, tier: "strong", displayValue: "$80,000", note: "2027 fee on file" },
        { key: "raceRecord", label: "Race record", score: 6.1, maxWeight: 12, tier: "good", displayValue: "28 sts: 3-9-5", note: "Stored career record" },
        { key: "salesHistory", label: "Sales history", score: null, maxWeight: 10, tier: "unavailable", displayValue: "Not on file", note: "No sale is on file." },
        { key: "siblings", label: "Siblings", score: null, maxWeight: 8, tier: "unavailable", displayValue: "Not on file", note: "Black-type siblings are not on file." },
        { key: "stakesWins", label: "Stakes wins", score: 0, maxWeight: 16, tier: "weak", displayValue: "No stakes wins on file", note: "No stakes win is stored for this horse." },
        { key: "stakesPlaced", label: "Stakes placed", score: 7.9, maxWeight: 12, tier: "good", displayValue: "1 stakes placing", note: "Grade 3 stakes placing on file." },
        { key: "winRatio", label: "Win ratio", score: 4.2, maxWeight: 12, tier: "neutral", displayValue: "10.7%", note: "3 wins from 28 starts" },
        { key: "earningsPerStart", label: "Earnings / start", score: 11.5, maxWeight: 18, tier: "good", displayValue: "$8.7K / start", note: "Career earnings on file" },
      ],
      factorsAvailableCount: 6,
      factorsTotalCount: 8,
    },
    commercialValueEstimate: {
      lowUsd: 85000,
      highUsd: 125000,
      midpointUsd: 105000,
      vsClaimPct: 425,
      basis: [
        "Racing residual from $8.7K earned per start and age 5",
        "Broodmare residual from 2027 sire fee $80,000",
      ],
      confidence: "high",
      disclaimer: "Not an appraisal.",
    },
    whatsGood: ["Grade 3 Placed mare — strong broodmare residual"],
    whatsNotGood: ["Light recent form"],
  });
  assert.ok(entry);
  assert.equal(entry!.stakesWins, 0);
  assert.equal(entry!.stakesPlaced, 1);
  assert.equal(studFeeLine(entry!), "2027 Stud Fee: $80,000 · Lane's End");
  assert.equal(valueMeterFor(entry!)?.score, 49);
  assert.equal(valueMeterFor(entry!)?.label, "Playable");
  assert.equal(commercialValueView(entry!)?.label, "$85K – $125K");
  assert.match(commercialValueView(entry!)?.vsClaim ?? "", /\+425%/);
  assert.match(commercialValueView(entry!)?.basis ?? "", /Racing residual/);
  const factors = factorRowsFor(entry!);
  assert.equal(factors.length, 8);
  assert.equal(factors[0]?.tone, "strong");
  assert.equal(factors[0]?.value, "$80,000");
  assert.equal(factors[0]?.note, "2027 fee on file");
  assert.equal(factors[2]?.value, "Not on file (neutral)");
  assert.equal(factors[2]?.tone, "unavailable");
  assert.equal(factors[4]?.value, "No stakes wins on file");
  assert.equal(factors[4]?.tone, "weak");
  assert.equal(factors[5]?.value, "1 stakes placing");
  assert.equal(factors[5]?.tone, "good");
  assert.equal(factors[5]?.note, "Grade 3 stakes placing on file.");
  assert.equal(factors[7]?.value, "$8.7K / start");
  assert.deepEqual(whatsGoodFor(entry!, []), ["Grade 3 Placed mare — strong broodmare residual"]);
  assert.deepEqual(watchOutsFor(entry!, []), ["Light recent form"]);
});

test("null commercialValueEstimate stays an honest pending label", () => {
  const entry = parseEntry({
    id: "live-null-commercial",
    horseName: "Thin Card",
    claimingPrice: 12000,
    overallScore: 41,
    commercialValueEstimate: null,
    scoreBreakdown: {
      factors: [
        { key: "siblings", label: "Siblings", score: null, maxWeight: 8, tier: "unavailable", displayValue: "Not on file", note: "Black-type siblings are not on file." },
      ],
      factorsAvailableCount: 3,
      factorsTotalCount: 8,
    },
    stakesWins: { g1: 0, g2: 0, g3: 0, listed: 0, blackType: 0, total: 0 },
    stakesPlaced: { g1: 0, g2: 0, g3: 0, listed: 0, blackType: 0, total: 0 },
  });
  assert.equal(entry?.commercialValuePresent, true);
  assert.equal(entry?.commercialValueEstimate, null);
  assert.equal(commercialValueView(entry!)?.label, "No sale comps on file");
  assert.equal(commercialValueView(entry!)?.pending, false);
  assert.equal(factorRowsFor(entry!)[3]?.value, "Not on file (neutral)");
});

test("older payloads omit stud fee and commercial value without inventing them", () => {
  const entry = parseEntry({
    id: "legacy-2",
    horseName: "Legacy Horse",
    claimingPrice: 10000,
    whyPills: ["Dam black type"],
    cautions: ["Long layoff"],
    relativeValueScore: 72,
    valueTier: 3,
    valueTierLabel: "Solid Value",
  });
  assert.equal(studFeeLine(entry!), "");
  assert.equal(commercialValueView(entry!), null);
  assert.deepEqual(whatsGoodFor(entry!, ["Dam black type"]), ["Dam black type"]);
  assert.deepEqual(watchOutsFor(entry!, []), ["Long layoff"]);
  assert.equal(factorRowsFor(entry!)[3]?.value, "Not on file (neutral)");
});

test("claim picks parse an optional photo from camelCase or snake_case", () => {
  const camel = parseEntry({
    id: "photo-camel",
    horseName: "Photo Horse",
    claimingPrice: 10000,
    photo: {
      url: PHOTO_URL,
      credit: "Jane Photographer",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg",
      sourceType: "wikimedia",
      verifiedMatch: true,
    },
  });
  assert.equal(camel?.photo?.url, PHOTO_URL);
  assert.equal(camel?.photo?.credit, "Jane Photographer");
  assert.equal(camel?.photo?.sourceUrl, "https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg");
  assert.equal(camel?.photo?.sourceType, "wikimedia");
  assert.equal(camel?.photo?.verifiedMatch, true);
  assert.equal(shownClaimPhoto(camel?.photo)?.url, PHOTO_URL);

  const snake = parseEntry({
    id: "photo-snake",
    horseName: "Snake Photo",
    claimingPrice: 10000,
    photo: {
      url: PHOTO_URL,
      credit: "Wikimedia Commons",
      source_url: "https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg",
      source_type: "wikimedia",
      verified_match: true,
    },
  });
  assert.equal(snake?.photo?.url, PHOTO_URL);
  assert.equal(snake?.photo?.sourceUrl, "https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg");
  assert.equal(snake?.photo?.sourceType, "wikimedia");
  assert.equal(snake?.photo?.verifiedMatch, true);
});

test("missing, null, or unverified photos stay off the pick", () => {
  const missing = parseEntry({
    id: "no-photo",
    horseName: "No Photo",
    claimingPrice: 8000,
  });
  assert.equal(missing?.photo, null);
  assert.equal(shownClaimPhoto(missing?.photo), null);

  const explicitNull = parseEntry({
    id: "null-photo",
    horseName: "Null Photo",
    claimingPrice: 8000,
    photo: null,
  });
  assert.equal(explicitNull?.photo, null);

  const blankUrl = parseEntry({
    id: "blank-photo",
    horseName: "Blank Photo",
    claimingPrice: 8000,
    photo: { url: "", credit: "Nobody" },
  });
  assert.equal(blankUrl?.photo, null);

  const unverified = parseEntry({
    id: "unverified-photo",
    horseName: "Unverified Photo",
    claimingPrice: 8000,
    photo: { url: PHOTO_URL, verifiedMatch: false },
  });
  assert.equal(unverified?.photo?.verifiedMatch, false);
  assert.equal(shownClaimPhoto(unverified?.photo), null);
});

test("pick cards show a photo only when a usable url is present", () => {
  const withPhoto = parseEntry({
    id: "render-photo",
    horseName: "Render Photo",
    claimingPrice: 12000,
    photo: {
      url: PHOTO_URL,
      credit: "Jane Photographer",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg",
      verifiedMatch: true,
    },
  });
  assert.equal(shownClaimPhoto(withPhoto?.photo)?.url, PHOTO_URL);
  assert.equal(shownClaimPhoto(withPhoto?.photo)?.credit, "Jane Photographer");

  const withoutPhoto = parseEntry({
    id: "render-none",
    horseName: "Render None",
    claimingPrice: 12000,
  });
  assert.equal(shownClaimPhoto(withoutPhoto?.photo), null);

  const unverified = parseEntry({
    id: "render-unverified",
    horseName: "Render Unverified",
    claimingPrice: 12000,
    photo: { url: PHOTO_URL, credit: "Unknown", verifiedMatch: false },
  });
  assert.equal(shownClaimPhoto(unverified?.photo), null);
});

test("merged abort signals cancel when either source aborts", () => {
  const left = new AbortController();
  const right = new AbortController();
  const merged = mergeAbortSignals(left.signal, right.signal);
  assert.equal(merged.aborted, false);
  right.abort();
  assert.equal(merged.aborted, true);

  const already = new AbortController();
  already.abort();
  assert.equal(mergeAbortSignals(already.signal, new AbortController().signal).aborted, true);
});
