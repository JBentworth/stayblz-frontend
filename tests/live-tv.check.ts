import assert from "node:assert/strict";
import { test } from "node:test";
import {
  broadcastsFromStatus,
  canonicalTrack,
  liveTvHref,
  matchLiveBroadcast,
  defaultRaceNumber,
  pickLiveSource,
  trackLabelParts,
  tracksMatch,
} from "../src/tv/liveMatch.ts";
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

test("a multi-track live label matches any listed track after the same normalization", () => {
  const nyra = "Aqueduct · Belmont · Saratoga";
  assert.deepEqual(trackLabelParts(nyra), ["Aqueduct", "Belmont", "Saratoga"]);
  assert.deepEqual(trackLabelParts("Aqueduct / Belmont / Saratoga"), ["Aqueduct", "Belmont", "Saratoga"]);
  assert.deepEqual(trackLabelParts("Aqueduct, Belmont, and Saratoga"), ["Aqueduct", "Belmont", "Saratoga"]);
  assert.equal(tracksMatch(nyra, "Belmont Park"), true);
  assert.equal(tracksMatch(nyra, "Aqueduct"), true);
  assert.equal(tracksMatch(nyra, "Saratoga Race Course"), true);
  assert.equal(tracksMatch("Belmont Park", nyra), true);
  assert.equal(tracksMatch(nyra, "Los Alamitos"), false);
  assert.equal(tracksMatch("Los Alamitos Race Course", "Los Alamitos"), true);
  assert.equal(tracksMatch("Woodbine", "Woodbine Mohawk Park"), false);
  const broadcasts = broadcastsFromStatus({
    state: "live",
    featured: false,
    live: [{ channelId: "UCnyra", channelName: "America's Day at the Races", track: nyra, title: "Live", videoId: "NYRAlive001" }],
  });
  assert.equal(matchLiveBroadcast("Belmont Park", broadcasts)?.id, "UCnyra");
  assert.equal(matchLiveBroadcast("Aqueduct", broadcasts)?.id, "UCnyra");
  assert.equal(pickLiveSource(
    [{ id: "featured", track: null, name: "Stayblz TV" }, { id: "UCnyra", track: nyra, name: "America's Day at the Races" }],
    { track: "Belmont Park" },
  )?.id, "UCnyra");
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
});
