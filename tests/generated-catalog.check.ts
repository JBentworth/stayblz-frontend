import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { catalogPageComplete, catalogPageReady, parseGeneratedCatalogAnswer, parseGeneratedCatalogPage } from "../src/horses/generatedCatalog.ts";

const recreation = JSON.parse(readFileSync("tests/fixtures/shanghai-k326-2746.json", "utf8"));

test("a catalog page link needs catalogPage.ready", () => {
  assert.equal(catalogPageReady({ ready: true, url: "/api/horses/1/catalog-page", kind: "official_recreation" }), true);
  assert.equal(catalogPageReady({ ready: false, url: null, kind: null }), false);
  assert.equal(catalogPageReady(null), false);
});

test("a thin catalog page is incomplete and does not parse as ready", () => {
  const thin = parseGeneratedCatalogPage({
    kind: "stayblz_generated",
    identity: { name: "Many Ambitions", sire: "Many Rivers", dam: "Ambitioness", foalYear: 2019 },
    header: { name: "Many Ambitions", sex: "Gelding", color: "", foaled: "2019", consignor: "", sale: "", hip: "", barn: "", printed: [] },
    bracket: [{ role: "sire", name: "Many Rivers", year: "" }, { role: "dam", name: "Ambitioness", year: "" }],
    sections: [
      { id: "dam-1", label: "1st dam", lines: [{ text: "Ambitioness.", kind: "lead", indent: 0, spans: [{ text: "Ambitioness.", bold: false, italic: false }], source: { kind: "database", label: "Stayblz horse record", url: null } }] },
    ],
    officialUrl: null,
    printedText: "",
    emphasisKnown: true,
  });
  assert.equal(thin ? catalogPageComplete(thin) : false, false);
  assert.equal(parseGeneratedCatalogAnswer({ ready: true, kind: "stayblz_generated", version: 1, page: thin }), null);
});

test("the Shanghai Tariff recreation keeps the printed Hip 2746 lines", () => {
  const page = parseGeneratedCatalogPage(recreation);
  assert.ok(page);
  assert.equal(catalogPageComplete(page), true);
  assert.match(page.printedText, /By SHANGHAI BOBBY \(2010\)/);
  assert.match(page.printedText, /4 champions/);
  assert.match(page.printedText, /STARRY PURSUIT/);
  assert.match(page.printedText, /AFRASHAD/);
  assert.match(page.printedText, /2026 f\. by Tapit Trice/);
  assert.equal(page.bracket.find((row) => row.role === "sds")?.name, "Orientate");
  assert.equal(page.bracket.find((row) => row.role === "dsd")?.name, "Mudville");
  assert.equal(page.sections.some((section) => section.id === "dam-3"), false);
});
