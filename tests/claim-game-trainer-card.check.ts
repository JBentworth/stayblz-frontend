import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEntry } from "../src/claim-game/parse.ts";
import {
  claimHorseFromEntry,
  claimRequestText,
  filterTrainers,
  inlineTrackStat,
  parseStayblzMatch,
  parseTrackTrainers,
  parseTrainerCard,
  parseTrainerStats,
  trainerStatLine,
} from "../src/claim-game/trainerCardRules.ts";

const stats = {
  starts: 3,
  wins: 1,
  places: 2,
  winPct: 33.3,
  itmPct: 66.7,
  claimingStarts: 3,
  claimingWins: 1,
  classDropStarts: 0,
};

test("older Claim Game picks stay usable when trainer stats are absent", () => {
  const entry = parseEntry({
    id: "plain",
    horseName: "Plain Horse",
    trainer: "Quiet Trainer",
    track: "Laurel Park",
    claimingPrice: 12000,
  });
  assert.equal(entry?.trainer, "Quiet Trainer");
  assert.equal(entry?.trainerTrackStats, null);
  assert.equal(entry?.trainerStayblzMatched, false);
  assert.equal(entry?.trainerStayblz, null);
  assert.equal(inlineTrackStat(entry?.trainerTrackStats), "");
});

test("inline trainer badge uses stored track win and in-the-money rates", () => {
  const entry = parseEntry({
    id: "target",
    horseName: "Claim Target",
    trainer: "Todd Pletcher",
    track: "Laurel Park",
    claimingPrice: 25000,
    trainerTrackStats: stats,
    trainerStayblzMatched: true,
    trainerStayblz: {
      matched: true,
      userId: "todd",
      profileId: "todd",
      displayName: "Todd Pletcher",
      handle: null,
      profilePath: "/community/people/todd",
      messagePath: "/community/people/todd",
      chatStartPath: "/api/messages/people/todd/chat",
      canMessage: true,
    },
  });
  assert.equal(entry?.trainerTrackStats?.starts, 3);
  assert.equal(entry?.trainerStayblzMatched, true);
  assert.equal(entry?.trainerStayblz?.canMessage, true);
  assert.equal(inlineTrackStat(entry?.trainerTrackStats), "33% W · 67% ITM");
  assert.equal(inlineTrackStat({ ...stats, starts: 0 }), "");
});

test("trainer card parser keeps pool horses and a Stayblz match", () => {
  const card = parseTrainerCard({
    trainer: "Todd A. Pletcher",
    requestedTrainer: "Todd Pletcher",
    track: "Laurel Park",
    matchedTrack: "Laurel Park",
    trackStats: stats,
    overallStats: { ...stats, starts: 4, wins: 2, winPct: 50, itmPct: 75 },
    poolHorses: [{
      id: "second",
      horseKey: "second",
      horseName: "Second Claim",
      track: "Laurel Park",
      raceNumber: 7,
      raceDate: "2026-12-27",
      claimingPrice: 15000,
      horseLink: "https://stayblz-app.com/h/ff_second",
      profilePath: "/h/ff_second",
    }],
    stayblz: {
      matched: true,
      userId: "todd",
      profileId: "todd",
      displayName: "Todd Pletcher",
      handle: null,
      profilePath: "/community/people/todd",
      messagePath: "/community/people/todd",
      chatStartPath: "/api/messages/people/todd/chat",
      canMessage: true,
    },
    updatedAt: "2026-12-25T00:00:00.000Z",
  });
  assert.equal(card?.trainer, "Todd A. Pletcher");
  assert.equal(card?.trackStats?.winPct, 33.3);
  assert.equal(card?.poolHorses[0]?.profilePath, "/h/ff_second");
  assert.equal(card?.stayblz?.chatStartPath, "/api/messages/people/todd/chat");
  assert.equal(parseStayblzMatch({ matched: false, canMessage: false })?.matched, false);
  assert.equal(parseTrainerStats(null), null);
});

test("claim request text includes the horse, race, tag, and Stayblz link", () => {
  const horse = claimHorseFromEntry({
    horseName: "Claim Target",
    track: "Laurel Park",
    raceNumber: "6",
    raceDate: "2026-12-27",
    postTime: "",
    postTimeLocal: "1:10 PM",
    postTimeZone: "ET",
    claimingPrice: 25000,
    claimingLabel: "CLAIM FOR $25,000",
    profilePath: "/h/ff_target",
  });
  const text = claimRequestText(horse, "Todd Pletcher");
  assert.match(text, /Hi Todd Pletcher/);
  assert.match(text, /Claim Target/);
  assert.match(text, /Laurel Park/);
  assert.match(text, /Race 6/);
  assert.match(text, /CLAIM FOR \$25,000/);
  assert.match(text, /https:\/\/stayblz-app.com\/h\/ff_target/);
});

test("track trainer parser keeps older rows and filters names", () => {
  const older = parseTrackTrainers({
    track: "Belmont Park",
    website: "https://www.nyra.com/belmont/",
    trainers: [{ name: "Jeremiah C Englehart", phone: null, email: null, website: null, contactOnFile: false }],
  }, "Belmont Park");
  assert.equal(older?.trainers[0]?.stayblzMatched, false);
  assert.equal(older?.trainers[0]?.trackStats, null);
  assert.equal(older?.stayblzActiveCount, 0);

  const ranked = parseTrackTrainers({
    track: "Laurel Park",
    stayblzActiveCount: 1,
    trainers: [
      {
        name: "Todd A. Pletcher",
        phone: null,
        email: null,
        website: null,
        contactOnFile: false,
        stayblzMatched: true,
        stayblzActive: true,
        messageable: true,
        trackStats: stats,
        stayblz: {
          matched: true,
          userId: "todd",
          profileId: "todd",
          displayName: "Todd Pletcher",
          profilePath: "/community/people/todd",
          messagePath: "/community/people/todd",
          chatStartPath: "/api/messages/people/todd/chat",
          canMessage: true,
        },
      },
      {
        name: "Jamie Ness",
        phone: "410-555-0100",
        email: null,
        website: null,
        contactOnFile: true,
        stayblzMatched: false,
        stayblzActive: false,
        messageable: false,
        trackStats: { ...stats, starts: 2, wins: 1, claimingStarts: 2 },
      },
    ],
  }, "Laurel Park");
  assert.equal(ranked?.stayblzActiveCount, 1);
  assert.equal(ranked?.trainers[0]?.name, "Todd A. Pletcher");
  assert.match(trainerStatLine(ranked?.trainers[1]?.trackStats), /2 starts/);
  assert.deepEqual(filterTrainers(ranked?.trainers ?? [], "ness").map((row) => row.name), ["Jamie Ness"]);
});
