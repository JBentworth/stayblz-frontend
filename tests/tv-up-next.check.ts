import assert from "node:assert/strict";
import { test } from "node:test";
import { STARTING_SOON_MS, upNextHeading } from "../src/tv/upNextHeading.ts";

// SB-087: /tv said "Starting soon" for NYRA Talking Horses at 8:20 AM MST when it was 2:04 AM MST.
const at = (iso: string) => Date.parse(iso);
const NYRA_START = "2026-12-27T15:20:00Z"; // Sun Dec 27, 8:20 AM MST (10:20 AM ET)

test("more than 6 hours before an 8:20 AM MST start is Later today, not Starting soon", () => {
  assert.equal(upNextHeading(NYRA_START, at("2026-12-27T09:04:00Z")), "Later today"); // 2:04 AM MST
});

test("just outside the one-hour window is not Starting soon", () => {
  assert.equal(upNextHeading(NYRA_START, at(NYRA_START) - STARTING_SOON_MS - 60_000), "Later today");
});

test("within 60 minutes of the start is Starting soon", () => {
  assert.equal(upNextHeading(NYRA_START, at(NYRA_START) - 30 * 60_000), "Starting soon");
  assert.equal(upNextHeading(NYRA_START, at(NYRA_START) - STARTING_SOON_MS), "Starting soon");
});

test("a late start still listed as next stays Starting soon", () => {
  assert.equal(upNextHeading(NYRA_START, at(NYRA_START) + 10 * 60_000), "Starting soon");
});

test("a start on the next Mountain day is Tomorrow", () => {
  // 10:00 PM MST Dec 27 -> 8:20 AM MST Dec 28
  assert.equal(upNextHeading("2026-12-28T15:20:00Z", at("2026-12-28T05:00:00Z")), "Tomorrow");
});

test("Mountain days decide today vs tomorrow, not UTC days", () => {
  // 11:30 PM MST Dec 27 is already Dec 28 in UTC; a 11:50 PM MST start is still later today.
  assert.equal(upNextHeading("2026-12-28T06:50:00Z", at("2026-12-28T06:30:00Z")), "Starting soon");
  // 9:00 PM MST Dec 27 -> 1:00 AM MST Dec 28 (3:00 AM ET Dec 28): next Mountain day.
  assert.equal(upNextHeading("2026-12-28T08:00:00Z", at("2026-12-28T04:00:00Z")), "Tomorrow");
});

test("a start two or more days out is Upcoming", () => {
  assert.equal(upNextHeading("2099-01-03T18:30:00Z", at("2026-12-27T09:04:00Z")), "Upcoming");
});

test("a missing or invalid start is Upcoming", () => {
  assert.equal(upNextHeading(null, Date.now()), "Upcoming");
  assert.equal(upNextHeading("not a date", Date.now()), "Upcoming");
});
