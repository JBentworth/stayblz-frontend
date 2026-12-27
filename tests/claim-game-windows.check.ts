import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEntry } from "../src/claim-game/parse.ts";
import { enrichPicksFromApi, normalizeScoutRuleId } from "../src/claim-game/scoutRules.ts";
import {
  emptyTodayCopy,
  firstNonEmptyPickWindow,
  parseWeeklyPicks,
  readPickWindow,
  valueMeterFor,
  windowLabel,
  windowTabLabel,
} from "../src/claim-game/picks.ts";

const standout = {
  id: "rare-1",
  horseName: "Rare Standout Horse",
  relativeValueScore: 97,
  percentile: 97.4,
  topPercent: 3,
  valueTier: 5,
  valueTierLabel: "Rare Standout",
  valueTierPhrase: "Top 3% of this week's pool",
};

test("picks parser reads day windows and keeps older payloads working", () => {
  const parsed = parseWeeklyPicks(
    {
      window: "today",
      windowStart: "2026-12-25",
      windowEnd: "2026-12-25",
      weekStart: "2026-12-25",
      weekEnd: "2026-12-31",
      windowDays: 7,
      poolSize: 186,
      windowPoolSize: 24,
      evaluatedDates: ["2026-12-25"],
      nextActiveRacingDate: null,
      todayPickCount: 8,
      tomorrowPickCount: 12,
      weekPickCount: 20,
      windows: {
        today: { start: "2026-12-25", end: "2026-12-25", pickCount: 8, poolSize: 24, dates: ["2026-12-25"] },
        tomorrow: { start: "2026-12-26", end: "2026-12-26", pickCount: 12, poolSize: 31, dates: ["2026-12-26"] },
        week: { start: "2026-12-25", end: "2026-12-31", pickCount: 20, poolSize: 186, dates: ["2026-12-25", "2026-12-26"] },
      },
      picks: [standout],
    },
    parseEntry,
  );
  assert.ok(parsed);
  assert.equal(parsed!.windowsSupported, true);
  assert.equal(parsed!.window, "today");
  assert.equal(parsed!.todayPickCount, 8);
  assert.equal(parsed!.tomorrowPickCount, 12);
  assert.equal(parsed!.weekPickCount, 20);
  assert.equal(parsed!.poolSize, 186);
  assert.equal(parsed!.windowDays, 7);
  assert.equal(windowTabLabel("today", parsed), "Today (8)");
  assert.equal(windowTabLabel("tomorrow", parsed), "Tomorrow (12)");
  assert.equal(windowTabLabel("week", parsed), "This Week (20)");
  assert.equal(windowLabel(parsed), "Dec 25");
  assert.equal(parsed!.picks[0]?.valueTier, 5);
  assert.equal(parsed!.picks[0]?.valueTierLabel, "Rare Standout");

  const legacy = parseWeeklyPicks(
    { picks: [{ id: "legacy-1", horseName: "Legacy Horse" }], weekStart: "2026-12-25", weekEnd: "2026-12-31" },
    parseEntry,
  );
  assert.ok(legacy);
  assert.equal(legacy!.windowsSupported, false);
  assert.equal(legacy!.todayPickCount, null);
  assert.equal(legacy!.picks[0]?.valueTier, null);
  assert.equal(windowTabLabel("today", legacy), "Today");
});

test("empty today copy names the next racing day", () => {
  assert.equal(emptyTodayCopy("2026-12-26"), "No claiming picks running today — next active racing day is Dec 26");
  assert.equal(emptyTodayCopy(null), "No claiming picks running today");
  assert.equal(readPickWindow("this-week"), "week");
  assert.equal(readPickWindow("tomorrow"), "tomorrow");
  assert.equal(readPickWindow(""), "");
});

test("value meter reads all five tiers and stays off when fields are omitted", () => {
  const tiers = [
    { valueTier: 5, valueTierLabel: "Rare Standout", valueTierPhrase: "Top 3% of this week's pool", relativeValueScore: 97 },
    { valueTier: 4, valueTierLabel: "Strong Value", valueTierPhrase: "Top 12% of this week's pool", relativeValueScore: 88 },
    { valueTier: 3, valueTierLabel: "Solid Value", valueTierPhrase: "Top 28% of this week's pool", relativeValueScore: 72 },
    { valueTier: 2, valueTierLabel: "Playable", valueTierPhrase: "Top 51% of this week's pool", relativeValueScore: 49 },
    { valueTier: 1, valueTierLabel: "Watchlist", valueTierPhrase: "Top 80% of this 14-day pool", relativeValueScore: 20 },
  ] as const;
  for (const row of tiers) {
    const entry = parseEntry({ id: `tier-${row.valueTier}`, horseName: `Tier ${row.valueTier}`, ...row });
    assert.ok(entry);
    const meter = valueMeterFor(entry!);
    assert.ok(meter);
    assert.equal(meter!.tier, row.valueTier);
    assert.equal(meter!.label, row.valueTierLabel);
    assert.equal(meter!.line, `${row.relativeValueScore} / 100`);
    assert.equal(meter!.score, row.relativeValueScore);
    assert.equal(meter!.label, row.valueTierLabel);
  }
  const bare = parseEntry({ id: "bare-1", horseName: "Bare Horse" });
  assert.equal(valueMeterFor(bare!), null);
});

test("firstNonEmptyPickWindow picks Today then Tomorrow then This Week when current window is empty", () => {
  const emptyTomorrowWithToday = parseWeeklyPicks(
    {
      window: "tomorrow",
      todayPickCount: 1,
      tomorrowPickCount: 0,
      weekPickCount: 8,
      picks: [],
    },
    parseEntry,
  );
  assert.equal(firstNonEmptyPickWindow("tomorrow", emptyTomorrowWithToday), "today");

  const emptyTomorrowWeekOnly = parseWeeklyPicks(
    {
      window: "tomorrow",
      todayPickCount: 0,
      tomorrowPickCount: 0,
      weekPickCount: 8,
      picks: [],
    },
    parseEntry,
  );
  assert.equal(firstNonEmptyPickWindow("tomorrow", emptyTomorrowWeekOnly), "week");

  const nonEmptyTomorrow = parseWeeklyPicks(
    {
      window: "tomorrow",
      todayPickCount: 1,
      tomorrowPickCount: 3,
      weekPickCount: 8,
      picks: [standout],
    },
    parseEntry,
  );
  assert.equal(firstNonEmptyPickWindow("tomorrow", nonEmptyTomorrow), null);
});

test("parseWeeklyPicks and enrichPicksFromApi read object-shaped mostRestrictiveRule on empty picks", () => {
  const parsed = parseWeeklyPicks(
    {
      window: "tomorrow",
      todayPickCount: 1,
      tomorrowPickCount: 0,
      weekPickCount: 8,
      picks: [],
      nearMisses: [],
      rulesSummary: {
        mostRestrictiveRule: {
          key: "blackType",
          label: "Own black-type only",
          blockedCount: 12,
          suggestion: "Relaxing 'Own black-type only' opens up more picks.",
        },
      },
    },
    parseEntry,
  );
  assert.ok(parsed);
  assert.equal(parsed!.mostRestrictiveRule, "blackType");
  assert.equal(parsed!.mostRestrictiveLabel, "Own black-type only");
  assert.equal(normalizeScoutRuleId("allowedSexes"), "sex");
  assert.equal(normalizeScoutRuleId("maxClaimPrice"), "maxClaimTag");

  const board = enrichPicksFromApi(
    parsed!.picks,
    { sexes: ["horse_colt", "mare_filly"], blackType: "own_only", maxStarts: null, maxClaimTag: null, maxAge: null },
    { mostRestrictiveRule: parsed!.mostRestrictiveRule, mostRestrictiveLabel: parsed!.mostRestrictiveLabel },
    [],
    20,
    [],
  );
  assert.equal(board.mostRestrictiveRule, "blackType");
  assert.equal(board.mostRestrictiveLabel, "Own black-type only");
});
