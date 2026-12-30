import assert from "node:assert/strict";
import { test } from "node:test";
import {
  careerView,
  formatCount,
  formatEarnings,
  formatRecord,
  formatStakesCount,
  honestStatLabels,
  racingOnlyHidden,
} from "../src/horses/careerSummary.ts";
import { parseFillReport, parseHorsePageFacts, parsePedigreeFacts } from "../src/horses/horsePageFacts.ts";
import { parsePublicFacts } from "../src/horses/publicFactsParse.ts";

test("unknown stats stay a dash, and a real zero stays zero", () => {
  assert.equal(formatCount(null), "—");
  assert.equal(formatCount(undefined), "—");
  assert.equal(formatCount(0), "0");
  assert.equal(formatCount(23), "23");
  assert.equal(formatRecord(null, 6, 3), "—");
  assert.equal(formatRecord(6, 6, 3), "6-6-3");
  assert.equal(formatRecord(0, 0, 0), "0-0-0");
  assert.equal(formatEarnings(null), "—");
  assert.equal(formatEarnings(0), "$0");
  assert.equal(formatEarnings(42_694_500), "$426,945");
  assert.equal(formatStakesCount(4, 1), "4 (1)");
  assert.equal(formatStakesCount(4, 0), "4");
  assert.equal(formatStakesCount(null, 1), "—");
});

test("missing career summary with no races is unknown, not zero", () => {
  const view = careerView({ stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null }, records: [] }, true);
  assert.equal(view.kind, "unknown");
  assert.deepEqual(honestStatLabels(view), {
    starts: "Not loaded yet",
    wins: "—",
    record: "—",
    earnings: "—",
  });
});

test("flag off keeps today's zero figures", () => {
  const view = careerView({ stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0 }, records: [] }, false);
  assert.equal(view.kind, "legacy");
  assert.equal(honestStatLabels(view).starts, "0");
  assert.equal(honestStatLabels(view).record, "0-0-0");
});

test("found career summary renders Shanghai Tariff figures", () => {
  const view = careerView(
    {
      careerSummary: {
        starts: 23,
        wins: 6,
        seconds: 6,
        thirds: 3,
        earningsCents: 42_694_500,
        peakFigure: 98,
        peakFigureLabel: "Beyer",
        source: "public_web",
        citations: [{ url: "https://example.test/shanghai-tariff", title: "Equibase" }],
        status: "found",
        firstYear: 2017,
        lastYear: 2021,
      },
      seasons: [{ year: 2018, age: 3, starts: 8, wins: 4, seconds: 1, thirds: 1, stakesWins: 1, earningsCents: 20_000_000 }],
      stakes: [{ race: "Test Stakes", grade: "G3", track: "Santa Anita", date: "2018-04-01", finish: 1 }],
    },
    true,
  );
  assert.equal(view.kind, "found");
  assert.equal(view.stakesWinner, true);
  assert.equal(honestStatLabels(view).starts, "23");
  assert.equal(honestStatLabels(view).record, "6-6-3");
  assert.equal(honestStatLabels(view).earnings, "$426,945");
});

test("pending, not found, error, and confirmed unraced stay distinct", () => {
  assert.equal(careerView({ careerSummary: { status: "pending" } }, true).kind, "pending");
  assert.equal(honestStatLabels(careerView({ careerSummary: { status: "pending" } }, true)).starts, "Looking up race record…");
  assert.equal(careerView({ careerSummary: { status: "not_found" } }, true).kind, "not_found");
  assert.equal(honestStatLabels(careerView({ careerSummary: { status: "not_found" } }, true)).starts, "Race record not found");
  assert.equal(careerView({ careerSummary: { status: "error", statusReason: "Lookup timed out." } }, true).statusReason, "Lookup timed out.");
  const unraced = careerView({ careerSummary: { status: "found", starts: 0, wins: 0, seconds: 0, thirds: 0, earningsCents: 0 } }, true);
  assert.equal(unraced.kind, "unraced");
  assert.equal(honestStatLabels(unraced).starts, "Unraced");
});

test("breeding and retired horses hide racing-only sections", () => {
  assert.equal(racingOnlyHidden("breeding"), true);
  assert.equal(racingOnlyHidden("Broodmare"), true);
  assert.equal(racingOnlyHidden("retired"), true);
  assert.equal(racingOnlyHidden("stallion"), true);
  assert.equal(racingOnlyHidden("racing"), false);
});

test("public facts keep live-web skip notes and season summary", () => {
  const answer = parsePublicFacts(
    {
      facts: [],
      liveWebSkipped: true,
      liveWebNote: "Live web lookup is paused for this horse.",
      seasonSummary: "2018: 8 starts, 4 wins",
      status: "partial",
      reason: "Catalog page found, race chart missing.",
    },
    { breed: "", sex: "", foaledYear: null, color: "", sire: "", dam: "", trainer: "", location: "" },
  );
  assert.equal(answer.liveWebSkipped, true);
  assert.equal(answer.liveWebNote, "Live web lookup is paused for this horse.");
  assert.equal(answer.seasonSummary, "2018: 8 starts, 4 wins");
  assert.equal(answer.reason, "Catalog page found, race chart missing.");
  assert.equal(answer.fields[0]?.value, "2018: 8 starts, 4 wins");
});

test("fill report summarises filled and kept fields", () => {
  const report = parseFillReport({
    filled: ["color", "sex", "sire"],
    kept: ["dam"],
  });
  assert.equal(report.summary, "Filled 3 fields: color, sex, sire. Kept your entries for dam.");
});

test("pedigree generations build a readable tree", () => {
  const pedigree = parsePedigreeFacts(
    { sire: "Shanghai Bobby", dam: "Tariff", damsire: "Pulpit", generations: [["Shanghai Bobby", "Tariff"], ["Harlan's Holiday", "Steelin"], ["Pulpit", "Dam Dam"]] },
    { name: "Shanghai Tariff" },
  );
  assert.equal(pedigree?.sire, "Shanghai Bobby");
  assert.equal(pedigree?.tree?.sire?.name, "Shanghai Bobby");
  assert.equal(pedigree?.tree?.dam?.name, "Tariff");
  const facts = parseHorsePageFacts({
    name: "Shanghai Tariff",
    sire: "Shanghai Bobby",
    identity: { color: "Bay", sex: "mare", breeder: "Stone Farm" },
    produce: [{ year: 2023, name: "First Foal", sire: "Into Mischief", sex: "filly" }],
    trainers: [{ name: "Todd Pletcher", from: "2017", to: "2021" }],
  });
  assert.equal(facts.identity?.color, "Bay");
  assert.equal(facts.produce[0]?.name, "First Foal");
  assert.equal(facts.trainers[0]?.name, "Todd Pletcher");
});
