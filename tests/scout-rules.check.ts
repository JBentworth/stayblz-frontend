import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEntry } from "../src/claim-game/parse.ts";
import { parseWeeklyPicks } from "../src/claim-game/picks.ts";
import {
  DEFAULT_SCOUT_RULES,
  applyScoutRules,
  careerStartsOf,
  enrichPicksFromApi,
  loosenRule,
  normalizeScoutRules,
  rulesBody,
  rulesQuery,
  rulesSummaryChips,
  scoutRulesActive,
  type ScoutRules,
  type SexRule,
} from "../src/claim-game/scoutRules.ts";

function entry(partial: Record<string, unknown>) {
  const parsed = parseEntry({ id: String(partial.id ?? partial.horseName), horseName: "Runner", claimingPrice: 25000, ...partial });
  assert.ok(parsed);
  return parsed!;
}

test("career starts read from a record line", () => {
  const horse = entry({ recordLine: "11 sts: 3-5-3" });
  assert.equal(horse.careerStarts, 11);
  assert.equal(careerStartsOf(horse), 11);
  assert.equal(entry({ careerStarts: 4, recordLine: "" }).careerStarts, 4);
});

test("excluding geldings and black-type only keep exact matches in the main list", () => {
  const pool = [
    entry({ id: "a", sex: "colt", ownBlackType: true, valueScore: 90, claimingPrice: 20000, age: 3, recordLine: "4 sts: 1-1-0" }),
    entry({ id: "b", sex: "gelding", ownBlackType: true, valueScore: 95, claimingPrice: 20000, age: 4, recordLine: "6 sts: 2-1-1" }),
    entry({ id: "c", sex: "filly", ownBlackType: false, damBlackType: true, valueScore: 80, claimingPrice: 18000, age: 3, recordLine: "8 sts: 1-0-2" }),
    entry({ id: "d", sex: "mare", ownBlackType: false, damBlackType: false, valueScore: 70, claimingPrice: 22000, age: 5, recordLine: "14 sts: 3-2-2" }),
  ];
  const rules: ScoutRules = {
    sexes: ["horse_colt", "mare_filly"],
    blackType: "own_only",
    maxStarts: 10,
    maxClaimTag: null,
    maxAge: null,
  };
  assert.equal(scoutRulesActive(rules), true);
  assert.deepEqual(rulesSummaryChips(rules), ["No geldings", "Own black-type", "≤ 10 starts"]);
  const board = applyScoutRules(pool, rules, 4);
  assert.equal(board.exactCount, 1);
  assert.equal(board.picks[0]?.id, "a");
  assert.equal(board.picks[0]?.matchType, "exact");
  assert.equal(board.picks.length, 1);
  assert.ok(board.closestCount >= 1);
  assert.equal(board.nearMisses.some((pick) => pick.id === "b"), true);
  assert.equal(board.picks.some((pick) => pick.missedRules.includes("Gelding") || pick.sex === "gelding"), false);
  assert.ok(board.picks.every((pick) => pick.sex !== "gelding"));
  assert.equal(board.hint, "1 match your rules");
  assert.doesNotMatch(board.hint, /closest match/);
  assert.ok(board.mostRestrictiveLabel);
});

test("no geldings keeps every gelding off the board and leaves a short list", () => {
  const pool = [
    entry({ id: "a", sex: "colt", ownBlackType: true, valueScore: 90, claimingPrice: 20000, age: 3, recordLine: "4 sts: 1-1-0" }),
    entry({ id: "b", sex: "gelding", ownBlackType: true, valueScore: 99, claimingPrice: 20000, age: 4, recordLine: "6 sts: 2-1-1" }),
    entry({ id: "c", sex: "filly", ownBlackType: true, valueScore: 80, claimingPrice: 18000, age: 3, recordLine: "8 sts: 1-0-2" }),
  ];
  const rules: ScoutRules = { ...DEFAULT_SCOUT_RULES, sexes: ["horse_colt", "mare_filly"] };
  const board = applyScoutRules(pool, rules, 20);
  assert.deepEqual(board.picks.map((pick) => pick.id), ["a", "c"]);
  assert.equal(board.exactCount, 2);
  assert.equal(board.closestCount, 1);
  assert.equal(board.nearMisses[0]?.id, "b");
  assert.equal(board.hint, "2 match your rules");
});

test("loosening own black-type only steps down to own or dam", () => {
  const rules: ScoutRules = { ...DEFAULT_SCOUT_RULES, blackType: "own_only", sexes: DEFAULT_SCOUT_RULES.sexes.slice() };
  const next = loosenRule(rules, "blackType");
  assert.equal(next.blackType, "own_or_dam");
  assert.equal(loosenRule(next, "blackType").blackType, "any");
});

test("preferences payloads and query params normalize cleanly", () => {
  const rules = normalizeScoutRules({
    preferences: { sexes: ["horse_colt", "mare_filly"], black_type: "own_or_dam", max_starts: 10, max_claim_tag: 25000, max_age: 6 },
  });
  assert.deepEqual(rules.sexes, ["horse_colt", "mare_filly"]);
  assert.equal(rules.blackType, "own_or_dam");
  assert.equal(rules.maxStarts, 10);
  assert.equal(rules.maxClaimTag, 25000);
  assert.equal(rules.maxAge, 6);
  assert.match(rulesQuery(rules, 20), /allowedSexes=colt_horse%2Cfilly_mare/);
  assert.match(rulesQuery(rules, 20), /blackType=own_or_dam/);
  assert.match(rulesQuery(rules, 20), /maxStarts=10/);
  assert.match(rulesQuery(rules, 20), /maxClaimPrice=25000/);
  assert.equal(scoutRulesActive(DEFAULT_SCOUT_RULES), false);
  assert.equal(rulesQuery(DEFAULT_SCOUT_RULES, 20), "limit=20");
});

const BACKEND_SEXES = ["colt_horse", "filly_mare", "gelding"] as const;

/** Mimic PUT /api/claim-game/preferences: only backend field names and tokens are stored. */
function saveLikeBackend(body: Record<string, unknown>) {
  const allowedRaw = body.allowedSexes ?? body.allowed_sexes;
  let allowedSexes = [...BACKEND_SEXES];
  if (allowedRaw !== undefined) {
    assert.equal(Array.isArray(allowedRaw), true);
    const next = [...new Set((allowedRaw as unknown[]).filter((item) => BACKEND_SEXES.includes(item as (typeof BACKEND_SEXES)[number])))];
    assert.ok(next.length);
    allowedSexes = BACKEND_SEXES.filter((sex) => next.includes(sex));
  }
  return {
    rules: {
      allowedSexes,
      blackType: body.blackType ?? "any",
      maxStarts: body.maxStarts ?? null,
      maxAge: body.maxAge ?? null,
      minClaimPrice: null,
      maxClaimPrice: body.maxClaimPrice ?? body.max_claim_price ?? null,
      minPicks: 10,
    },
    defaults: {
      allowedSexes: [...BACKEND_SEXES],
      blackType: "any",
      maxStarts: null,
      maxAge: null,
      minClaimPrice: null,
      maxClaimPrice: null,
      minPicks: 10,
    },
    saved: true,
  };
}

function rulesWithSexes(sexes: SexRule[], extra: Partial<ScoutRules> = {}): ScoutRules {
  return { ...DEFAULT_SCOUT_RULES, sexes: sexes.slice(), ...extra };
}

const SEX_CASES: { name: string; sexes: SexRule[]; backend: string[]; chips: string[] }[] = [
  { name: "all three", sexes: ["horse_colt", "mare_filly", "gelding"], backend: ["colt_horse", "filly_mare", "gelding"], chips: [] },
  { name: "no geldings", sexes: ["horse_colt", "mare_filly"], backend: ["colt_horse", "filly_mare"], chips: ["No geldings"] },
  { name: "geldings only", sexes: ["gelding"], backend: ["gelding"], chips: ["Geldings"] },
  { name: "horses and colts only", sexes: ["horse_colt"], backend: ["colt_horse"], chips: ["Horses & Colts"] },
  { name: "mares and fillies only", sexes: ["mare_filly"], backend: ["filly_mare"], chips: ["Mares & Fillies"] },
];

for (const row of SEX_CASES) {
  test(`sex round trip through save body and server response: ${row.name}`, () => {
    const local = rulesWithSexes(row.sexes);
    const body = rulesBody(local);
    assert.deepEqual(body.allowedSexes, row.backend);
    assert.deepEqual(body.sexes, row.sexes);
    const saved = saveLikeBackend(body);
    assert.deepEqual(saved.rules.allowedSexes, row.backend);
    const fromServer = normalizeScoutRules(saved);
    assert.deepEqual(fromServer.sexes, row.sexes);
    assert.deepEqual(rulesSummaryChips(fromServer), row.chips);
    const fromGet = normalizeScoutRules({ rules: saved.rules, defaults: saved.defaults });
    assert.deepEqual(fromGet.sexes, row.sexes);
    if (row.sexes.length < 3) {
      assert.match(rulesQuery(local, 20), new RegExp(`allowedSexes=${row.backend.join("%2C")}`));
    } else {
      assert.equal(rulesQuery(local, 20), "limit=20");
    }
  });
}

test("localStorage shapes restore the saved sex rule", () => {
  const fresh = normalizeScoutRules({
    sexes: ["horse_colt", "mare_filly"],
    blackType: "any",
    maxStarts: null,
    maxClaimTag: 25000,
    maxAge: null,
  });
  assert.deepEqual(fresh.sexes, ["horse_colt", "mare_filly"]);
  assert.equal(fresh.maxClaimTag, 25000);
  assert.deepEqual(rulesSummaryChips(fresh), ["No geldings", "≤ $25k"]);

  const oldShape = normalizeScoutRules({
    sexes: ["horse_colt", "mare_filly"],
    blackType: "own_or_dam",
    maxStarts: 10,
    maxClaimTag: 15000,
    maxAge: 6,
  });
  assert.deepEqual(oldShape.sexes, ["horse_colt", "mare_filly"]);
  assert.equal(oldShape.blackType, "own_or_dam");
  assert.equal(oldShape.maxStarts, 10);
  assert.equal(oldShape.maxClaimTag, 15000);
  assert.equal(oldShape.maxAge, 6);

  const previousWrite = normalizeScoutRules({
    sexes: ["horse_colt", "mare_filly"],
    allowedSexes: ["colt_horse", "filly_mare"],
    blackType: "any",
    maxStarts: null,
    maxClaimTag: null,
    maxClaimPrice: 50000,
    maxAge: null,
  });
  assert.deepEqual(previousWrite.sexes, ["horse_colt", "mare_filly"]);
  assert.equal(previousWrite.maxClaimTag, 50000);
});

test("backend sex tokens and spaced labels map onto local sex buckets", () => {
  assert.deepEqual(normalizeScoutRules({ rules: { allowedSexes: ["colt_horse", "filly_mare", "gelding"] } }).sexes, [
    "horse_colt",
    "mare_filly",
    "gelding",
  ]);
  assert.deepEqual(normalizeScoutRules({ allowed_sexes: ["colt horse", "filly mare"] }).sexes, ["horse_colt", "mare_filly"]);
  assert.deepEqual(normalizeScoutRules({ sexes: ["horse_colt", "mare_filly"] }).sexes, ["horse_colt", "mare_filly"]);
});

test("max claiming tag round trips as maxClaimPrice", () => {
  const local = rulesWithSexes(["horse_colt", "mare_filly", "gelding"], { maxClaimTag: 25000 });
  const body = rulesBody(local);
  assert.equal(body.maxClaimPrice, 25000);
  assert.equal(body.maxClaimTag, 25000);
  const saved = saveLikeBackend(body);
  assert.equal(saved.rules.maxClaimPrice, 25000);
  const fromServer = normalizeScoutRules(saved);
  assert.equal(fromServer.maxClaimTag, 25000);
  assert.deepEqual(rulesSummaryChips(fromServer), ["≤ $25k"]);
  assert.match(rulesQuery(local, 20), /maxClaimPrice=25000/);
  assert.equal(normalizeScoutRules({ max_claim_price: 15000 }).maxClaimTag, 15000);
  assert.equal(normalizeScoutRules({ maxClaimTag: 50000 }).maxClaimTag, 50000);
});

test("blackType, maxStarts, and maxAge round trip through the backend rules shape", () => {
  const local = rulesWithSexes(["horse_colt", "mare_filly"], { blackType: "own_only", maxStarts: 10, maxAge: 6, maxClaimTag: 50000 });
  const saved = saveLikeBackend(rulesBody(local));
  assert.equal(saved.rules.blackType, "own_only");
  assert.equal(saved.rules.maxStarts, 10);
  assert.equal(saved.rules.maxAge, 6);
  assert.equal(saved.rules.maxClaimPrice, 50000);
  const fromServer = normalizeScoutRules({ rules: saved.rules });
  assert.deepEqual(fromServer, {
    sexes: ["horse_colt", "mare_filly"],
    blackType: "own_only",
    maxStarts: 10,
    maxClaimTag: 50000,
    maxAge: 6,
  });
  assert.deepEqual(rulesSummaryChips(fromServer), ["No geldings", "Own black-type", "≤ 10 starts", "≤ $50k", "≤ 6yo"]);
  const query = rulesQuery(local, 20);
  assert.match(query, /allowedSexes=colt_horse%2Cfilly_mare/);
  assert.match(query, /blackType=own_only/);
  assert.match(query, /maxStarts=10/);
  assert.match(query, /maxClaimPrice=50000/);
  assert.match(query, /maxAge=6/);
  assert.equal(normalizeScoutRules({ blackType: "own_or_dam" }).blackType, "own_or_dam");
});

const LIVE_RULES: ScoutRules = {
  sexes: ["horse_colt", "mare_filly"],
  blackType: "own_or_dam",
  maxStarts: null,
  maxClaimTag: null,
  maxAge: null,
};

test("weekly picks confirm black type from text and read single-letter sex", () => {
  const chiringo = entry({
    id: "chiringo",
    horseName: "Chiringo",
    sex: "C",
    trackName: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-27",
    claimingPrice: 10000,
    ownBlackTypeText: "At 3: 3rd a stakes",
    matchType: "exact",
  });
  const ashaab = entry({
    id: "ashaab",
    horseName: "Ashaab",
    sex: "F",
    track: "Tampa Bay Downs",
    raceNumber: 2,
    raceDate: "2026-12-23",
    claimingPrice: 8000,
    firstDamText: "Dam's record: stakes placed",
    matchType: "exact",
  });
  assert.equal(chiringo.ownBlackType, true);
  assert.equal(chiringo.damBlackType, false);
  assert.equal(chiringo.track, "Oaklawn Park");
  assert.equal(ashaab.damBlackType, true);
  assert.equal(ashaab.ownBlackType, false);
  const denied = entry({
    id: "denied",
    sex: "colt",
    ownBlackType: { confirmed: false, text: null },
    firstDam: { damBlackTypeConfirmed: false },
    ownBlackTypeText: "should not revive",
    firstDamText: "should not revive",
  });
  assert.equal(denied.ownBlackType, false);
  assert.equal(denied.damBlackType, false);
  const board = applyScoutRules([chiringo, ashaab, entry({ id: "g", sex: "G", ownBlackTypeText: "Stakes placed" })], LIVE_RULES, 20);
  assert.deepEqual(
    board.picks.map((pick) => pick.id),
    ["chiringo", "ashaab"],
  );
  assert.equal(board.nearMisses[0]?.id, "g");
  assert.equal(board.exactCount, board.picks.length);
});

test("three server exact matches stay on the board with the same count", () => {
  const weekly = parseWeeklyPicks(
    {
      count: 3,
      exactMatchCount: 3,
      totalEvaluated: 1917,
      emptyReason: null,
      picks: [
        {
          id: "chiringo",
          horseName: "Chiringo",
          sex: "C",
          trackName: "Oaklawn Park",
          raceNumber: 5,
          raceDate: "2026-12-27",
          claimingPrice: 10000,
          ownBlackTypeText: "At 3: 3rd a stakes",
          matchType: "exact",
          missedRules: [],
        },
        {
          id: "ashaab",
          horseName: "Ashaab",
          sex: "F",
          trackName: "Tampa Bay Downs",
          raceNumber: 2,
          raceDate: "2026-12-23",
          claimingPrice: 8000,
          firstDamText: "Dam's record: stakes placed",
          matchType: "exact",
          missedRules: [],
        },
        {
          id: "third",
          horseName: "Third Match",
          sex: "horse",
          trackName: "Churchill Downs",
          raceNumber: 4,
          date: "2026-12-26",
          claimingPrice: 12500,
          matchesRules: true,
          ownBlackTypeText: "Stakes placed",
        },
      ],
      nearMiss: Array.from({ length: 20 }, (_, index) => ({
        id: `near-${index}`,
        horseName: `Near ${index}`,
        sex: "G",
        claimingPrice: 10000,
        matchType: "closest",
        missedRules: ["Gelding"],
      })),
    },
    parseEntry,
  );
  assert.ok(weekly);
  assert.equal(weekly!.exactCount, 3);
  assert.equal(weekly!.picks.length, 3);
  assert.equal(weekly!.picks[2]?.matchType, "exact");
  assert.equal(weekly!.picks[2]?.raceDate, "2026-12-26");
  assert.equal(weekly!.nearMisses.length, 20);
  const board = enrichPicksFromApi(weekly!.picks, LIVE_RULES, { exactCount: weekly!.exactCount }, weekly!.pool, 20, weekly!.nearMisses);
  assert.deepEqual(
    board.picks.map((pick) => pick.horseName),
    ["Chiringo", "Ashaab", "Third Match"],
  );
  assert.equal(board.exactCount, board.picks.length);
  assert.equal(board.nearMisses.length, 20);
  assert.equal(board.hint, "3 match your rules");
});

test("server exact picks are not dropped when black-type booleans are missing", () => {
  const picks = [1, 2, 3].map((number) => entry({ id: `e${number}`, horseName: `Horse ${number}`, sex: "colt", matchType: "exact", missedRules: [] }));
  const near = Array.from({ length: 20 }, (_, index) =>
    entry({ id: `n${index}`, horseName: `Near ${index}`, sex: "gelding", matchType: "closest", missedRules: ["Gelding"] }),
  );
  const board = enrichPicksFromApi(picks, LIVE_RULES, { exactCount: 3 }, [...picks, ...near], 20, near);
  assert.equal(board.picks.length, 3);
  assert.equal(board.exactCount, 3);
  assert.equal(board.nearMisses.length, 20);
});

test("exactMatchCount cannot disagree with an empty exact list", () => {
  const picks = [entry({ id: "blank", horseName: "Blank", sex: "colt" })];
  const board = enrichPicksFromApi(picks, LIVE_RULES, { exactCount: 3 }, picks, 20, []);
  assert.equal(board.picks.length, 0);
  assert.equal(board.exactCount, 0);
  assert.equal(board.nearMisses.length, 1);
});
