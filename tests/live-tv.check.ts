import assert from "node:assert/strict";
import { test } from "node:test";
import {
  broadcastsFromStatus,
  canonicalTrack,
  liveTvHref,
  matchLiveBroadcast,
  defaultRaceNumber,
  pickLiveSource,
  pickTodayMeeting,
  splitTrackLabel,
  trackLabelMatches,
  tracksMatch,
} from "../src/tv/liveMatch.ts";
import { offeredPlans, TV_PASS_REQUIRED } from "../src/tv/tvAccess.ts";
import { isYoutubePlaceholderSize } from "../src/components/tv/youtubeThumb.ts";

test("Los Alamitos variants match, without matching a different track", () => {
  assert.equal(canonicalTrack("Los Alamitos Race Course"), "los alamitos");
  assert.equal(canonicalTrack("Los Alamitos QH"), "los alamitos");
  assert.equal(tracksMatch("Los Alamitos", "Los Alamitos Race Course"), true);
  assert.equal(tracksMatch("Los Alamitos", "Los Alamitos QH"), true);
  assert.equal(tracksMatch("los alamitos", "LOS ALAMITOS"), true);
  assert.equal(tracksMatch("Los Alamitos", "Alamitos Bay"), false);
  assert.equal(tracksMatch("Los Al", "Los Alamitos"), false);
  assert.equal(tracksMatch("Park", "Belmont Park"), false);
});

test("generic park and club suffixes match, distinctive names do not", () => {
  assert.equal(tracksMatch("Santa Anita", "Santa Anita Park"), true);
  assert.equal(tracksMatch("Del Mar", "Del Mar Thoroughbred Club"), true);
  assert.equal(tracksMatch("Woodbine", "Woodbine Mohawk Park"), false);
  assert.equal(tracksMatch("Gulfstream", "Gulfstream Park"), true);
  assert.equal(tracksMatch("Red Shores", "Red Shores (Charlottetown)"), true);
  assert.equal(tracksMatch("", "Del Mar"), false);
});

test("status live rows become broadcasts and match a meeting track", () => {
  const broadcasts = broadcastsFromStatus({
    state: "live",
    featured: false,
    live: [
      { channelId: "UCalamitos", channelName: "Los Alamitos Race Course", track: "Los Alamitos", title: "Race 4", videoId: "LIVEvideo01" },
      { channelName: "No id" },
    ],
  });
  assert.equal(broadcasts.length, 1);
  assert.equal(matchLiveBroadcast("Los Alamitos QH", broadcasts)?.id, "UCalamitos");
  assert.equal(matchLiveBroadcast("Del Mar", broadcasts), null);
  assert.match(liveTvHref(broadcasts[0]!), /\/tv\?/);
  assert.match(liveTvHref(broadcasts[0]!), /stream=UCalamitos/);
  assert.match(liveTvHref(broadcasts[0]!), /track=Los(\+|%20)Alamitos/);
});

test("a featured Stayblz TV broadcast does not badge every race track", () => {
  const broadcasts = broadcastsFromStatus({ state: "live", featured: true, title: "Saturday card", live: [] });
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0]?.id, "featured");
  assert.equal(matchLiveBroadcast("Del Mar", broadcasts), null);
});

test("today's card defaults to the current or next race by post time", () => {
  const races = [
    { number: 1, startTime: "2026-12-20T18:00:00.000Z" },
    { number: 2, startTime: "2026-12-20T18:30:00.000Z" },
    { number: 3, startTime: "2026-12-20T19:00:00.000Z" },
  ];
  assert.equal(defaultRaceNumber(races as never, Date.parse("2026-12-20T18:10:00.000Z")), 1);
  assert.equal(defaultRaceNumber(races as never, Date.parse("2026-12-20T18:25:00.000Z")), 2);
  assert.equal(defaultRaceNumber(races as never, Date.parse("2026-12-20T20:00:00.000Z")), 3);
});

test("YouTube's 120×90 missing frame is treated as a placeholder", () => {
  assert.equal(isYoutubePlaceholderSize(120, 90), true);
  assert.equal(isYoutubePlaceholderSize(480, 360), false);
  assert.equal(isYoutubePlaceholderSize(1280, 720), false);
  assert.equal(isYoutubePlaceholderSize(1, 1), false);
});

test("combined live-channel labels split on multi-track separators", () => {
  assert.deepEqual(splitTrackLabel("Aqueduct · Belmont · Saratoga"), ["Aqueduct", "Belmont", "Saratoga"]);
  assert.deepEqual(splitTrackLabel("Woodbine · Mohawk"), ["Woodbine", "Mohawk"]);
  assert.deepEqual(splitTrackLabel("Aqueduct, Belmont / Saratoga | Finger Lakes"), ["Aqueduct", "Belmont", "Saratoga", "Finger Lakes"]);
  assert.deepEqual(splitTrackLabel("Los Alamitos"), ["Los Alamitos"]);
});

test("combined NYRA and Woodbine labels match today's meetings", () => {
  assert.equal(trackLabelMatches("Aqueduct · Belmont · Saratoga", "Belmont Park"), true);
  assert.equal(trackLabelMatches("Aqueduct · Belmont · Saratoga", "Aqueduct"), true);
  assert.equal(trackLabelMatches("Aqueduct · Belmont · Saratoga", "Saratoga"), true);
  assert.equal(trackLabelMatches("Aqueduct · Belmont · Saratoga", "Del Mar"), false);
  assert.equal(trackLabelMatches("Woodbine · Mohawk", "Woodbine"), true);
  assert.equal(trackLabelMatches("Woodbine · Mohawk", "Woodbine Mohawk Park"), true);
  assert.equal(trackLabelMatches("Woodbine", "Woodbine Mohawk Park"), false);
  assert.equal(tracksMatch("Woodbine", "Woodbine Mohawk Park"), false);
});

test("today's card re-picks when the live label switches between Santa Anita and NYRA", () => {
  const meetings = [
    { track: "Santa Anita", slug: "santa-anita", races: [{}, {}] },
    { track: "Aqueduct", slug: "aqueduct", races: [{}] },
    { track: "Belmont Park", slug: "belmont-park", races: [{}, {}, {}] },
  ];
  assert.equal(pickTodayMeeting(meetings, "Santa Anita", "Santa Anita Live")?.track, "Santa Anita");
  assert.equal(pickTodayMeeting(meetings, "Aqueduct · Belmont · Saratoga", "Talking Horses")?.track, "Belmont Park");
  assert.equal(pickTodayMeeting(meetings, "Santa Anita", "Santa Anita Live")?.track, "Santa Anita");
});

test("today's card prefers a track named in the broadcast title, otherwise the fullest card", () => {
  const meetings = [
    { track: "Aqueduct", slug: "aqueduct", races: [{}, {}, {}] },
    { track: "Belmont Park", slug: "belmont-park", races: [{}, {}, {}, {}, {}] },
    { track: "Saratoga", slug: "saratoga", races: [{}, {}] },
  ];
  assert.equal(pickTodayMeeting(meetings, "Aqueduct · Belmont · Saratoga")?.track, "Belmont Park");
  assert.equal(pickTodayMeeting(meetings, "Aqueduct · Belmont · Saratoga", "Talking Horses - Saturday December 26, 2026")?.track, "Belmont Park");
  assert.equal(pickTodayMeeting(meetings, "Aqueduct · Belmont · Saratoga", "Live from Aqueduct")?.track, "Aqueduct");
  const woodbine = [
    { track: "Woodbine", slug: "woodbine", races: [{}, {}, {}, {}] },
    { track: "Woodbine Mohawk Park", slug: "woodbine-mohawk-park", races: [{}, {}] },
  ];
  assert.equal(pickTodayMeeting(woodbine, "Woodbine · Mohawk")?.track, "Woodbine");
  assert.equal(pickTodayMeeting(woodbine, "Woodbine · Mohawk", "Mohawk harness card")?.track, "Woodbine Mohawk Park");
});

test("a combined live label still badges a covered meeting track", () => {
  const broadcasts = broadcastsFromStatus({
    state: "live",
    featured: false,
    live: [{ channelId: "UCnyra", channelName: "NYRA", track: "Aqueduct · Belmont · Saratoga", title: "Talking Horses", videoId: "NYRAlive001" }],
  });
  assert.equal(matchLiveBroadcast("Belmont Park", broadcasts)?.id, "UCnyra");
  assert.equal(matchLiveBroadcast("Aqueduct", broadcasts)?.id, "UCnyra");
  assert.equal(matchLiveBroadcast("Del Mar", broadcasts), null);
});

test("Stayblz TV is free and the TV Pass is hidden from offered plans", () => {
  assert.equal(TV_PASS_REQUIRED, false);
  const catalog = [
    { kind: "plan", family: "tv", features: ["tv.watch"], name: "STAYBLZ TV Pass" },
    { kind: "plan", family: "stallions", features: ["stallions.list"], name: "Stallion Showcase" },
    { kind: "product", family: "marketplace", features: [], name: "Featured listing" },
  ];
  assert.deepEqual(offeredPlans(catalog).map((item) => item.name), ["Stallion Showcase"]);
});

test("TV query params pick the named live source", () => {
  const sources = [
    { id: "featured", track: null, name: "Stayblz TV" },
    { id: "UCalamitos", track: "Los Alamitos", name: "Los Alamitos Race Course", videoId: "LIVEvideo01" },
    { id: "UCdelmar", track: "Del Mar", name: "Del Mar", videoId: "DMlive00001" },
  ];
  assert.equal(pickLiveSource(sources, { live: "UCdelmar" })?.id, "UCdelmar");
  assert.equal(pickLiveSource(sources, { stream: "LIVEvideo01" })?.id, "UCalamitos");
  assert.equal(pickLiveSource(sources, { track: "Los Alamitos Race Course" })?.id, "UCalamitos");
  assert.equal(pickLiveSource(sources, { track: "Unknown Downs" })?.id, "featured");
  const nyra = [
    { id: "featured", track: null, name: "Stayblz TV" },
    { id: "UCnyra", track: "Aqueduct · Belmont · Saratoga", name: "NYRA", videoId: "NYRAlive001" },
  ];
  assert.equal(pickLiveSource(nyra, { track: "Belmont Park" })?.id, "UCnyra");
});
