import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogPageReady, parseGeneratedCatalogAnswer } from "../src/horses/generatedCatalog.ts";

test("a catalog page link needs catalogPage.ready", () => {
  assert.equal(catalogPageReady({ ready: true, url: "/api/horses/1/catalog-page", kind: "official_recreation" }), true);
  assert.equal(catalogPageReady({ ready: false, url: null, kind: null }), false);
  assert.equal(catalogPageReady(null), false);
});

test("a ready catalog answer keeps sale-book lines", () => {
  const answer = parseGeneratedCatalogAnswer({
    ready: true,
    kind: "stayblz_generated",
    version: 2,
    example: true,
    page: {
      kind: "stayblz_generated",
      identity: { name: "Many Ambitions", sire: "Into Mischief", dam: "Ambitioness", foalYear: 2018 },
      header: { name: "Many Ambitions", sex: "Mare", color: "Bay", foaled: "2018", consignor: "", sale: "", hip: "", barn: "", printed: ["Many Ambitions"] },
      bracket: [{ role: "sire", name: "Into Mischief", year: "" }, { role: "dam", name: "Ambitioness", year: "" }],
      sections: [{ id: "sire", label: "Sire", lines: [{ text: "By INTO MISCHIEF.", kind: "lead", indent: 0, spans: [{ text: "By INTO MISCHIEF.", bold: true, italic: false }], source: { kind: "database", label: "Stayblz horse record", url: null } }] }],
      officialUrl: null,
      printedText: "By INTO MISCHIEF.",
      emphasisKnown: true,
    },
  });
  assert.equal(answer?.example, true);
  assert.equal(answer?.page.sections[0]?.lines[0]?.spans[0]?.bold, true);
});
