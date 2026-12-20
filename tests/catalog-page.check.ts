import assert from "node:assert/strict";
import test from "node:test";
import { parseHorseCatalogLookup, parseHorseCatalogPage, pedigreeHasNames } from "../src/catalog-page/model.ts";

const HORSE = "33333333-3333-4333-8333-333333333333";

test("exists false stays empty until a page is generated", () => {
  assert.deepEqual(parseHorseCatalogLookup(HORSE, { exists: false }), { exists: false, page: null });
});

test("a saved catalog page keeps only names and records that are on file", () => {
  const page = parseHorseCatalogPage(HORSE, {
    exists: true,
    generatedAt: "2026-12-20T03:00:00.000Z",
    officialPdfUrl: "https://www.keeneland.com/sales/hip-12.pdf",
    horse: {
      name: "Catalog Colt",
      foalingYear: 2022,
      color: "Bay",
      sex: "Colt",
      stateBred: "Kentucky",
      breeder: "North Farm",
      owner: "Stayblz Stable",
    },
    pedigree: {
      sire: { name: "Tapit", sire: { name: "Pulpit" }, dam: { name: "Tap Your Heels" } },
      dam: "Take Charge Lady",
      damSire: "Dehere",
    },
    raceRecord: { starts: 4, wins: 2, places: 1, shows: 0, earningsUsd: 185000 },
    sireSummary: "Tapit has sired graded winners from this crop.",
    firstDam: {
      name: "Take Charge Lady",
      produce: [{ name: "Will Take Charge", year: 2010, sex: "Horse", sire: "Unbridled's Song", earningsCents: 3247716 }],
    },
    salesHistory: [{ sale: "Keeneland September", hip: "12", saleDate: "2023-09-12", priceUsd: 400000, buyer: "Coolmore", rna: false }],
  });
  assert.ok(page);
  assert.equal(page?.name, "Catalog Colt");
  assert.equal(page?.pedigree.sire.name, "Tapit");
  assert.equal(page?.pedigree.ss.name, "Pulpit");
  assert.equal(page?.pedigree.sd.name, "Tap Your Heels");
  assert.equal(page?.pedigree.dam.name, "Take Charge Lady");
  assert.equal(page?.pedigree.ds.name, "Dehere");
  assert.equal(page?.pedigree.sss.name, "");
  assert.equal(page?.raceRecord?.starts, 4);
  assert.equal(page?.raceRecord?.seconds, 1);
  assert.equal(page?.produce[0]?.name, "Will Take Charge");
  assert.equal(page?.sales[0]?.hip, "12");
  assert.equal(page?.officialPdfUrl, "https://www.keeneland.com/sales/hip-12.pdf");
  assert.equal(pedigreeHasNames(page!.pedigree), true);
});

test("unknown pedigree cells stay blank and a javascript URL is dropped", () => {
  const page = parseHorseCatalogPage(HORSE, {
    name: "Quiet Filly",
    officialPdfUrl: "javascript:alert(1)",
    pedigree: { sire: "Into Mischief" },
  });
  assert.equal(page?.pedigree.sire.name, "Into Mischief");
  assert.equal(page?.pedigree.dam.name, "");
  assert.equal(page?.officialPdfUrl, "");
  assert.equal(page?.raceRecord, null);
  assert.deepEqual(page?.produce, []);
  assert.deepEqual(page?.sales, []);
});
