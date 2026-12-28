import assert from "node:assert/strict";
import { test } from "node:test";
import { fixMoneyArticles, moneyArticle, parseBoard, parseEntry } from "../src/claim-game/parse.ts";
import { scoutProse, whyPillsFor } from "../src/claim-game/picks.ts";
import {
  presentRacePage,
  DEFAULT_RACE_ENTRIES_QUERY,
  raceEntriesQuery,
  racePageCount,
  raceSexesFromQuery,
  readRaceSexes,
  requirementBadges,
  sortRaceEntries,
  describeRaceFilters,
  RACE_WINDOW_DAYS,
  type RaceEntriesQuery,
} from "../src/claim-game/raceEntryRules.ts";

function horse(extra: Record<string, unknown>) {
  return {
    id: "h",
    horseName: "Horse",
    sire: "Sire",
    dam: "Dam",
    damSire: "Dam Sire",
    track: "Saratoga",
    raceNumber: "1",
    raceDate: "2026-12-22",
    claimingPrice: 20000,
    isClaiming: true,
    ...extra,
  };
}

test("the default Race Entries query is the 14-day hottest first page", () => {
  assert.equal(raceEntriesQuery(DEFAULT_RACE_ENTRIES_QUERY), "days=14&limit=15&offset=0&sort=hottest");
});

test("race entries ask for one 14-day page, hottest first", () => {
  const query = raceEntriesQuery({
    limit: 15,
    offset: 0,
    sort: "hottest",
    sire: "Into Mischief",
    track: "Saratoga",
    claimingOnly: true,
  });
  const params = new URLSearchParams(query);
  assert.equal(params.get("days"), String(RACE_WINDOW_DAYS));
  assert.equal(params.get("days"), "14");
  assert.equal(params.get("limit"), "15");
  assert.equal(params.get("offset"), "0");
  assert.equal(params.get("sort"), "hottest");
  assert.equal(params.get("sire"), "Into Mischief");
  assert.equal(params.get("q"), null);
  assert.equal(params.get("track"), "Saratoga");
  assert.equal(params.get("claimingOnly"), "1");
  assert.equal(query.includes("days=60"), false);
});

test("page counts for 10, 15, and 20", () => {
  assert.equal(racePageCount(0, 15), 1);
  assert.equal(racePageCount(22, 15), 2);
  assert.equal(racePageCount(22, 10), 3);
  assert.equal(racePageCount(22, 20), 2);
  assert.equal(racePageCount(20, 20), 1);
});

test("a whole window is sliced locally with hottest claims first", () => {
  const entries = [
    horse({ id: "late", horseName: "Late Runner", valueScore: 10, raceDate: "2026-12-28", claimingPrice: 80000 }),
    horse({ id: "hot", horseName: "Hot Filly", valueScore: 90, sex: "filly", raceDate: "2026-12-30", claimingPrice: 8000 }),
    horse({ id: "mid", horseName: "Mid Claim", valueScore: 40, raceDate: "2026-12-22", claimingPrice: 18000 }),
  ];
  for (let i = 0; i < 20; i += 1) entries.push(horse({ id: `pad-${i}`, horseName: `Pad ${i}`, valueScore: i, claimingPrice: 12000 }));
  const board = parseBoard({ entries, totalEntries: entries.length, tracks: ["Saratoga"] });
  assert.ok(board);
  const query: RaceEntriesQuery = { limit: 15, offset: 0, sort: "hottest" };
  const page = presentRacePage(board!, query);
  assert.equal(page.serverPaged, false);
  assert.equal(page.entries.length, 15);
  assert.equal(page.total, entries.length);
  assert.equal(page.entries[0]?.horseName, "Hot Filly");
  const next = presentRacePage(board!, { ...query, offset: 15 });
  assert.equal(next.entries.length, entries.length - 15);
  assert.equal(next.entries.some((entry) => entry.horseName === "Hot Filly"), false);
});

test("sire filtering falls back to the horses when availableSires is missing", () => {
  const board = parseBoard({
    entries: [
      horse({ id: "a", horseName: "Alpha", sire: "Into Mischief" }),
      horse({ id: "b", horseName: "Beta", sire: "Curlin" }),
      horse({ id: "c", horseName: "Gamma", sire: "Into Mischief" }),
    ],
    totalEntries: 3,
  });
  assert.ok(board);
  assert.deepEqual(board!.availableSires, []);
  const page = presentRacePage(board!, { limit: 15, offset: 0, sort: "hottest", sire: "Into Mischief" });
  assert.deepEqual(page.sires, ["Curlin", "Into Mischief"]);
  assert.deepEqual(page.entries.map((entry) => entry.horseName), ["Alpha", "Gamma"]);
});

test("price, sex, signal, and race type narrow a whole window", () => {
  const board = parseBoard({
    entries: [
      horse({ id: "filly", horseName: "Hot Filly", sex: "filly", claimingPrice: 8000, ownBlackType: true, classDrop: true, breedingUpside: true, sire: "Into Mischief" }),
      horse({ id: "colt", horseName: "Cool Colt", sex: "h", claimingPrice: 50000, sire: "Curlin", damBlackType: true }),
      horse({ id: "mare", horseName: "Bay Mare", sex: "m", claimingPrice: 5000, sire: "Tapit" }),
      horse({ id: "geld", horseName: "Old Gelding", sex: "gelding", claimingPrice: 12000 }),
      horse({ id: "open", horseName: "Allowance Star", sex: "colt", isClaiming: false, claimingPrice: null, claimingLabel: "Not a claiming race" }),
    ],
    totalEntries: 5,
    tracks: ["Saratoga"],
  });
  assert.ok(board);
  const base: RaceEntriesQuery = { limit: 15, offset: 0, sort: "price" };
  assert.deepEqual(presentRacePage(board!, { ...base, minClaim: 5000, maxClaim: 12000 }).entries.map((entry) => entry.horseName), ["Old Gelding", "Hot Filly", "Bay Mare"]);
  assert.deepEqual(presentRacePage(board!, { ...base, minClaim: 50000 }).entries.map((entry) => entry.horseName), ["Cool Colt"]);
  assert.deepEqual(presentRacePage(board!, { ...base, sex: "fm" }).entries.map((entry) => entry.horseName).sort(), ["Bay Mare", "Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, sex: "ce" }).entries.map((entry) => entry.horseName).sort(), ["Allowance Star", "Cool Colt"]);
  assert.deepEqual(presentRacePage(board!, { ...base, sex: "gelding" }).entries.map((entry) => entry.horseName), ["Old Gelding"]);
  assert.deepEqual(presentRacePage(board!, { ...base, sexes: ["fm", "gelding"] }).entries.map((entry) => entry.horseName).sort(), ["Bay Mare", "Hot Filly", "Old Gelding"]);
  assert.deepEqual(presentRacePage(board!, { ...base, sex: "fm,ce" }).entries.map((entry) => entry.horseName).sort(), ["Allowance Star", "Bay Mare", "Cool Colt", "Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["own"] }).entries.map((entry) => entry.horseName), ["Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["dam"] }).entries.map((entry) => entry.horseName), ["Cool Colt"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["drop"] }).entries.map((entry) => entry.horseName), ["Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["breeding"] }).entries.map((entry) => entry.horseName), ["Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["own", "dam"] }).entries.map((entry) => entry.horseName).sort(), ["Cool Colt", "Hot Filly"]);
  assert.deepEqual(presentRacePage(board!, { ...base, race: "open" }).entries.map((entry) => entry.horseName), ["Allowance Star"]);
  assert.deepEqual(presentRacePage(board!, base).raceCounts, { any: 5, claiming: 4, open: 1 });
  assert.deepEqual(presentRacePage(board!, { ...base, minClaim: 40000 }).raceCounts, { any: 1, claiming: 1, open: 0 });
  const priced = raceEntriesQuery({ ...base, race: "open", sex: "fm", signals: ["drop", "own"], minClaim: 5000, maxClaim: 50000, date: "2026-12-22" });
  const params = new URLSearchParams(priced);
  assert.equal(params.get("nonClaiming"), "1");
  assert.equal(params.get("claimingOnly"), null);
  assert.equal(params.get("sex"), "fm");
  assert.equal(params.get("signal"), "drop,own");
  const multi = new URLSearchParams(raceEntriesQuery({ ...base, sexes: ["gelding", "fm"] }));
  assert.equal(multi.get("sex"), "fm,gelding");
  assert.deepEqual(readRaceSexes("fm"), ["fm"]);
  assert.deepEqual(readRaceSexes("fm,ce"), ["fm", "ce"]);
  assert.deepEqual(readRaceSexes(["ce", "fm"]), ["fm", "ce"]);
  assert.deepEqual(raceSexesFromQuery({ sex: "gelding" }), ["gelding"]);
  assert.deepEqual(raceSexesFromQuery({ sexes: ["fm", "gelding"], sex: "ce" }), ["fm", "gelding"]);
  assert.deepEqual(describeRaceFilters({ ...base, sexes: ["fm", "ce"] }), ["Fillies & Mares", "Intact Males"]);
  assert.equal(params.get("minClaim"), "5000");
  assert.equal(params.get("maxClaim"), "50000");
  assert.equal(params.get("sort"), "price");
});

test("availableSires from the board wins over the current page", () => {
  const board = parseBoard({
    entries: [horse({ id: "a", horseName: "Alpha", sire: "Curlin" })],
    totalEntries: 40,
    hasMore: true,
    availableSires: ["Curlin", "Into Mischief", "Gun Runner"],
  });
  assert.ok(board);
  const page = presentRacePage(board!, { limit: 15, offset: 0, sort: "hottest" });
  assert.equal(page.serverPaged, true);
  assert.equal(page.raceCounts, null);
  assert.deepEqual(page.sires, ["Curlin", "Gun Runner", "Into Mischief"]);
  assert.equal(page.total, 40);
  assert.equal(board!.dates, null);
});

test("board dates come from the API list when it is present", () => {
  const board = parseBoard({
    entries: [horse({ id: "a", horseName: "Alpha", raceDate: "2026-12-23" })],
    totalEntries: 40,
    hasMore: true,
    dates: ["2026-12-24", "2026-12-22", "2026-12-22"],
  });
  assert.ok(board);
  assert.deepEqual(board!.dates, ["2026-12-22", "2026-12-24"]);
});

test("own and dam signals match the stored booleans only", () => {
  const board = parseBoard({
    entries: [
      horse({ id: "flag", horseName: "Flag Horse", ownBlackType: true, damBlackType: false }),
      horse({ id: "text", horseName: "Text Only", ownBlackType: false, ownBlackTypeText: "At 2: 1st Spinaway S.", damBlackType: false, damBlackTypeText: "1st Frizette S.", firstDamText: "1st Frizette S." }),
      horse({ id: "unknown", horseName: "Unknown Flag", ownBlackType: null, ownBlackTypeText: "At 3: 3rd Mike Lee S", damBlackType: null, damBlackTypeText: "Dam won the Test S." }),
      horse({ id: "dam", horseName: "Dam Flag", ownBlackType: false, damBlackType: true }),
    ],
    totalEntries: 4,
  });
  assert.ok(board);
  const base: RaceEntriesQuery = { limit: 15, offset: 0, sort: "hottest" };
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["own"] }).entries.map((entry) => entry.horseName), ["Flag Horse"]);
  assert.deepEqual(presentRacePage(board!, { ...base, signals: ["dam"] }).entries.map((entry) => entry.horseName), ["Dam Flag"]);
  assert.equal(board!.orderedEntries.find((entry) => entry.horseName === "Unknown Flag")?.ownBlackTypeText, "At 3: 3rd Mike Lee S");
  assert.equal(board!.orderedEntries.find((entry) => entry.horseName === "Unknown Flag")?.ownBlackType, null);
  assert.equal(board!.orderedEntries.find((entry) => entry.horseName === "Unknown Flag")?.damBlackType, null);
  assert.equal(board!.orderedEntries.find((entry) => entry.horseName === "Text Only")?.damBlackTypeText, "1st Frizette S.");
});

test("date and claim price sorts", () => {
  const rows = [
    parseEntry(horse({ id: "a", horseName: "A", raceDate: "2026-12-24", claimingPrice: 8000 }))!,
    parseEntry(horse({ id: "b", horseName: "B", raceDate: "2026-12-22", claimingPrice: 80000 }))!,
    parseEntry(horse({ id: "c", horseName: "C", raceDate: "2026-12-23", claimingPrice: 18000 }))!,
  ];
  assert.deepEqual(sortRaceEntries(rows, "date").map((entry) => entry.horseName), ["B", "C", "A"]);
  assert.deepEqual(sortRaceEntries(rows, "price").map((entry) => entry.horseName), ["B", "C", "A"]);
});

test("requirement icons use the stored black-type lines", () => {
  const entry = parseEntry(horse({
    horseName: "Hot Filly",
    sex: "filly",
    ownBlackType: true,
    ownBlackTypeText: "At 2: 1st Spinaway S.",
    damBlackType: true,
    firstDamText: "1st Frizette S.",
    classDrop: true,
    breedingUpside: true,
    claimingPrice: 8000,
    raceType: "Claiming",
  }));
  assert.ok(entry);
  const badges = requirementBadges(entry!);
  assert.deepEqual(badges.map((badge) => badge.id), ["class"]);
  assert.equal(entry!.ownBlackTypeText, "At 2: 1st Spinaway S.");
  assert.equal(entry!.firstDamText, "1st Frizette S.");
});

test("dollar amounts that start with a vowel sound take an", () => {
  assert.equal(moneyArticle(8000), "an");
  assert.equal(moneyArticle(80000), "an");
  assert.equal(moneyArticle(11000), "an");
  assert.equal(moneyArticle(18000), "an");
  assert.equal(moneyArticle(25000), "a");
  assert.equal(fixMoneyArticles("Claiming a $8,000 horse"), "Claiming an $8,000 horse");
  assert.equal(fixMoneyArticles("a $80,000 tag"), "an $80,000 tag");
  assert.equal(fixMoneyArticles("a $11,000 claim"), "an $11,000 claim");
  assert.equal(fixMoneyArticles("A $18,000 spot"), "An $18,000 spot");
  assert.equal(fixMoneyArticles("a $25,000 claim"), "a $25,000 claim");
  assert.deepEqual(
    scoutProse(parseEntry(horse({ whySummary: "claiming a $8,000 horse. the dam is stout." }))!),
    ["Claiming an $8,000 horse. The dam is stout."],
  );
  assert.equal(whyPillsFor(parseEntry(horse({ whyPills: ["a $11,000 tag"] }))!).includes("an $11,000 tag"), true);
});
