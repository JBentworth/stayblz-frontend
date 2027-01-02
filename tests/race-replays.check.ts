import assert from "node:assert/strict";
import { test } from "node:test";
import {
  finishLabel,
  isRaceId,
  parsePastRaceSearch,
  parsePastRacesPage,
  parseRaceVideo,
  parseRaceWatch,
  pastRacesQuery,
  raceWatchPath,
  youtubeRaceEmbedUrl,
} from "../src/races/raceVideoApi.ts";

const video = {
  videoId: "k_YhG8gPzZA",
  startSec: null,
  endSec: null,
  paradeStartSec: null,
  paradeEndSec: null,
  segments: [{ type: "race", startSec: null, endSec: null }],
  sourceType: "per_race_replay",
  confidence: 0.9,
};

test("past races parser keeps Sneak Preview's Gulfstream finish and video", () => {
  const page = parsePastRacesPage({
    horse: { code: "gallops", name: "Sneak Preview", horseKey: "gallops|sneak preview", profilePath: "/h/gallops|Sneak%20Preview" },
    total: 1,
    limit: 20,
    offset: 0,
    hasMore: false,
    races: [{
      date: "2027-01-01",
      track: "Gulfstream Park",
      raceNumber: 6,
      race: "Starter Optional Claiming",
      finish: 4,
      fieldSize: 9,
      raceId: "gallops:2027-01-01:gulfstream:6",
      video,
    }],
  });
  assert.equal(page?.races[0]?.track, "Gulfstream Park");
  assert.equal(page?.races[0]?.finish, 4);
  assert.equal(page?.races[0]?.video?.videoId, "k_YhG8gPzZA");
  assert.equal(finishLabel(4, 9), "4th of 9");
});

test("race watch parser keeps the field, scratched runners, and nocookie clip bounds", () => {
  const race = parseRaceWatch({
    raceId: "gallops:2027-01-01:gulfstream:6",
    code: "gallops",
    track: "Gulfstream Park",
    date: "2027-01-01",
    raceNumber: 6,
    postTime: "2027-01-01T19:47:00.000Z",
    raceType: "Starter Optional Claiming",
    distance: "1m",
    surface: "Dirt",
    purse: 30000,
    fieldSize: 9,
    video: { ...video, startSec: 12, endSec: 96 },
    runners: [
      { postPosition: 9, program: "9", horseName: "Sneak Preview", profilePath: "/h/gallops|Sneak%20Preview", jockey: "Leonel Reyes", trainer: "Mark Passley", morningLine: "6-1", scratched: false, finish: 4 },
      { postPosition: 2, program: "2", horseName: "Scratched Horse", scratched: true, finish: null },
    ],
  });
  assert.equal(race?.runners[0]?.horseName, "Sneak Preview");
  assert.equal(race?.runners[1]?.scratched, true);
  assert.equal(youtubeRaceEmbedUrl(race!.video!), "https://www.youtube-nocookie.com/embed/k_YhG8gPzZA?playsinline=1&rel=0&start=12&end=96");
  assert.equal(youtubeRaceEmbedUrl({ videoId: "k_YhG8gPzZA", startSec: null, endSec: null }), "https://www.youtube-nocookie.com/embed/k_YhG8gPzZA?playsinline=1&rel=0");
});

test("search parser and race paths stay on Stayblz pages", () => {
  const page = parsePastRaceSearch({
    query: "Sneak Preview",
    horses: [{ name: "Sneak Preview", code: "gallops", horseKey: "gallops|sneak preview", lastDate: "2027-01-01", starts: 1, wins: 0, profilePath: "/h/gallops|Sneak%20Preview" }],
    results: [{ date: "2027-01-01", track: "Gulfstream Park", raceNumber: 6, horseName: "Sneak Preview", horseKey: "gallops|sneak preview", finish: 4, fieldSize: 9, raceId: "gallops:2027-01-01:gulfstream:6", video: { videoId: "k_YhG8gPzZA" } }],
  });
  assert.equal(page?.horses[0]?.name, "Sneak Preview");
  assert.equal(page?.results[0]?.video?.videoId, "k_YhG8gPzZA");
  assert.equal(raceWatchPath("gallops:2027-01-01:gulfstream:6"), "/races/gallops%3A2027-01-01%3Agulfstream%3A6");
  assert.equal(isRaceId("gallops:2027-01-01:gulfstream:6"), true);
  assert.equal(parseRaceVideo(null), null);
  assert.equal(pastRacesQuery({ id: "gallops|Sneak Preview" })?.get("name"), "Sneak Preview");
});
