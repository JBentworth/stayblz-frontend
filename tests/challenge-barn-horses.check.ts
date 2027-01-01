import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ageCategoryFromFoalYear,
  barnHorseFromCommunity,
  barnHorseFromInventory,
  divisionLabelFromSex,
  PICKER_SEARCH_THRESHOLD,
  filterBarnPicks,
  mergeBarnPicks,
  pickInventoryStableId,
  pickerFoaledLabel,
} from "../src/challenge/barnHorses.ts";
import { mockNominationCatalog } from "../src/challenge/mockStage3.ts";

test("community and inventory horses map into nomination picker cards", () => {
  const community = barnHorseFromCommunity({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Moonflash Jewel",
    sex: "filly",
    sire: "First Moonflash",
    dam: "Jess Sass Me",
    foaledYear: 2026,
    breed: "Quarter Horse",
  });
  assert.equal(community?.horseName, "Moonflash Jewel");
  assert.equal(community?.sireName, "First Moonflash");
  assert.equal(community?.breed, "QH");

  const inventory = barnHorseFromInventory({
    id: "inv-1",
    ownerHorseId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    horseName: "Jess A Cartel",
    sex: "colt",
    sire: "Apollitical Jess",
    dam: "Dash Ta Fame",
    age: 1,
  });
  assert.equal(inventory?.horseId, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(inventory?.horseName, "Jess A Cartel");
});

test("barn picks merge with the nomination catalog and keep unmatched barn horses", () => {
  const catalog = mockNominationCatalog("2026-Q4");
  const yearlingYear = new Date().getFullYear() - 1;
  const picks = mergeBarnPicks(
    [
      {
        horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        horseName: "Moonflash Jewel",
        sex: "filly",
        sireName: "First Moonflash",
        damName: "Jess Sass Me",
        foalYear: yearlingYear,
      },
      {
        horseId: "barn-only-horse",
        horseName: "Unlisted Colt",
        sex: "colt",
        sireName: "First Moonflash",
        damName: "Dash Ta Fame",
        foalYear: yearlingYear,
      },
    ],
    catalog,
  );
  const jewel = picks.find((horse) => horse.horseName === "Moonflash Jewel");
  assert.equal(jewel?.source, "barn");
  assert.equal(jewel?.eligibleToNominate, true);
  const extra = picks.find((horse) => horse.horseId === "barn-only-horse");
  assert.equal(extra?.horseName, "Unlisted Colt");
  assert.equal(extra?.ageCategory, "yearling");
  assert.ok(picks.some((horse) => horse.horseName === "Jess A Cartel"));
});

test("empty barn falls back to catalog horses for the picker", () => {
  const picks = mergeBarnPicks([], mockNominationCatalog("2026-Q4"));
  assert.ok(picks.length >= 2);
  assert.equal(picks[0].source, "catalog");
  assert.equal(ageCategoryFromFoalYear(2026, 2026), "weanling");
  assert.equal(divisionLabelFromSex("filly", "2yo"), "2YO Fillies");
  assert.equal(divisionLabelFromSex("gelding", "2yo"), "2YO Colts & Geldings");
});

test("barn inventory stable is chosen only from stables the member belongs to", () => {
  const stables = [{ id: "stable-a" }, { id: "stable-b" }];
  assert.equal(pickInventoryStableId(stables, "stable-b"), "stable-b");
  assert.equal(pickInventoryStableId(stables, "not-mine"), "stable-a");
  assert.equal(pickInventoryStableId([], "stable-a"), "");
  assert.equal(pickInventoryStableId(undefined), "");
});

test("picker search matches real horse details and ignores case and accents", () => {
  const picks = mergeBarnPicks([], mockNominationCatalog("2026-Q4"));
  assert.equal(filterBarnPicks(picks, "").length, picks.length);
  const byName = filterBarnPicks(picks, picks[0].horseName.toUpperCase());
  assert.ok(byName.some((horse) => horse.horseId === picks[0].horseId));
  assert.equal(filterBarnPicks(picks, "no such horse zzz").length, 0);
  assert.equal(pickerFoaledLabel(2024), "Foaled 2024");
  assert.equal(pickerFoaledLabel(null), "");
  assert.equal(PICKER_SEARCH_THRESHOLD, 8);
});
