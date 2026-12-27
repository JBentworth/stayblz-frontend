import assert from "node:assert/strict";
import { test } from "node:test";
import { raceEntriesQuery } from "../src/claim-game/raceEntryRules.ts";
import {
  EMPTY_RACE_CHOICE,
  hasRaceEntriesView,
  raceEntriesQueryFromView,
  readRaceEntriesView,
  writeRaceEntriesSearch,
} from "../src/claim-game/raceEntrySearch.ts";

test("Race Entries filters, sort, and paging round-trip through the Claim Game address", () => {
  const written = writeRaceEntriesSearch(new URLSearchParams("tab=entries"), {
    choice: {
      ...EMPTY_RACE_CHOICE,
      race: "claiming",
      sex: "fm",
      signals: ["own", "dam"],
    },
    sort: "hottest",
    page: 1,
    pageSize: 15,
  });
  assert.equal(written.get("tab"), "entries");
  assert.equal(written.get("race"), "claiming");
  assert.equal(written.get("sex"), "fm");
  assert.equal(written.get("signal"), "own,dam");
  assert.equal(written.get("sort"), null);
  assert.equal(hasRaceEntriesView(written), true);

  const view = readRaceEntriesView(written);
  assert.equal(view.choice.race, "claiming");
  assert.equal(view.choice.sex, "fm");
  assert.deepEqual(view.choice.signals, ["own", "dam"]);
  assert.equal(view.sort, "hottest");
  assert.equal(view.page, 1);

  const query = raceEntriesQueryFromView(view);
  const api = new URLSearchParams(raceEntriesQuery(query));
  assert.equal(api.get("claimingOnly"), "1");
  assert.equal(api.get("sex"), "fm");
  assert.equal(api.get("signal"), "own,dam");
  assert.equal(api.get("sort"), "hottest");
});

test("a non-default sort and later page stay on the address", () => {
  const written = writeRaceEntriesSearch(new URLSearchParams("tab=entries&window=week"), {
    choice: { ...EMPTY_RACE_CHOICE, track: "Saratoga", sire: "Into Mischief", minClaim: 10000, maxClaim: 25000 },
    sort: "price",
    page: 2,
    pageSize: 10,
  });
  assert.equal(written.get("window"), "week");
  assert.equal(written.get("sort"), "price");
  assert.equal(written.get("page"), "2");
  assert.equal(written.get("perPage"), "10");
  const view = readRaceEntriesView(written);
  assert.equal(view.choice.track, "Saratoga");
  assert.equal(view.choice.minClaim, 10000);
  assert.equal(view.sort, "price");
  assert.equal(view.page, 2);
  assert.equal(view.pageSize, 10);
  const query = raceEntriesQueryFromView(view);
  assert.equal(query.offset, 10);
  assert.equal(query.limit, 10);
});

test("clearing filters drops Race Entries keys and keeps the tab", () => {
  const filtered = writeRaceEntriesSearch(new URLSearchParams("tab=entries&race=claiming&sex=fm&signal=own,dam"), {
    choice: EMPTY_RACE_CHOICE,
    sort: "hottest",
    page: 1,
    pageSize: 15,
  });
  assert.equal(filtered.get("tab"), "entries");
  assert.equal(filtered.get("race"), null);
  assert.equal(filtered.get("sex"), null);
  assert.equal(filtered.get("signal"), null);
  assert.equal(hasRaceEntriesView(filtered), false);
});
