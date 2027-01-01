import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inStakeWindow,
  latePayBadge,
  latePayOffer,
  parseStakeResult,
  raceHasRun,
  readStakeWindow,
  resultFromRace,
  rowWindow,
  stakeWindow,
} from "../src/nominations/stakeWindow.ts";

const today = "2026-12-28";

describe("stakes upcoming vs past", () => {
  it("defaults the view to upcoming", () => {
    assert.equal(readStakeWindow(null), "upcoming");
    assert.equal(readStakeWindow(""), "upcoming");
    assert.equal(readStakeWindow("past"), "past");
  });

  it("keeps a race with a future payment in Upcoming", () => {
    const race = {
      year: 2027,
      nextDueOn: "2027-01-09",
      deadlines: [{ dueOn: "2027-01-09", label: "Sustaining payment", paymentKind: "sustaining", amountCents: 250000 }],
    };
    assert.equal(stakeWindow(race, today), "upcoming");
    assert.equal(inStakeWindow(race, "past", today), false);
  });

  it("keeps a late-pay race in Upcoming after the first nomination date", () => {
    const race = {
      year: 2026,
      closedLabel: "Nominations closed",
      nextDueOn: null,
      deadlines: [
        { dueOn: "2026-11-01", label: "Original nomination", paymentKind: "original_nomination", amountCents: 50000 },
        { dueOn: "2027-01-15", label: "Late payment", paymentKind: "late_payment", amountCents: 250000 },
      ],
    };
    assert.equal(stakeWindow(race, today), "upcoming");
    const offer = latePayOffer(race, today);
    assert.equal(offer?.kind, "late");
    assert.match(latePayBadge(race, today), /Late pay open/);
    assert.match(latePayBadge(race, today), /\$2,500/);
  });

  it("labels a supplemental payment that is still open", () => {
    const race = {
      supplementalOpen: true,
      latePayDueOn: "2027-01-20",
      latePayAmountCents: 100000,
      deadlines: [{ dueOn: "2026-10-01", label: "Original nomination", paymentKind: "original_nomination" }],
    };
    assert.equal(stakeWindow(race, today), "upcoming");
    assert.match(latePayBadge(race, today), /Supplemental open/);
  });

  it("puts a race that already ran in Past", () => {
    const race = {
      year: 2026,
      raceDateEnd: "2026-07-24",
      closedLabel: "Ran Jul 2026",
      deadlines: [{ dueOn: "2026-06-01", label: "Entry fee", paymentKind: "entry_fee" }],
    };
    assert.equal(raceHasRun(race, today), true);
    assert.equal(stakeWindow(race, today), "past");
    assert.equal(latePayOffer(race, today), null);
  });

  it("puts a closed payment window with no late pay in Past", () => {
    const race = {
      year: 2026,
      closedLabel: "Nominations closed",
      raceDateStart: "2027-02-01",
      deadlines: [{ dueOn: "2026-12-01", label: "Original nomination", paymentKind: "original_nomination" }],
    };
    assert.equal(stakeWindow(race, today), "past");
  });

  it("trusts a backend statusBucket when it is upcoming or past", () => {
    assert.equal(stakeWindow({ statusBucket: "past", nextDueOn: "2027-01-01" }, today), "past");
    assert.equal(stakeWindow({ statusBucket: "upcoming", closedLabel: "Ran Jul 2026" }, today), "past");
    assert.equal(stakeWindow({ statusBucket: "upcoming", raceOn: "2027-07-18" }, today), "upcoming");
    assert.equal(stakeWindow({ window: "past", nextDueOn: "2027-01-01" }, today), "past");
  });

  it("reads latePayAvailable, latePayDeadline, and raceOn from the backend card", () => {
    const late = {
      statusBucket: "upcoming",
      latePayAvailable: true,
      latePayDeadline: "2027-01-15",
      raceOn: "2027-02-01",
    };
    assert.equal(stakeWindow(late, today), "upcoming");
    assert.match(latePayBadge(late, today), /Late pay open/);
    assert.match(latePayBadge(late, today), /Jan 15, 2027/);
    const ran = { statusBucket: "past", latePayAvailable: false, raceOn: "2026-07-18" };
    assert.equal(raceHasRun(ran, today), true);
    assert.equal(stakeWindow(ran, today), "past");
    assert.equal(latePayOffer(ran, today), null);
  });

  it("reads a verified matched result and ignores null or unverified payloads", () => {
    assert.equal(parseStakeResult(null), null);
    assert.equal(parseStakeResult({ verified: false, winner: "Fake Horse" }), null);
    assert.equal(resultFromRace({ result: null }), null);
    const result = resultFromRace({
      result: {
        winner: "Fast Colt",
        runnerUp: "Night Run",
        third: "Third Star",
        chartUrl: "https://www.example.com/chart.pdf",
        raceDate: "2026-07-18",
      },
    });
    assert.deepEqual(result, {
      winner: "Fast Colt",
      second: "Night Run",
      third: "Third Star",
      chartUrl: "https://www.example.com/chart.pdf",
      ranOn: "2026-07-18",
    });
  });

  it("buckets a schedule row from its due date and closed label", () => {
    assert.equal(rowWindow({ dueOn: "2027-01-04", closedLabel: "" }, today), "upcoming");
    assert.equal(rowWindow({ dueOn: "2026-07-01", closedLabel: "Ran Jul 2026" }, today), "past");
    assert.equal(rowWindow({ dueOn: "2027-01-15", label: "Late payment", paymentKind: "late_payment" }, today), "upcoming");
  });
});
