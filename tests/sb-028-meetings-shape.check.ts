import assert from "node:assert/strict";
import test from "node:test";
import { normalizeMeetingsPayload } from "../src/components/stayblz-data/normalizeMeetings.ts";
import { meetingHasRaces, raceRowMeta } from "../src/components/stayblz-data/meetingSearch.ts";
import { usDistance } from "../src/components/stayblz-data/usDistance.ts";
import { matchLiveBroadcast } from "../src/tv/liveMatch.ts";

test("SB-028: a meetings payload with missing races, null rows, and odd field types still renders", () => {
  const payload = normalizeMeetingsPayload({
    from: "2027-01-01",
    to: "2027-01-01",
    partial: false,
    meetings: [
      null,
      {
        date: "2027-01-01",
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Parx Racing",
        slug: "parx-racing",
        country: "us",
        races: [
          null,
          {
            number: 1,
            name: "Claiming",
            distance: 1200,
            raceClass: 3,
            startTime: "2027-01-01T18:00:00Z",
            runners: 8,
          },
        ],
      },
      {
        date: "2027-01-01",
        track: 12,
        slug: "gulfstream-park",
        country: 1,
        races: null,
      },
    ],
  });

  assert.equal(payload.meetings.length, 2);
  assert.equal(meetingHasRaces(payload.meetings[0]!), true);
  assert.equal(payload.meetings[0]!.races.length, 1);
  assert.equal(payload.meetings[0]!.races[0]!.distance, "1200");
  assert.equal(payload.meetings[0]!.races[0]!.raceClass, "3");
  assert.equal(meetingHasRaces(payload.meetings[1]!), false);
  assert.equal(payload.meetings[1]!.track, "12");
  assert.equal(payload.meetings[1]!.country, "1");
  assert.deepEqual(payload.meetings[1]!.races, []);
});

test("SB-028: meetings that are not a list become an empty list", () => {
  const payload = normalizeMeetingsPayload({ from: "2027-01-01", meetings: { a: {} } });
  assert.deepEqual(payload.meetings, []);
  assert.equal(meetingHasRaces({ races: undefined } as never), false);
});

test("SB-028: race row helpers accept non-string class and distance", () => {
  assert.equal(typeof usDistance(1200 as never), "string");
  assert.equal(usDistance(1200 as never).length > 0, true);
  assert.equal(
    raceRowMeta(
      { name: "Claiming", raceClass: 3 as never } as never,
      { clock: "1:00 PM", distance: "6f", surface: "Dirt" },
    ),
    "1:00 PM · 6f · Dirt",
  );
  assert.equal(matchLiveBroadcast(12 as never, []), null);
});
