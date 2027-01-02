import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHorseHistory } from "../src/share/horseHistory.ts";
import { peakFigureFromHistory, viewFromPublicHorse } from "../src/components/horses/communityHorseModel.ts";
import { displayTrackSlug } from "../src/trackSlug.ts";
import { racingDataIsStale, staleUpdatedLabel } from "../src/racingStale.ts";
import { normalizeYoutubeVideo, type YouTubeVideo } from "../src/components/tv/youtube.ts";
import { horseSharePath } from "../src/share/horseProfile.ts";
import type { HorseSharePreview } from "../src/share/horseLinks.ts";

const horse = (partial: Partial<HorseSharePreview> = {}): HorseSharePreview => ({
  id: "ff_fedra",
  name: "Fedra",
  breed: "Thoroughbred",
  sex: "Mare",
  age: "5 yrs",
  color: "Bay",
  sire: "Sire",
  dam: "Dam",
  trainer: "Trainer",
  photoUrl: null,
  photo: null,
  initials: "FE",
  raceData: true,
  starts: 1,
  wins: 0,
  places: 0,
  earnings: null,
  logCount: 0,
  statsWindow: "career",
  careerStats: { starts: 1, wins: 0, places: 0, earnings: null },
  profilePath: "/h/ff_fedra",
  code: "gallops",
  description: "",
  ...partial,
});

test("SB-130 runner profile path opens the horse page", () => {
  assert.match(horseSharePath("gallops", "All Bright"), /^\/h\/ff_/);
});

test("SB-131 history tracks show names, not slugs", () => {
  const history = parseHorseHistory({
    races: [{ date: "2026-12-19", track: "los-alamitos", raceNumber: 5, finish: 5 }],
  });
  assert.equal(history?.races[0]?.track, "Los Alamitos");
  assert.equal(displayTrackSlug("santa-anita"), "Santa Anita");
});

test("SB-131 lifetime record stays on one career source", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 1, wins: 0, places: 0, shows: 0 },
    races: [],
  });
  const view = viewFromPublicHorse({
    horse: horse(),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.starts, 1);
  assert.equal(view.record, "0-0-0");
});

test("SB-131 a one-start career does not invent 0-0-0 from an empty log", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 1 },
    races: [],
  });
  const view = viewFromPublicHorse({
    horse: horse({ careerStats: { starts: 1, wins: null, places: null, earnings: null } }),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.starts, 1);
  assert.equal(view.record, "—");
});

test("SB-131 peak figure comes from the stored profile career", () => {
  const history = parseHorseHistory({
    profile: { career: { starts: 1, wins: 0, places: 0, shows: 0, bestFigure: 84 } },
  });
  assert.equal(peakFigureFromHistory(history), 84);
});

test("SB-133 race cards hide empty race counts and keep real ones", () => {
  const base = {
    id: "abcdefghijk",
    channelId: "c",
    title: "Card",
    kind: "card",
    heading: "Card",
    publishedAt: "2027-01-02T00:00:00Z",
    raceDay: null,
    races: null,
    firstPost: null,
    highlight: null,
    description: "",
    views: null,
  } as YouTubeVideo;
  assert.equal(normalizeYoutubeVideo({ ...base, races: undefined as unknown as number }).races, null);
  assert.equal(normalizeYoutubeVideo({ ...base, races: 8, firstPost: "12:30 PM" }).races, 8);
  assert.equal(normalizeYoutubeVideo({ ...base, races: 8, firstPost: "12:30 PM" }).firstPost, "12:30 PM");
});

test("SB-121 stale racing data older than 6h gets an Updated MT label", () => {
  const now = Date.parse("2027-01-02T09:00:00Z");
  assert.equal(racingDataIsStale("2026-12-31T18:00:00Z", now), true);
  assert.equal(racingDataIsStale("2027-01-02T08:00:00Z", now), false);
  assert.match(staleUpdatedLabel("2026-12-31T18:00:00Z", now) ?? "", /^Updated .+ MT$/);
  assert.equal(staleUpdatedLabel("2027-01-02T08:00:00Z", now), null);
});
