import assert from "node:assert/strict";
import test from "node:test";
import {
  STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
  STAYBLZ_DATA_FEATURE_WAIT_MS,
  STAYBLZ_DATA_LIST_TIMEOUT_MS,
  STAYBLZ_DATA_MEETINGS_TIMEOUT_MS,
  STAYBLZ_DATA_SLOW_RETRY_MS,
  STAYBLZ_DATA_STATUS_TIMEOUT_MS,
  buildDefaultMeetingsPrefetchPath,
  meetingsLoadKey,
  showMeetingsLoading,
} from "../src/components/stayblz-data/stayblzDataLoad.ts";

test("SB-093: Stayblz Data timeouts are unified and strictly bounded below 40s", () => {
  assert.equal(STAYBLZ_DATA_STATUS_TIMEOUT_MS, 8_000);
  assert.equal(STAYBLZ_DATA_FEATURE_WAIT_MS, 2_500);
  assert.equal(STAYBLZ_DATA_SLOW_RETRY_MS, 6_000);
  assert.equal(STAYBLZ_DATA_LIST_TIMEOUT_MS, 15_000);
  assert.equal(STAYBLZ_DATA_DETAIL_TIMEOUT_MS, 15_000);
  assert.equal(STAYBLZ_DATA_MEETINGS_TIMEOUT_MS, 20_000);
  assert.ok(STAYBLZ_DATA_SLOW_RETRY_MS < STAYBLZ_DATA_MEETINGS_TIMEOUT_MS);
  assert.ok(STAYBLZ_DATA_MEETINGS_TIMEOUT_MS < 40_000);
});

test("SB-093: meetingsLoadKey defers during startup restore, then unlocks without waiting on features", () => {
  assert.equal(meetingsLoadKey("q1", true, true, false), "");
  assert.equal(meetingsLoadKey("q1", true, true, true), "");
  assert.equal(meetingsLoadKey("q1", false, false, false), "meetings:q1");
  assert.equal(meetingsLoadKey("q1", false, true, false), "meetings:q1");
  assert.equal(meetingsLoadKey("q1", false, false, true), "meetings:q1");
});

test("SB-093: showMeetingsLoading prevents error flash during restore and pre-effect frame", () => {
  // Restoring auth session
  assert.equal(showMeetingsLoading(true, false, false, false, false, false), true);
  // Bounded feature gate wait
  assert.equal(showMeetingsLoading(false, false, false, false, false, false), true);
  // Transition frame after unlock before useTimedLoad sets loading=true
  assert.equal(showMeetingsLoading(false, true, false, false, false, false), true);
  // Active load
  assert.equal(showMeetingsLoading(false, true, false, true, false, false), true);
  // Real error stops loading state so Retry error box renders
  assert.equal(showMeetingsLoading(false, true, false, false, false, true), false);
  // Loaded data always renders even during background refresh
  assert.equal(showMeetingsLoading(false, true, false, true, true, false), false);
  assert.equal(showMeetingsLoading(true, false, false, false, true, false), false);
});

test("SB-093: buildDefaultMeetingsPrefetchPath matches default 7-day and entriesAhead 29-day windows", () => {
  const normal = new URL(buildDefaultMeetingsPrefetchPath("2026-12-27", false), "http://stayblz.local");
  assert.equal(normal.pathname, "/api/stayblz-data/formfav/meetings");
  assert.equal(normal.searchParams.get("from"), "2026-12-27");
  assert.equal(normal.searchParams.get("to"), "2027-01-02");
  assert.equal(normal.searchParams.get("race_codes"), "gallops,harness,greyhounds");
  assert.equal(normal.searchParams.get("timezones"), "America/New_York,America/Los_Angeles");
  assert.equal(normal.searchParams.get("countries"), "us,ca");

  const ahead = new URL(buildDefaultMeetingsPrefetchPath("2026-12-27", true), "http://stayblz.local");
  assert.equal(ahead.searchParams.get("from"), "2026-12-27");
  assert.equal(ahead.searchParams.get("to"), "2027-01-24");
});
