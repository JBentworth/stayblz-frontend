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

test("Gulfstream Park-style Equibase conditions keep a compact pill", () => {
  assert.equal(
    formatRaceSexRestriction({
      track: "Gulfstream Park",
      conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD WHICH HAVE NEVER WON TWO RACES",
    }),
    "Fillies & Mares",
  );
  assert.equal(
    formatRaceSexRestriction({
      track: "Gulfstream Park",
      conditions: "FOR FILLIES THREE YEARS OLD AND UPWARD",
    }),
    "Fillies",
  );
  assert.equal(
    formatRaceSexRestriction({
      track: "Gulfstream Park",
      race_conditions: "FOR MARES THREE YEARS OLD AND UPWARD",
    }),
    "Mares",
  );
  assert.equal(
    formatRaceSexRestriction({
      track: "Gulfstream Park",
      conditions: "FOR COLTS AND GELDINGS THREE YEARS OLD",
    }),
    "Colts & Geldings",
  );
  assert.equal(formatRaceSexRestriction({ conditions: "3&up F&M" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ eligibility: "3 YO C&G" }), "Colts & Geldings");
  assert.equal(formatRaceSexRestriction({ conditions: "FOR THREE YEAR OLDS AND UPWARD" }), "Open");
});

test("short sex-restriction codes stay on the race card", () => {
  assert.equal(formatRaceSexRestriction({ sexRestriction: "F" }), "Fillies");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "M" }), "Mares");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "B" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "FM" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ sex_restriction: "C" }), "Colts");
  assert.equal(formatRaceSexRestriction({ sex_restriction: "G" }), "Geldings");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "CG" }), "Colts & Geldings");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "fillies_mares" }), "Fillies & Mares");
  assert.equal(formatRaceSexRestriction({ sexRestriction: "colts_geldings" }), "Colts & Geldings");
  assert.equal(formatRaceSexRestriction({ sexRestriction: { label: "Fillies" } }), "Fillies");
});

test("an empty canonical field still reads Gulfstream conditions instead of dropping the pill", () => {
  assert.equal(
    formatRaceSexRestriction({
      sexRestriction: "",
      sex_restriction: "  ",
      conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD",
    }),
    "Fillies & Mares",
  );
  assert.equal(formatRaceSexRestriction({ sexRestriction: "Fillies", conditions: "" }), "Fillies");
});
