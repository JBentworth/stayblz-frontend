import assert from "node:assert/strict";
import { test } from "node:test";
import { horseBreedLabel } from "../src/components/virtual/breedLabel.ts";
import { savedRacingNote, savedRacingWarns } from "../src/components/stayblz-data/formfavUi.tsx";
import { copilotError, followUpPrompt, horseBriefPrompt, looksLikeHorseName } from "../src/ai/barnCopilot.ts";

test("a stored breed is shown, and gallops is not printed as Thoroughbred", () => {
  assert.equal(horseBreedLabel("Quarter Horse", "gallops"), "Quarter Horse");
  assert.equal(horseBreedLabel("", "gallops"), "");
  assert.equal(horseBreedLabel("", "harness"), "Harness");
});

test("a fresh saved race card stays a quiet timestamp", () => {
  const note = savedRacingNote({ saved: true, stale: false, savedAt: "2026-12-19T18:00:00Z" });
  assert.match(note ?? "", /Showing racing data saved at/);
  assert.equal(savedRacingWarns({ saved: true, stale: false }), false);
  assert.equal(savedRacingWarns({ saved: true, stale: true }), true);
  assert.doesNotMatch(savedRacingNote({ saved: true, stale: true }) ?? "", /FormFav/);
});

test("Barn Copilot wraps a short horse name and rewrites the old rejection", () => {
  assert.equal(looksLikeHorseName("Kiss n rose"), true);
  assert.match(horseBriefPrompt("Kiss n rose"), /Kiss n rose/);
  assert.match(followUpPrompt("Kiss n rose", "today's runners"), /Kiss n rose/);
  assert.equal(
    copilotError("Ask a question about your barn or a horse."),
    "Pick a barn workflow or a horse in your barn. A short name alone is not enough for Stayblz AI.",
  );
});
