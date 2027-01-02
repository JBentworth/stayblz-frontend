import assert from "node:assert/strict";
import { test } from "node:test";
import { racingFreshnessLabel, updatedStampLabel } from "../src/components/UpdatedStamp.tsx";
import { claimStandoutsDayLabel, claimStandoutsSubtitle } from "../src/components/overview/claimStandoutsDay.ts";
import { meetingsLoadKey, showMeetingsLoading } from "../src/components/stayblz-data/stayblzDataLoad.ts";
import { savedRacingNote } from "../src/components/stayblz-data/formfavUi.tsx";
import { shellPromptDismissed, rememberShellPromptDismissed } from "../src/notifications/promptSlot.ts";

test("SB-113: meetings wait for features or the short fallback, then start once", () => {
  assert.equal(meetingsLoadKey("today", false, false, false), "");
  assert.equal(meetingsLoadKey("today", false, true, false), "meetings:today");
  assert.equal(showMeetingsLoading(false, false, false, true, false, false), true);
});

test("SB-117: freshness labels share Updated <time> MT from the data timestamp", () => {
  assert.equal(updatedStampLabel("2026-12-19T18:00:00Z"), "Updated 11:00 AM MT");
  assert.equal(racingFreshnessLabel({ savedAt: "2026-12-19T18:00:00Z" }), "Updated 11:00 AM MT");
  assert.equal(racingFreshnessLabel({ updatedAt: "2027-01-02T05:14:00Z" }), "Updated 10:14 PM MT");
  assert.equal(savedRacingNote({ saved: true, stale: false, savedAt: "2026-12-19T18:00:00Z" }), "Updated 11:00 AM MT");
});

test("SB-119: Claim Game panel names tomorrow or the race date when entries are not today", () => {
  assert.equal(claimStandoutsDayLabel([{ raceDate: "2027-01-02" }], "2027-01-02"), "today's");
  assert.equal(claimStandoutsDayLabel([{ raceDate: "2027-01-03" }], "2027-01-02"), "tomorrow's");
  assert.equal(claimStandoutsDayLabel([{ raceDate: "2027-01-05" }], "2027-01-02"), "Jan 5");
  assert.equal(claimStandoutsSubtitle([{ raceDate: "2027-01-03" }], "2027-01-02"), "Value standouts from tomorrow's claiming races");
});

test("SB-120: dismissing a shell prompt is remembered", () => {
  const store = new Map<string, string>();
  const previous = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
  });
  try {
    assert.equal(shellPromptDismissed(1_000), false);
    rememberShellPromptDismissed(1_000);
    assert.equal(shellPromptDismissed(1_000 + 60_000), true);
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previous });
  }
});
