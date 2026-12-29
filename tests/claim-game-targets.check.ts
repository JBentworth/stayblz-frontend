import assert from "node:assert/strict";
import { test } from "node:test";
import { populatedBlackTypeRows } from "../src/claim-game/cardDisplay.ts";
import { parseWatchlist } from "../src/claim-game/parse.ts";
import {
  targetBlackTypeNotes,
  targetClaimLabel,
  targetEquibaseUrl,
  targetHasBlackType,
  targetProfileHref,
  targetRecordLine,
  targetSexAge,
  targetSnapshotRows,
} from "../src/claim-game/targetCardRules.ts";

const rich = {
  id: "watch-uuid",
  horseKey: "value-filly|2026-12-27|los-alamitos",
  horseName: "Value Filly",
  raceDate: "2026-12-27",
  trackName: "Los Alamitos",
  raceNumber: 4,
  claimingPrice: 16000,
  claimingLabel: "CLAIM FOR $16,000",
  sire: "Real Stallion",
  dam: "Real Dam",
  damSire: "Real Damsire",
  pedigree: "Real Stallion × Real Dam, by Real Damsire",
  sex: "filly",
  age: 4,
  sexLabel: "Filly",
  sexAgeLabel: "Filly — 4yo",
  record: "11 sts: 3-5-3",
  recordLine: "11 sts: 3-5-3",
  earningsUsd: 96000,
  earningsToTag: 6,
  salesHistoryText: "KEESEP 24 $90K",
  salePriceUsd: 90000,
  saleToTag: 5.6,
  trainer: "Value Trainer",
  jockey: null,
  postTime: "1:40 PM MT",
  pickScore: 72,
  valueScore: 88,
  whyPills: ["Earned 6× tag", "Black-type placed", "Black-type dam"],
  whySummary: "Value Filly has earned $96,000 against a $16,000 tag (6× the tag).",
  ownBlackType: true,
  damBlackType: true,
  ownBlackTypeText: "At 3: 3rd Mike Lee S",
  damBlackTypeText: "Dam stakes winner",
  firstDamText: "Dam stakes winner",
  ownStakesWinner: null,
  ownStakesPlaced: null,
  damStakesWinner: null,
  damStakesPlaced: null,
  stayblzProfileUrl: "/h/value-filly",
  profilePath: "/h/value-filly",
  equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=99",
  formfavCode: "gallops",
  valueEntryId: "value-uuid",
  alertBeforePost: true,
  status: "watching",
};

test("a hydrated My Targets row keeps the horse snapshot and profile links", () => {
  const watched = parseWatchlist({ items: [rich], targets: [rich] });
  const item = watched?.[0];
  assert.equal(item?.horseName, "Value Filly");
  assert.equal(item?.entry.claimingLabel, "CLAIM FOR $16,000");
  assert.equal(item?.entry.sexAgeLabel, "Filly — 4yo");
  assert.equal(item?.entry.pedigree, "Real Stallion × Real Dam, by Real Damsire");
  assert.equal(item?.entry.recordLine, "11 sts: 3-5-3");
  assert.equal(item?.entry.earningsUsd, 96000);
  assert.equal(item?.entry.earningsRatio, 6);
  assert.equal(item?.entry.salesHistoryText, "KEESEP 24 $90K");
  assert.equal(item?.entry.trainer, "Value Trainer");
  assert.equal(item?.entry.profilePath, "/h/value-filly");
  assert.equal(item?.entry.equibaseUrl, "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=99");
  assert.equal(item?.entry.pickScore, 72);
  assert.equal(item?.entry.valueScore, 88);
  assert.equal(targetProfileHref(item!.entry), "/h/value-filly");
  assert.equal(targetEquibaseUrl(item!.entry), "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=99");
  assert.equal(targetClaimLabel(item!.entry), "CLAIM FOR $16,000");
  assert.equal(targetSexAge(item!.entry), "Filly — 4yo");
  assert.equal(targetRecordLine(item!.entry).includes("$96,000"), true);
  assert.equal(targetRecordLine(item!.entry).includes("6× tag"), true);
  assert.deepEqual(
    targetSnapshotRows(item!.entry).map((row) => row.id),
    ["sex-age", "pedigree", "record", "sales", "connections", "value"],
  );
  assert.equal(targetHasBlackType(item!.entry), true);
  assert.deepEqual(populatedBlackTypeRows(item!.entry).map((row) => row.label), ["Own black type", "Dam black type", "Dam stakes winner", "Dam stakes placed"]);
  assert.deepEqual(targetBlackTypeNotes(item!.entry).map((note) => note.text), ["At 3: 3rd Mike Lee S", "Dam stakes winner"]);
});

test("a sparse My Targets row omits blank snapshot fields and has no black type", () => {
  const watched = parseWatchlist({
    items: [{
      id: "otago-watch",
      horseName: "Otago",
      raceDate: "2026-12-20",
      trackName: "Mahoning Valley",
      raceNumber: 3,
      alertBeforePost: false,
    }],
  });
  const item = watched?.[0];
  assert.equal(item?.horseName, "Otago");
  assert.equal(item?.entry.profilePath, "");
  assert.equal(item?.entry.equibaseUrl, "");
  assert.equal(targetProfileHref(item!.entry), "");
  assert.deepEqual(targetSnapshotRows(item!.entry), []);
  assert.equal(targetHasBlackType(item!.entry), false);
  assert.deepEqual(populatedBlackTypeRows(item!.entry), []);
  assert.equal(targetSnapshotRows(item!.entry).some((row) => row.value === "—"), false);
});

test("GET targets can be read from the targets array", () => {
  const watched = parseWatchlist({ targets: [rich] });
  assert.equal(watched?.[0]?.horseName, "Value Filly");
  assert.equal(watched?.[0]?.entry.profilePath, "/h/value-filly");
});

test("a /p profile path and a stayblz-app.com URL both open the horse page", () => {
  const fromPath = parseWatchlist({
    items: [{ id: "p-1", horseName: "Path Horse", profilePath: "/p/abc123?promptFollow=1" }],
  });
  assert.equal(targetProfileHref(fromPath![0].entry), "/p/abc123");
  const fromUrl = parseWatchlist({
    items: [{ id: "u-1", horseName: "Url Horse", stayblzProfileUrl: "https://stayblz-app.com/h/url-horse?promptFollow=1" }],
  });
  assert.equal(targetProfileHref(fromUrl![0].entry), "/h/url-horse");
});
