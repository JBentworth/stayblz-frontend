import assert from "node:assert/strict";
import { test } from "node:test";
import { auctionSalesView, commercialValueView, entryScore } from "../src/claim-game/cardDisplay.ts";
import { parseEntry, parseWatchlist } from "../src/claim-game/parse.ts";
import {
  clampMinScore,
  describeRaceFilters,
  entryMatchesRaceQuery,
  minScoreReadout,
  presentRacePage,
  raceChoiceFromSearch,
  raceEntriesQuery,
  writeRaceChoice,
} from "../src/claim-game/raceEntryRules.ts";
import { parseBoard } from "../src/claim-game/parse.ts";
import { collectSaleComps, parseSaleUsd } from "../src/claim-game/saleHistory.ts";
import { formatStayblzSexTrack, parseStayblzScore, sameFactorText } from "../src/stayblz/stayblzScore.ts";

test("sale strings, catalog lines, and RNA parse into sold comps", () => {
  assert.equal(parseSaleUsd("$45,000"), 45000);
  assert.equal(parseSaleUsd("25k"), 25000);
  assert.equal(parseSaleUsd("KEESEP'24 hip 12 $90,000"), 90000);
  assert.equal(parseSaleUsd("RNA $12,000"), null);
  assert.equal(parseSaleUsd("Sold $45,000; RNA $12,000"), 45000);
  const comps = collectSaleComps({
    salePriceUsd: "$45,000",
    salesHistory: { salesPq: "KEESEP'24 hip 12 $45,000", catalogSales: "OBS April 2yo $25k", maxSalePriceUsd: "$45,000" },
    saleComps: [{ text: "KEESEP'24 hip 12 $45,000", priceUsd: 45000 }],
  });
  assert.equal(comps.some((comp) => /KEESEP'24/.test(comp.text) && comp.hip === "12"), true);
  assert.equal(comps.some((comp) => comp.priceUsd === 25000), true);
});

test("picks, board, and targets show stored auction history instead of Comps pending", () => {
  const pick = parseEntry({
    id: "sale-1",
    horseName: "Sale String Filly",
    claimingPrice: 16000,
    commercialValueEstimate: null,
    salePriceUsd: 45000,
    comps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
    saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
    compCount: 1,
    salesHistory: { salesPq: "KEESEP'24 hip 12 $45,000", catalogSales: "OBS April 2yo $25k" },
  });
  assert.ok(pick);
  assert.equal(pick!.salePriceUsd, 45000);
  assert.equal(pick!.saleComps.length > 0, true);
  assert.equal(commercialValueView(pick!)?.pending, false);
  assert.notEqual(commercialValueView(pick!)?.label, "Comps pending");
  assert.match(auctionSalesView(pick!)?.lines.join(" ") ?? "", /KEESEP'24/);
  assert.match(auctionSalesView(pick!)?.lines.join(" ") ?? "", /Hip 12|hip 12/i);
  assert.equal(auctionSalesView(pick!)?.lines.filter((line) => /^\$45,000$/.test(line)).length ?? 0, 0);

  const watch = parseWatchlist({
    items: [{
      id: "watch-sale",
      horseName: "Sale String Filly",
      raceDate: "2026-12-27",
      salePriceUsd: "$45,000",
      saleComps: [{ text: "KEESEP'24 hip 12 $45,000", priceUsd: 45000 }],
      commercialValueEstimate: null,
    }],
  });
  assert.equal(watch?.[0]?.entry.salePriceUsd, 45000);
  assert.match(auctionSalesView(watch![0]!.entry)?.lines.join(" ") ?? "", /KEESEP'24/);
  assert.notEqual(commercialValueView(watch![0]!.entry)?.label, "Comps pending");
});

test("finished no-comps cards say No sale comps on file instead of Comps pending", () => {
  const pending = parseEntry({
    id: "pending",
    horseName: "Thin Card",
    claimingPrice: 12000,
    commercialValueEstimate: null,
    compCount: 0,
  });
  assert.equal(commercialValueView(pending!)?.label, "No sale comps on file");
});

test("Race Entries minimum score and optional claimers keep server rows when a score is omitted", () => {
  const board = parseBoard({
    entries: [
      { id: "hot", horseName: "Hot Filly", claimingPrice: 8000, stayblzScore: 82, isOptionalClaiming: false, raceDate: "2026-12-22" },
      { id: "opt", horseName: "Optional Mare", claimingPrice: 10000, stayblzScore: { overall: 64 }, isOptionalClaiming: true, raceDate: "2026-12-22" },
      { id: "low", horseName: "Low Colt", claimingPrice: 12000, pickScore: 40, isOptionalClaiming: false, raceDate: "2026-12-22" },
      { id: "blank", horseName: "Unscored", claimingPrice: 9000, isOptionalClaiming: false, raceDate: "2026-12-22" },
    ],
    totalEntries: 4,
  });
  assert.ok(board);
  const hot = board!.orderedEntries.find((entry) => entry.horseName === "Hot Filly")!;
  const optional = board!.orderedEntries.find((entry) => entry.horseName === "Optional Mare")!;
  assert.equal(entryScore(hot), 82);
  assert.equal(entryScore(optional), 64);
  assert.equal(entryMatchesRaceQuery(hot, { limit: 15, offset: 0, sort: "hottest", minScore: 60 }), true);
  assert.equal(entryMatchesRaceQuery(optional, { limit: 15, offset: 0, sort: "hottest", minScore: 60 }), true);
  assert.equal(entryMatchesRaceQuery(board!.orderedEntries.find((entry) => entry.horseName === "Low Colt")!, { limit: 15, offset: 0, sort: "hottest", minScore: 60 }), false);
  assert.equal(entryMatchesRaceQuery(board!.orderedEntries.find((entry) => entry.horseName === "Unscored")!, { limit: 15, offset: 0, sort: "hottest", minScore: 0 }), true);
  assert.equal(entryMatchesRaceQuery(board!.orderedEntries.find((entry) => entry.horseName === "Unscored")!, { limit: 15, offset: 0, sort: "hottest", minScore: 60 }), true);
  assert.equal(presentRacePage(board!, { limit: 15, offset: 0, sort: "hottest", minScore: 60 }).entries.map((entry) => entry.horseName).sort().join(","), "Hot Filly,Optional Mare");
  assert.equal(presentRacePage(board!, { limit: 15, offset: 0, sort: "hottest", optionalClaim: "straight" }).entries.some((entry) => entry.horseName === "Optional Mare"), false);
  assert.deepEqual(presentRacePage(board!, { limit: 15, offset: 0, sort: "hottest", optionalClaim: "optional" }).entries.map((entry) => entry.horseName), ["Optional Mare"]);
  const serverPage = parseBoard({
    entries: [
      { id: "hot", horseName: "Hot Filly", claimingPrice: 8000, stayblzScore: 82, isOptionalClaiming: false, raceDate: "2026-12-22" },
      { id: "opt", horseName: "Optional Mare", claimingPrice: 10000, stayblzScore: 64, isOptionalClaiming: true, raceDate: "2026-12-22" },
    ],
    totalEntries: 40,
    hasMore: true,
  });
  const paged = presentRacePage(serverPage!, { limit: 15, offset: 0, sort: "hottest", minScore: 60 });
  assert.equal(paged.serverPaged, true);
  assert.equal(paged.total, 40);
  assert.equal(paged.entries.map((entry) => entry.horseName).join(","), "Hot Filly,Optional Mare");
});

test("score slider and optional claimers round-trip through the Race Entries query", () => {
  assert.equal(clampMinScore(62), 60);
  assert.equal(minScoreReadout(0), "Any");
  assert.equal(minScoreReadout(60), "60+");
  const params = writeRaceChoice(new URLSearchParams("tab=entries"), {
    track: "",
    date: "",
    sire: "",
    race: "",
    sex: "",
    signals: [],
    minClaim: null,
    maxClaim: null,
    minScore: 60,
    optionalClaim: "straight",
  });
  assert.equal(params.get("minScore"), "60");
  assert.equal(params.get("optionalClaim"), "straight");
  const choice = raceChoiceFromSearch(params);
  assert.equal(choice.minScore, 60);
  assert.equal(choice.optionalClaim, "straight");
  const query = new URLSearchParams(raceEntriesQuery({ limit: 15, offset: 0, sort: "hottest", minScore: 60, optionalClaim: "optional" }));
  assert.equal(query.get("limit"), "15");
  assert.equal(query.get("offset"), "0");
  assert.equal(query.get("minScore"), "60");
  assert.equal(query.get("optionalClaiming"), "optional");
  assert.equal(query.get("optionalOnly"), "1");
  const excluded = new URLSearchParams(raceEntriesQuery({ limit: 15, offset: 15, sort: "hottest", minScore: 60, optionalClaim: "straight" }));
  assert.equal(excluded.get("limit"), "15");
  assert.equal(excluded.get("offset"), "15");
  assert.equal(excluded.get("optionalClaiming"), "straight");
  assert.equal(excluded.get("excludeOptional"), "1");
  assert.equal(raceEntriesQuery({ limit: 15, offset: 0, sort: "hottest" }), "days=14&limit=15&offset=0&sort=hottest");
});

test("Race Entries sex filter labels match the score-card tracks", () => {
  assert.deepEqual(describeRaceFilters({ limit: 15, offset: 0, sort: "hottest", sex: "fm" }), ["Fillies & Mares"]);
  assert.deepEqual(describeRaceFilters({ limit: 15, offset: 0, sort: "hottest", sex: "ce" }), ["Intact Males"]);
  assert.deepEqual(describeRaceFilters({ limit: 15, offset: 0, sort: "hottest", sex: "gelding" }), ["Geldings"]);
});

test("score-card sex tracks and duplicate factor notes stay readable", () => {
  assert.equal(formatStayblzSexTrack("fillies_mares"), "Fillies & Mares");
  assert.equal(formatStayblzSexTrack("intact_males"), "Intact Males");
  assert.equal(formatStayblzSexTrack("geldings"), "Geldings");
  assert.equal(sameFactorText("2 of the last 3 starts were in the money", "2 of the last 3 starts were in the money"), true);
  const view = parseStayblzScore({
    stayblzScore: { overall: 78 },
    sexTrackLabel: "fillies_mares",
    scoreBreakdown: {
      factorsTotalCount: 7,
      factors: [
        { key: "formSoundnessWear", label: "FORM, SOUNDNESS & WEAR", displayValue: "2 of the last 3 starts were in the money", note: "2 of the last 3 starts were in the money", tier: "good", score: 11, maxWeight: 15 },
      ],
    },
  });
  assert.equal(view?.score, 78);
  assert.equal(view?.sexTrackLabel, "Fillies & Mares");
  assert.equal(view?.factors.find((factor) => factor.id === "formSoundnessWear")?.note, "");
});
