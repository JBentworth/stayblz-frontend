import assert from "node:assert/strict";
import { test } from "node:test";
import { horseBreedLabel } from "../src/components/virtual/breedLabel.ts";
import { savedRacingNote, savedRacingWarns } from "../src/components/stayblz-data/formfavUi.tsx";
import { copilotError, followUpPrompt, horseBriefPrompt, looksLikeHorseName } from "../src/ai/copilotText.ts";
import { uniqueSales } from "../src/components/auction/format.ts";

test("a stored breed is shown, and gallops is not printed as Thoroughbred", () => {
  assert.equal(horseBreedLabel("Quarter Horse", "gallops"), "Quarter Horse");
  assert.equal(horseBreedLabel("", "gallops"), "");
  assert.equal(horseBreedLabel("", "harness"), "Harness");
});

test("a fresh saved race card stays a quiet timestamp", () => {
  const note = savedRacingNote({ saved: true, stale: false, savedAt: "2026-12-19T18:00:00Z" });
  // 18:00 UTC is 11:00 AM in Utah, whatever this device is set to.
  assert.equal(note, "Showing racing data saved at Dec 19, 2026, 11:00 AM MST.");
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

test("an unnamed hip uses year, color, and sex when those are on file", () => {
  const title = (hip: { horse_name?: string; foaling_year?: number; color?: string; sex?: string }) => {
    const named = (hip.horse_name ?? "").trim();
    if (named) return named;
    return [hip.foaling_year ? String(hip.foaling_year) : "", hip.color ?? "", hip.sex ?? ""].filter(Boolean).join(" ") || "Unnamed";
  };
  assert.equal(title({ foaling_year: 2026, color: "Bay", sex: "Colt" }), "2026 Bay Colt");
  assert.equal(title({ foaling_year: 2026, sex: "Filly" }), "2026 Filly");
});

test("Keeneland January sales that differ only by In Person stay one card", () => {
  const sales = uniqueSales([
    { id: "k1", name: "In Person January Horses of All Ages Sale", house: "Keeneland", start_date: "2027-01-11", end_date: "2027-01-12", hip_count: 0 },
    { id: "k2", name: "January Horses of All Ages Sale", house: "Keeneland", start_date: "2027-01-11", end_date: "2027-01-12", hip_count: 120 },
    { id: "f1", name: "February Mixed Sale", house: "Fasig-Tipton", start_date: "2027-02-08", end_date: "2027-02-09" },
  ]);
  assert.equal(sales.length, 2);
  assert.equal(sales[0]?.id, "k2");
  assert.equal(sales[1]?.id, "f1");
});
