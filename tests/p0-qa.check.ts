import assert from "node:assert/strict";
import { test } from "node:test";
import { googleButtonWidth } from "../src/components/auth/googleButton.ts";
import { hipsApiPage } from "../src/components/auction/hipsPage.ts";
import { statusHeadline } from "../src/components/status/statusHeadline.ts";
import { boardQuery, parseBoard, parseEntry, DEFAULT_FILTERS } from "../src/claim-game/parse.ts";

const healthy = {
  online: true,
  server: "up" as const,
  database: "ok" as const,
  ok: true,
  side: { database: "ok" as const, databaseMs: 40, typicalMs: 120, slowMs: 400, busyMs: 1, errorPercent: 0 },
};

test("status headline stays honest when errors or delay are on the page", () => {
  assert.equal(statusHeadline(healthy).title, "Everything's working");
  assert.equal(statusHeadline({ ...healthy, ok: false }).title, "Stayblz isn't answering");
  assert.equal(statusHeadline({ ...healthy, database: "slow" }).title, "Service degraded");
  const errors = statusHeadline({ ...healthy, side: { ...healthy.side, errorPercent: 24.6, slowMs: 17700 } });
  assert.equal(errors.title, "Service degraded");
  assert.match(errors.text, /24.6%/);
  assert.match(errors.text, /17.7 s/);
  assert.notEqual(errors.title, "Everything's working");
  assert.equal(statusHeadline({ ...healthy, stallionsState: "failing" }).title, "Service degraded");
  assert.equal(statusHeadline({ ...healthy, claimGameState: "failing" }).title, "Service degraded");
  assert.equal(statusHeadline({ ...healthy, stallionsState: "working", claimGameState: "working" }).title, "Everything's working");
});

test("claim game reads a paginated board and an unpaginated board", () => {
  const horse = {
    id: "value-row-1",
    horseName: "Party in the Army",
    claimingPrice: 55000,
    trackName: "Belmont Park",
    raceDate: "2026-12-20",
    value: { whyValue: "own black type; black-type first dam", standout: true, ownBlackType: { confirmed: true, text: "At 3: 3rd Mike Lee S" }, riskFlags: ["OPTIONAL CLAIMING"] },
  };
  const lean = parseEntry(horse);
  assert.equal(lean?.scoutBrief?.summaryNotes, "own black type; black-type first dam");
  assert.match(lean?.scoutBrief?.blackTypeNotes ?? "", /Mike Lee/);
  assert.match(lean?.scoutBrief?.riskNotes ?? "", /OPTIONAL CLAIMING/);
  const paged = parseBoard({
    entries: [horse],
    standouts: [horse],
    tracks: ["Belmont Park"],
    totalEntries: 1749,
    hasMore: true,
    tierCounts: [{ label: "$50k+", count: 80 }],
  });
  assert.equal(paged?.hasMore, true);
  assert.equal(paged?.totalEntries, 1749);
  assert.equal(paged?.standouts[0]?.horseName, "Party in the Army");
  assert.equal(paged?.tracks[0], "Belmont Park");
  const current = parseBoard({
    tiers: [],
    valueTiers: [{ label: "$50k+", min: 50000, max: null, entries: [horse] }],
    count: 1,
  });
  assert.equal(current?.hasMore, false);
  assert.equal(current?.valueTiers[0]?.entries[0]?.horseName, "Party in the Army");
  const query = boardQuery(DEFAULT_FILTERS, "", { limit: 60, offset: 0, search: "army" });
  assert.match(query, /limit=60/);
  assert.match(query, /offset=0/);
  assert.match(query, /q=army/);
  assert.match(boardQuery(DEFAULT_FILTERS, "", { summaryOnly: true, limit: 10, offset: 0 }), /summaryOnly=1/);
});

test("sale hips ask the API for page 0 on the first catalog page", () => {
  assert.equal(hipsApiPage(1), 0);
  assert.equal(hipsApiPage(2), 2);
  assert.equal(hipsApiPage(0), 0);
});

test("Google button width is an integer inside the GIS range", () => {
  assert.equal(googleButtonWidth(318.7), 318);
  assert.equal(googleButtonWidth(12), 200);
  assert.equal(googleButtonWidth(900), 400);
});
