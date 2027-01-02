import assert from "node:assert/strict";
import test from "node:test";
import { briefingHasVisibleContent, parseResult } from "../src/ai/contract.ts";
import { raceBriefingBody, raceContext, raceContextLine } from "../src/ai/raceBrief.ts";
import { briefCopy, formatFinishSequence, recordText } from "../src/ai/raceBriefing.ts";

test("a race row with track, date, and race number is enough to brief", () => {
  const context = raceContext({
    race: "Maiden Claiming",
    raceNumber: "1",
    track: "Remington Park",
    date: "2026-12-18",
    distance: "6f",
    raceClass: "Maiden Claiming",
    runners: "8",
    source: "entries-results",
  });
  assert.ok(context);
  assert.equal(context.horseName, "");
  assert.equal(context.mode, "pre_race");
  assert.deepEqual(raceBriefingBody(context), {
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
    form: { raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", runners: 8 },
  });
});

test("a named horse is sent, and a name longer than 80 characters is left off", () => {
  const named = raceContext({ horse: "Papered Mare", raceNumber: "3", track: "Los Alamitos", date: "2026-12-20T18:00:00Z", mode: "post_race" });
  assert.equal(named?.horseName, "Papered Mare");
  assert.equal(named?.raceDate, "2026-12-20");
  assert.equal(named?.mode, "post_race");
  assert.equal(raceBriefingBody(named!).horseName, "Papered Mare");
  const longName = raceContext({ horse: "x".repeat(81), raceNumber: "1", track: "Remington Park", date: "2026-12-18" });
  assert.equal(longName?.horseName, "");
  assert.equal("horseName" in raceBriefingBody(longName!), false);
});

test("the briefing context line shows the race number once", () => {
  const named = raceContext({
    horse: "Got You Figured",
    race: "Allowance",
    raceNumber: "8",
    track: "Los Alamitos",
    date: "2026-12-20",
  });
  assert.equal(raceContextLine(named!), "Got You Figured · Allowance · Los Alamitos · Race 8 · Dec 20, 2026");

  const numbered = raceContext({
    horse: "Got You Figured",
    race: "Race 8",
    raceNumber: "8",
    track: "Los Alamitos",
    date: "2026-12-20",
  });
  assert.equal(raceContextLine(numbered!), "Got You Figured · Race 8 · Los Alamitos · Dec 20, 2026");

  const unnamed = raceContext({
    horse: "Got You Figured",
    raceNumber: "8",
    track: "Los Alamitos",
    date: "2026-12-20",
  });
  assert.equal(raceContextLine(unnamed!), "Got You Figured · Race 8 · Los Alamitos · Dec 20, 2026");
  assert.equal(raceContextLine(unnamed!).match(/Race 8/g)?.length, 1);
});

test("a missing track, date, or race number does not invent a race", () => {
  assert.equal(raceContext({ race: "Maiden Claiming", track: "Remington Park", date: "2026-12-18" }), null);
  assert.equal(raceContext({ raceNumber: "1", date: "2026-12-18" }), null);
  assert.equal(raceContext({ raceNumber: "1", track: "Remington Park", date: "not-a-date" }), null);
  assert.equal(raceContext({ raceNumber: "0", track: "Remington Park", date: "2026-12-18" }), null);
});

test("the race briefing response shows the briefing, angles, and what was not checked", () => {
  const result = parseResult({
    headline: "Remington Park, race 1",
    briefing: "Maiden Claiming is the race on the card.",
    angles: ["Eight runners were on the card"],
    notChecked: ["no horse was named"],
  });
  assert.equal(result?.title, "Remington Park, race 1");
  assert.equal(result?.summary, "Maiden Claiming is the race on the card.");
  assert.deepEqual(result?.bullets, ["Eight runners were on the card"]);
  assert.deepEqual(result?.warnings, ["no horse was named"]);
  assert.equal(result?.briefing, null);
});

test("a structured handicapping briefing keeps overview, order, runners, bets, and disclosure", () => {
  const result = parseResult({
    headline: "Remington Park, race 1",
    raceOverview: { setup: "Maiden claiming sprint on dirt.", keyAngle: "Speed up front.", pace: "Lone speed inside." },
    projectedOrder: [
      { place: 1, program: "3", horseName: "Papered Mare", role: "Top Pick", why: "Best last race." },
      { place: 2, programNumber: 1, horseName: "Night Wire", role: "Primary Threat", why: "Presses the pace." },
    ],
    runners: [
      {
        program: "3",
        horseName: "Papered Mare",
        sire: "Khozan",
        dam: "April Rain",
        jockey: "A Rider",
        trainer: "B Trainer",
        formRead: "Won last time at this class.",
        history: { earningsUsd: 42000, record: "4-1-1-0", blackType: "Stakes placed", sales: "Sold $18,000 as a yearling" },
        connections: { trainerWinPct: 18, trainerItmPct: 0.41, jockeyWinPct: "22%", comboNote: "Hits at 27% together." },
        bloodstock: {
          sireName: "Khozan",
          sireStudFee: 7500,
          damName: "April Rain",
          broodmareSire: "Ghostzapper",
          salesData: "Sold $18,000 as a yearling",
          blackTypeFamily: "Dam is stakes placed",
          highEarningFamily: null,
          firstDamHistory: "April Rain won twice and produced one winner.",
          secondDamHistory: "",
        },
      },
      { horseName: "Night Wire", sire: "Into Mischief", dam: "Quiet Night" },
    ],
    betStructures: [
      { kind: "win", ticket: "$6 Win 3", rationale: "Top pick on the lead.", riskLevel: "moderate" },
      { kind: "exacta", ticket: "3-1", rationale: "Speed exacta.", riskLevel: "higher" },
    ],
    valueAngles: ["Lone speed is the price angle."],
    watchouts: ["Past performances are not on file yet."],
    disclosure: "House disclosure.",
    modelTrackRecord: { gradedRaces: 12, topPickWinPct: 25, top3ItmPct: 58 },
  });
  assert.equal(result?.briefing?.structured, true);
  assert.equal(result?.briefing?.overview.setup, "Maiden claiming sprint on dirt.");
  assert.equal(result?.briefing?.projectedOrder[0]?.role, "Top Pick");
  assert.equal(result?.briefing?.runners[0]?.connections.trainerWinPct, "18%");
  assert.equal(result?.briefing?.runners[0]?.connections.trainerItmPct, "41%");
  assert.equal(result?.briefing?.runners[0]?.connections.jockeyItmPct, "");
  assert.equal(result?.briefing?.runners[1]?.history.earnings, "");
  assert.equal(result?.briefing?.runners[0]?.bloodstock?.sireLine, "Khozan · Stud fee $7,500 · Dam April Rain · Broodmare sire Ghostzapper");
  assert.equal(result?.briefing?.runners[0]?.bloodstock?.highEarningFamily, "");
  assert.equal(result?.briefing?.runners[0]?.bloodstock?.secondDamHistory, "");
  assert.equal(result?.briefing?.runners[1]?.bloodstock, null);
  assert.equal(result?.briefing?.betStructures[0]?.kind, "Win / Place");
  assert.equal(result?.briefing?.betStructures[0]?.riskLevel, "Moderate risk");
  assert.deepEqual(result?.briefing?.valueAngles, ["Lone speed is the price angle."]);
  assert.deepEqual(result?.briefing?.watchouts, ["Past performances are not on file yet."]);
  assert.equal(result?.briefing?.disclosure, "House disclosure.");
  assert.equal(result?.briefing?.trackRecord?.gradedRaces, 12);
});

test("a degraded briefing keeps the backend notice", () => {
  const result = parseResult({
    title: "Stored briefing",
    summary: "Gulfstream fillies from the stored card.",
    degraded: true,
    notice: "Briefing is taking too long — showing Stayblz data",
  });
  assert.equal(result?.degraded, true);
  assert.equal(result?.notice, "Briefing is taking too long — showing Stayblz data");
  assert.equal(briefingHasVisibleContent(result!), true);
});

test("an empty briefing payload is not treated as a visible result", () => {
  assert.equal(parseResult({}), null);
  const titled = parseResult({ headline: "Los Alamitos, race 8" });
  assert.equal(briefingHasVisibleContent(titled!), true);
  const blank = parseResult({ usage: { used: 3, included: 100, remaining: 97, overage: 0 } });
  assert.equal(blank, null);
});

test("stored runner facts, object records, and new sections stay readable", () => {
  assert.equal(recordText({ starts: 18, wins: 4, seconds: 3, thirds: 2 }), "18-4-3-2");
  assert.equal(recordText([{ raceDate: "2026-12-01", finish: 1 }]), "");
  const result = parseResult({
    headline: "Los Alamitos, race 6",
    raceOverview: "Allowance at 320m.",
    paceScenario: "Two on-pace runners are on file.",
    projectedOrder: [{ rank: 1, horseName: "Jo Lee", why: "Won last start on file." }],
    postTimeLocal: "Sat, Dec 19, 8:05 PM PST",
    fallback: true,
    sections: [
      { label: "Pace setup", body: "Two on-pace runners." },
      { label: "Horse history", body: "Jo Lee: Form 7331X. 2026-12-01 Los Alamitos finish 1" },
      { label: "Trainer and jockey", body: "Jo Lee: trainer Elena Andrade" },
      { label: "Breeding and family", body: "Jo Lee: Valiant Hero x Cr Sugar N Spice" },
    ],
    runners: [
      {
        horseName: "Jo Lee",
        programNumber: "1",
        sire: "Valiant Hero",
        dam: "Cr Sugar N Spice",
        form: "7331X",
        last20: "2639X17245X2X31417331X",
        weight: 57,
        runningStyle: "P",
        morningLine: "5-2",
        jockey: "Oscar Andrade Jr",
        trainer: "Elena Andrade",
        brief: "Recent form 7331X. Last Start Winner.",
        history: {
          record: { starts: 18, wins: 4, seconds: 3, thirds: 2 },
          starts: [{ raceDate: "2026-12-01", trackName: "Los Alamitos", raceNumber: 1, finish: 1 }],
        },
        badgeDetails: [{ label: "Last Start Winner", detail: "Won last start" }],
        considerations: [{ name: "Recent form", applied: true, note: "recent form 7331X" }],
        cardFacts: { earlySpeedIndex: 82, currentRating: 74 },
      },
    ],
  });
  assert.equal(result?.briefing?.runners[0]?.history.record, "18-4-3-2");
  assert.equal(result?.briefing?.runners[0]?.history.record.includes("[object Object]"), false);
  assert.equal(briefCopy("Won last start on file."), "Won last start.");
  assert.equal(briefCopy("Two on-pace runners are on file."), "Two on-pace runners.");
  assert.equal(result?.briefing?.runners[0]?.history.lastStarts, "Dec 1, 2026, Los Alamitos race 1, finished 1st");
  assert.equal(result?.briefing?.extraSections.find((section) => section.label === "Pace setup")?.body ?? result?.briefing?.overview.pace, "Two on-pace runners.");
  assert.equal(result?.briefing?.projectedOrder[0]?.why, "Won last start.");
  assert.equal(result?.briefing?.extraSections.find((section) => section.label === "Horse history")?.body, "Jo Lee: Form 7331X. Dec 1, 2026, Los Alamitos, finished 1st");
  assert.equal(result?.briefing?.extraSections.some((section) => section.label === "Breeding and family"), false);
  assert.equal(formatFinishSequence("2639X17245X2X31417331X"), "2 · 6 · 3 · 9 · X · 1 · 7 · 2 · 4 · 5 · X · 2 · X · 3 · 1 · 4 · 1 · 7 · 3 · 3 · 1 · X");
  assert.equal(result?.briefing?.runners[0]?.form, "7 · 3 · 3 · 1 · X");
  assert.equal(result?.briefing?.runners[0]?.last20, "3 · 9 · X · 1 · 7 · 2 · 4 · 5 · X · 2 · X · 3 · 1 · 4 · 1 · 7 · 3 · 3 · 1 · X");
  assert.equal(result?.briefing?.runners[0]?.runningStyle, "On-pace presser");
  assert.equal(result?.briefing?.runners[0]?.morningLine, "5/2");
  assert.equal(result?.briefing?.runners[0]?.considerations.some((item) => item.note === "Early speed index is 82"), true);
  assert.equal(result?.briefing?.runners[0]?.considerations.some((item) => item.note === "Current class rating is 74"), true);
  assert.equal(result?.briefing?.postTimeLocal, "Sat, Dec 19, 9:05 PM MST");
  const placeholders = parseResult({
    raceOverview: "Allowance at 320m.",
    runners: [{ horseName: "Got You Figured", jockey: "A Rider", trainer: "B Trainer", brief: "Jockey A Rider. Trainer B Trainer." }],
    storedRace: { runners: [{ horseName: "Got You Figured", age: 4, sex: "Gelding", morningLine: "5-2", form: "7331X" }, { horseName: "Jo Lee", jockey: "Oscar Andrade Jr", trainer: "Elena Andrade" }] },
  });
  assert.equal(placeholders?.briefing?.runners[0]?.jockey, "");
  assert.equal(placeholders?.briefing?.runners[0]?.trainer, "");
  assert.equal(placeholders?.briefing?.runners[0]?.formRead.includes("A Rider"), false);
  assert.equal(placeholders?.briefing?.runners[0]?.age, "4");
  assert.equal(placeholders?.briefing?.runners[0]?.morningLine, "5/2");
  assert.equal(placeholders?.briefing?.runners.some((runner) => runner.horseName === "Jo Lee"), true);
  assert.equal(result?.briefing?.fallback, true);
  assert.equal(result?.briefing?.extraSections.some((section) => section.label === "Horse history"), true);
  assert.equal(result?.briefing?.extraSections.some((section) => section.label === "Trainer and jockey"), true);
});

test("a facts-only briefing shows the stored-facts line instead of the backend note", () => {
  const result = parseResult({
    raceOverview: "Allowance at 320m.",
    factsOnly: true,
    fallback: true,
    source: "stored_facts",
    fallbackNote: "This view uses the stored race facts. The full briefing can follow.",
  });
  assert.equal(result?.briefing?.factsOnly, true);
  assert.equal(result?.briefing?.fallbackNote, "Showing stored race facts while Stayblz AI writes the full briefing");
});

test("a track record with no graded races stays off, and a missing disclosure uses the fallback", () => {
  const result = parseResult({
    raceOverview: "Short sprint.",
    modelTrackRecord: { gradedRaces: 0, topPickWinPct: 40 },
  });
  assert.equal(result?.briefing?.structured, true);
  assert.equal(result?.briefing?.trackRecord, null);
  assert.match(result?.briefing?.disclosure ?? "", /entertainment and informational purposes only/);
});
