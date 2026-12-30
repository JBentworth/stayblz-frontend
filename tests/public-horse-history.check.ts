import assert from "node:assert/strict";
import { test } from "node:test";
import { careerRaceCount, careerStartCount, enteredRaces, finishCompact, finishSpoken, isTrackCondition, logLabel, parseClaimCareerRecord, parseHorseHistory, parseRaceVideo, pastRaces, resolveHeaderStats, resolveStoredCareerRecord, timeFigLabel, tripLabel, webBackfillPriceLabel } from "../src/share/horseHistory.ts";
import { chartFromRace, parseRaceChart } from "../src/share/horseChartParse.ts";
import { displayDistance, displaySex, formatSales, horseSexLabel, resolveBreed } from "../src/share/horseDisplay.ts";

test("history parser keeps the stored profile and family analysis", () => {
  const history = parseHorseHistory({
    races: [],
    profile: {
      sex: "Horse",
      color: "Bay",
      foaled: "2020-02-05",
      breeder: "W. Bruce Lunsford",
      career: { starts: 29, wins: 3, places: 9, shows: 4, earnings: 440930 },
      family: { summary: "Classic Legacy is by Into Mischief out of Distorted Legacy.", siblings: ["Art Collector"] },
    },
  });
  assert.equal(history?.profile?.foaled, "2020-02-05");
  assert.equal(history?.profile?.career?.starts, 29);
  assert.equal(history?.profile?.family.summary?.includes("Into Mischief"), true);
  assert.deepEqual(history?.profile?.family.siblings, ["Art Collector"]);
});

test("history parser keeps pedigree so the horse card can fill before share returns", () => {
  const history = parseHorseHistory({
    sire: "Demarchelier",
    dam: "Shelbi Renee",
    damSire: "Creative Cause",
    trainer: "Steve Manley",
    races: [],
  });
  assert.equal(history?.sire, "Demarchelier");
  assert.equal(history?.dam, "Shelbi Renee");
  assert.equal(history?.damSire, "Creative Cause");
  assert.equal(history?.trainer, "Steve Manley");
});

test("history parser keeps race clips, career stats, and verified photos", () => {
  const history = parseHorseHistory({
    statsWindow: "none",
    careerStats: { starts: 18, wins: 4, earningsUsd: 180000 },
    photo: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/example.jpg/960px-example.jpg",
      credit: "Jane Photographer",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
      verifiedMatch: true,
    },
    videoCoverageNote: "Clips cover stored US races from October 2026.",
    upcoming: { status: "entered", track: "Delta Downs", raceNumber: 2, distance: "6 f", postTime: "4:15 PM" },
    races: [
      {
        date: "2026-12-12",
        track: "Fair Grounds",
        raceNumber: 7,
        finish: 1,
        fieldSize: 8,
        distance: "1 mile",
        surface: "dirt",
        raceClass: "Allowance",
        jockey: "A Rider",
        trainer: "B Trainer",
        purse: 50000,
        video: {
          youtubeId: "abcdefghijk",
          embedUrl: "https://www.youtube.com/embed/abcdefghijk?start=12&end=96",
          thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
          title: "Fair Grounds Race 7",
          videoKind: "race_clip",
          label: "Race clip",
          startSeconds: 12,
          endSeconds: 96,
        },
      },
      {
        date: "2026-11-02",
        track: "Churchill Downs",
        raceNumber: 4,
        finish: 3,
        fieldSize: 9,
        video: null,
      },
    ],
  });
  assert.ok(history);
  assert.equal(history?.careerStats?.starts, 18);
  assert.equal(history?.photo?.credit, "Jane Photographer");
  assert.equal(history?.upcoming?.status, "Entered");
  assert.equal(history?.races[0]?.video?.badge, "Race clip · 1:24");
  assert.match(history?.races[0]?.video?.embedUrl ?? "", /youtube-nocookie\.com\/embed\/abcdefghijk/);
  assert.match(history?.races[0]?.video?.embedUrl ?? "", /start=12/);
  assert.match(history?.races[0]?.video?.embedUrl ?? "", /end=96/);
  assert.equal(history?.races[1]?.video, null);
});

test("race_replay stays labeled Race replay and never a full-day broadcast", () => {
  const video = parseRaceVideo({
    youtubeId: "abcdefghijk",
    videoKind: "race_replay",
    label: "Race replay",
  }, 7);
  assert.equal(video?.badge, "Race replay");
  assert.equal(video?.videoKind, "race_replay");
});

test("header stats prefer career figures and hide empty zeros", () => {
  const blank = resolveHeaderStats(
    { starts: 0, wins: 0, earnings: null, statsWindow: "none", careerStats: null },
    null,
  );
  assert.equal(blank.starts, "Not on file");
  assert.equal(blank.wins, "Not on file");
  assert.equal(blank.earnings, "Not on file");

  const career = resolveHeaderStats(
    { starts: 0, wins: 0, earnings: null, statsWindow: "none", careerStats: null },
    parseHorseHistory({ careerStats: { starts: 18, wins: 4, earningsCents: 18000000 } }),
  );
  assert.equal(career.starts, "18");
  assert.equal(career.wins, "4");
  assert.equal(career.earnings, "$180,000");
});

test("entered races stay out of the past-race log, and claim career beats a short stored window", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-19", track: "Los Alamitos", raceNumber: 6, status: "entered", fieldSize: 5 },
      { date: "2026-12-19", track: "Los Alamitos", raceNumber: 2, status: "finished", finishPosition: 1, fieldSize: 5 },
      { date: "2026-11-21", track: "Los Alamitos", raceNumber: 4, status: "finished", finishPosition: 1, fieldSize: 7 },
    ],
    careerStats: { starts: 2, wins: 2, earningsUsd: 73635 },
  });
  assert.equal(pastRaces(history).length, 2);
  const stats = resolveHeaderStats(
    { starts: 1, wins: 1, earnings: null, statsWindow: "30-day", careerStats: null },
    history,
    parseClaimCareerRecord("17 sts: 3-1-2", 73635),
  );
  assert.equal(stats.starts, "17");
  assert.equal(stats.wins, "3");
  assert.equal(stats.earnings, "$73,635");
  assert.equal(stats.logCount, 2);
});

test("career starts and top 3 come from the same finished races", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 0, wins: 0, earningsUsd: 0 },
    races: Array.from({ length: 10 }, (_, index) => ({
      date: `2026-11-${String(10 + index).padStart(2, "0")}`,
      track: "Los Alamitos",
      raceNumber: index + 1,
      status: "finished",
      finishPosition: 2,
    })),
  });
  const stats = resolveHeaderStats(
    { starts: 0, wins: 0, places: 0, earnings: null, statsWindow: "30-day", careerStats: null },
    history,
  );
  assert.equal(stats.starts, "10");
  assert.equal(stats.places, "10");
});

test("a finished race is not also an entry, and labels stay user-facing", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-19", track: "Los Alamitos", raceNumber: 2, status: "entered", finishPosition: 1, fieldSize: 5 },
      { date: "2026-12-19", track: "Los Alamitos", raceNumber: 2, status: "finished", finishPosition: 1, fieldSize: 5 },
    ],
  });
  assert.equal(pastRaces(history).length, 1);
  assert.equal(enteredRaces(history).length, 0);
  assert.equal(history?.upcoming, null);
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "320m", track: "Los Alamitos" }), "Quarter Horse");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "905m" }), "Thoroughbred");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "320m" }), "Quarter Horse");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "" }), "");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "" }), "");
  assert.equal(displayDistance("320m"), "350y");
  assert.equal(displaySex("Sex: GELDING — NO BREEDING FUTURE."), "Gelding");
  assert.equal(horseSexLabel("stallion"), "Stallion");
  assert.equal(horseSexLabel("Horse"), "Stallion");
  assert.equal(horseSexLabel("Sex: ENTIRE HORSE (ungelded male)"), "Stallion");
  assert.equal(horseSexLabel("filly"), "Filly");
  assert.equal(horseSexLabel(""), "");
  assert.equal(formatSales("OBSAPR'20 $550K · $550,000"), "OBS April 2020 · $550,000");
});

test("spoken finishes and in-app charts keep missing fields quiet", () => {
  const history = parseHorseHistory({
    sex: "stallion",
    races: [{ date: "2026-12-02", track: "Mahoning Valley", raceNumber: 4, finish: 5, fieldSize: 7, jockey: "Luis Negron", odds: "9/4" }],
  });
  assert.equal(history?.sex, "stallion");
  assert.equal(finishSpoken(history!.races[0]!), "Finished 5th of 7");
  assert.equal(finishSpoken({ ...history!.races[0]!, finish: 1, field: 8 }), "Finished 1st of 8");
  const chart = parseRaceChart({
    finishingOrder: [
      { finish: 1, name: "Winner", margin: "", odds: "2/1", jockey: "A Rider" },
      { finish: 5, name: "Chiringo", margin: "3 1/2", odds: "9/4", jockey: "Luis Negron" },
    ],
  });
  assert.equal(chart?.runners.length, 2);
  assert.equal(chart?.runners[1]?.margin, "3 1/2");
  const fallback = chartFromRace(history!.races[0]!, "Chiringo");
  assert.equal(fallback.runners[0]?.name, "Chiringo");
  assert.equal(fallback.runners[0]?.odds, "9/4");
});

test("career history parser keeps additive Equibase fields and stays quiet on the live shape", () => {
  const live = parseHorseHistory({
    races: [
      {
        date: "2026-12-18",
        track: "Oaklawn Park",
        raceNumber: 10,
        status: "finished",
        finishPosition: 3,
        fieldSize: 12,
        distance: "1207m",
        surface: "Good",
        raceClass: "CLAIMING",
        jockey: "Amir Mendoza",
        trainer: "Genaro Garcia",
        purse: 30000,
        claimingPrice: 12500,
        finalTime: null,
        video: null,
      },
    ],
  });
  assert.equal(live?.historyRefreshing, false);
  assert.equal(live?.races[0]?.raceType, "CLAIMING");
  assert.equal(live?.races[0]?.surface, "");
  assert.equal(live?.races[0]?.condition, "Good");
  assert.equal(isTrackCondition("Good"), true);
  assert.equal(isTrackCondition("Wet Fast"), true);
  assert.equal(isTrackCondition("Dirt"), false);
  assert.equal(isTrackCondition("Turf"), false);
  assert.equal(live?.races[0]?.chartUrl, "");
  assert.equal(live?.races[0]?.finalTime, "");
  assert.equal(finishCompact(live!.races[0]!), "3/12");
  assert.equal(tripLabel(live!.races[0]!, "6f"), "6f · Good");
  assert.equal(timeFigLabel(live!.races[0]!), "");
  assert.equal(logLabel(careerRaceCount(live)), "1 race in the log");

  const full = parseHorseHistory({
    historyRefreshing: true,
    races: Array.from({ length: 12 }, (_, index) => ({
      date: `2026-11-${String(20 - index).padStart(2, "0")}`,
      track: "Churchill Downs",
      raceNumber: index + 1,
      raceType: "Allowance",
      breed: "Thoroughbred",
      distance: "6 furlongs",
      surface: "dirt",
      condition: "Fast",
      finish: 1,
      fieldSize: 8,
      odds: "5/2",
      rating: 88,
      winnerTime: "1:10.12",
      finalTime: "1:10.24",
      chartUrl: "https://www.equibase.com/static/chart/example.html",
      replayUrl: "https://www.youtube.com/watch?v=abcdefghijk",
      source: "equibase",
    })),
  });
  assert.equal(full?.historyRefreshing, true);
  assert.equal(careerRaceCount(full), 12);
  assert.equal(logLabel(careerRaceCount(full)), "12 races in the log");
  assert.equal(full?.races[0]?.breed, "Thoroughbred");
  assert.equal(full?.races[0]?.odds, "5/2");
  assert.equal(full?.races[0]?.rating, "88");
  assert.equal(full?.races[0]?.chartUrl, "https://www.equibase.com/static/chart/example.html");
  assert.equal(full?.races[0]?.video?.youtubeId, "abcdefghijk");
  assert.equal(timeFigLabel(full!.races[0]!), "1:10.24 · 88");
  assert.equal(tripLabel(full!.races[0]!), "6 furlongs Dirt · Fast");
});

test("a condition word in the surface field is going, not Surface Good", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-18", track: "Oaklawn Park", raceNumber: 10, finish: 3, fieldSize: 12, surface: "Good" },
      { date: "2026-12-11", track: "Oaklawn Park", raceNumber: 4, finish: 1, fieldSize: 8, surface: "dirt", condition: "Fast" },
      { date: "2026-12-04", track: "Fair Grounds", raceNumber: 2, finish: 2, fieldSize: 9, surface: "Wet Fast" },
    ],
  });
  assert.equal(history?.races[0]?.surface, "");
  assert.equal(history?.races[0]?.condition, "Good");
  assert.equal(tripLabel(history!.races[0]!, "6f"), "6f · Good");
  assert.equal(history?.races[1]?.surface, "dirt");
  assert.equal(history?.races[1]?.condition, "Fast");
  assert.equal(tripLabel(history!.races[1]!), "Dirt · Fast");
  assert.equal(history?.races[2]?.surface, "");
  assert.equal(history?.races[2]?.condition, "Wet Fast");
  assert.doesNotMatch(tripLabel(history!.races[0]!), /Surface Good/i);
});

test("16 finished races plus a scratch count as 16 starts", () => {
  const finished = Array.from({ length: 16 }, (_, index) => ({
    date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
    track: "Parx",
    raceNumber: (index % 9) + 1,
    finish: index < 4 ? 1 : 4,
    fieldSize: 8,
  }));
  const history = parseHorseHistory({
    careerStats: { starts: 16, wins: 4, places: 2, shows: 3, earningsUsd: 120000 },
    profile: { career: { starts: 16, wins: 4, places: 2, shows: 3, earnings: 120000 } },
    races: [
      { date: "2026-12-20", track: "Parx", raceNumber: 5, status: "scratched" },
      ...finished,
    ],
  });
  assert.equal(pastRaces(history).length, 17);
  assert.equal(pastRaces(history).some((race) => race.status === "scratched" && race.date.startsWith("2026-12-20")), true);
  assert.equal(careerStartCount(history), 16);
  assert.equal(careerRaceCount(history), 17);
  const horse = {
    starts: 16,
    wins: 4,
    places: 2,
    earnings: "$120,000",
    statsWindow: "career" as const,
    careerStats: history?.careerStats ?? null,
  };
  const stored = resolveStoredCareerRecord(horse, history, null, { preferLoadedHistory: true });
  const header = resolveHeaderStats(horse, history, null, { preferLoadedHistory: true });
  assert.equal(stored.starts, 16);
  assert.equal(header.starts, "16");
  assert.notEqual(stored.starts, 17);
});

test("history parser keeps web backfill flags and stays quiet on the live shape", () => {
  const live = parseHorseHistory({ races: [] });
  assert.deepEqual(live?.sources, []);
  assert.equal(live?.canBackfillWithWeb, false);
  assert.equal(live?.webBackfillPriceCents, 10);
  assert.equal(webBackfillPriceLabel(live?.webBackfillPriceCents ?? 10), "$0.10");

  const flagged = parseHorseHistory({
    sources: ["formfav", "gemini_web", "gemini_web"],
    canBackfillWithWeb: true,
    webBackfillPriceCents: 10,
    races: [],
  });
  assert.deepEqual(flagged?.sources, ["formfav", "gemini_web"]);
  assert.equal(flagged?.canBackfillWithWeb, true);
  assert.equal(flagged?.webBackfillPriceCents, 10);
});
