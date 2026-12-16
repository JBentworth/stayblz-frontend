import assert from "node:assert/strict";
import { test } from "node:test";
import { towelNumber } from "../src/components/saddleTowelUtils.ts";

const HUES = [
  "red",
  "white",
  "blue",
  "yellow",
  "green",
  "black",
  "orange",
  "pink",
  "turquoise",
  "purple",
  "gray",
  "lime",
  "brown",
  "maroon",
  "khaki",
  "light blue",
  "navy",
  "forest",
  "dark blue",
  "fuchsia",
];

test("program numbers 1 through 20 map in saddle-cloth order", () => {
  for (let n = 1; n <= 20; n += 1) {
    assert.equal(towelNumber(n), n, HUES[n - 1]);
    assert.equal(towelNumber(String(n)), n);
  }
});

test("coupled entries use the base cloth", () => {
  assert.equal(towelNumber("1A"), 1);
  assert.equal(towelNumber("1X"), 1);
  assert.equal(towelNumber("10A"), 10);
  assert.equal(towelNumber(" 2a "), 2);
});

test("unknown and over-20 numbers have no cloth", () => {
  assert.equal(towelNumber(null), null);
  assert.equal(towelNumber(undefined), null);
  assert.equal(towelNumber(""), null);
  assert.equal(towelNumber("—"), null);
  assert.equal(towelNumber("A"), null);
  assert.equal(towelNumber(0), null);
  assert.equal(towelNumber(21), null);
  assert.equal(towelNumber("100"), null);
});
