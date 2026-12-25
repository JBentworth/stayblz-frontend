import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatRaceSexRestriction,
  isFemaleRaceSex,
  normalizeRaceSexRestriction,
} from "../src/components/stayblz-data/raceSexRestriction.ts";

test("canonical sexRestriction wins over older condition text", () => {
  assert.equal(formatRaceSexRestriction({ sexRestriction: "Fillies & Mares", conditions: "Open | 3 Year Olds" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ sex_restriction: "F" }), "Fillies");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "Open" }), "Open");
});

test("Equibase and short forms normalize to compact labels", () => {
  assert.equal(normalizeRaceSexRestriction("FILLIES AND MARES"), "Fillies & Mares");
  assert.equal(normalizeRaceSexRestriction("F & M"), "Fillies & Mares");
  assert.equal(normalizeRaceSexRestriction("3&U F&M"), "Fillies & Mares");
  assert.equal(normalizeRaceSexRestriction("FOR FILLIES TWO YEARS OLD"), "Fillies");
  assert.equal(normalizeRaceSexRestriction("MARES"), "Mares");
  assert.equal(normalizeRaceSexRestriction("COLTS AND GELDINGS"), "Colts & Geldings");
  assert.equal(normalizeRaceSexRestriction("Colts"), "Colts");
  assert.equal(normalizeRaceSexRestriction("Open | 3 Year Olds And Up"), "Open");
});

test("fallback race fields still produce a pill", () => {
  assert.equal(formatRaceSexRestriction({ sex: "M" }), "Mares");
  assert.equal(formatRaceSexRestriction({ ageSex: "3YO Fillies" }), "Fillies");
  assert.equal(formatRaceSexRestriction({ age_sex: "Fillies & Mares" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ race_conditions: "Which are colts or geldings" }), "Colts & Geldings");
  assert.equal(formatRaceSexRestriction({ raceConditions: "Allowance Optional Claiming" }), "Open");
  assert.equal(formatRaceSexRestriction({ eligibility: "3 & up · Fillies" }), "Fillies");
  assert.equal(formatRaceSexRestriction({ restrictions: "Mares" }), "Mares");
  assert.equal(formatRaceSexRestriction({ age_sex_restriction: "3 YO Fillies & Mares" }), "Fillies & Mares");
});

test("a race with no sex or conditions info omits the pill", () => {
  assert.equal(formatRaceSexRestriction({ name: "Allowance Optional Claiming", purse: 59000 }), null);
  assert.equal(formatRaceSexRestriction({ number: 3, raceClass: "AOC" }), null);
  assert.equal(formatRaceSexRestriction(null), null);
  assert.equal(formatRaceSexRestriction("Fillies"), null);
});

test("female-restricted labels are the ones that take the accent tint", () => {
  assert.equal(isFemaleRaceSex("Fillies & Mares"), true);
  assert.equal(isFemaleRaceSex("Fillies"), true);
  assert.equal(isFemaleRaceSex("Mares"), true);
  assert.equal(isFemaleRaceSex("Open"), false);
  assert.equal(isFemaleRaceSex("Colts & Geldings"), false);
  assert.equal(isFemaleRaceSex(null), false);
});
