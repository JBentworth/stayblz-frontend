import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHorseProfile } from "../src/challenge/parse.ts";
import { challengeHorseProfilePath } from "../src/challenge/query.ts";
import { fullYearTabLabel, resolveActiveQuarter, seasonQuarterIds } from "../src/challenge/quarter.ts";

test("active 2027-Q1 derives Full Year 2027 and Q1–Q4 2027 pills", () => {
  assert.equal(resolveActiveQuarter("2027-Q1"), "2027-Q1");
  assert.deepEqual(seasonQuarterIds("2027-Q1"), ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]);
  assert.equal(fullYearTabLabel("2027-Q1"), "Full Year 2027");
  assert.equal(resolveActiveQuarter("", "nope", null), resolveActiveQuarter());
  assert.deepEqual(seasonQuarterIds("bad"), seasonQuarterIds(resolveActiveQuarter()));
});

test("horse-profile Challenge lookup asks for optional nomination status", () => {
  assert.equal(
    challengeHorseProfilePath("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2027-Q1"),
    "/api/challenge/horses/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa?quarter=2027-Q1&optional=1",
  );
});

test("unnominated horse profile payload is treated as not nominated", () => {
  assert.equal(parseHorseProfile({ nominated: false }, "2027-Q1"), null);
  assert.equal(parseHorseProfile({ nominated: "false", horseId: "h1" }, "2027-Q1"), null);
  const nominated = parseHorseProfile(
    {
      nominated: true,
      horseId: "h1",
      horseName: "Flashin The Moon",
      division: "2YO_CG",
      quarter: "2027-Q1",
    },
    "2027-Q1",
    "2YO_CG",
  );
  assert.equal(nominated?.horseName, "Flashin The Moon");
});
