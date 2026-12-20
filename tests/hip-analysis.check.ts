import assert from "node:assert/strict";
import { test } from "node:test";
import { textFromPdfContent } from "../src/components/auction/catalogPageText.ts";
import { displayFact } from "../src/components/auction/format.ts";
import {
  hipAnalysisFallbackPrompt,
  hipAnalysisPayload,
  hipAnalysisRouteMissing,
  parseHipAnalysis,
} from "../src/components/auction/hipAnalysis.ts";

const request = {
  saleId: "sale-1",
  hipId: "hip-1",
  hipNumber: "12",
  horseName: "Sample Star",
  sire: "Sample Sire",
  dam: "Sample Dam",
  damsire: "Sample Damsire",
  consignor: "Sample Consignor",
  year: "2025",
  sex: "colt",
  color: "bay",
  coveringSire: "",
  catalogPageUrl: "/api/auction/hips/hip-1/catalog-page.pdf",
  catalogPageNumber: "44",
  catalogPageText: "Hip 12 Sample Star. 1st dam Sample Dam. 2nd dam Sample Second.",
  saleName: "Sample Sale",
};

test("catalog text joins pdf.js items and keeps line breaks", () => {
  const text = textFromPdfContent({
    items: [{ str: "Hip 12" }, { str: "Sample Star", hasEOL: true }, { str: "Sample Sire" }],
  });
  assert.equal(text, "Hip 12 Sample Star\nSample Sire");
});

test("lowercase catalog facts are capitalized for the hero", () => {
  assert.equal(displayFact("gray"), "Gray");
  assert.equal(displayFact("gelding"), "Gelding");
  assert.equal(displayFact("The Ghan SI 94"), "The Ghan SI 94");
});

test("hip analysis payload sends the catalog page and pedigree fields", () => {
  const body = hipAnalysisPayload(request);
  assert.equal(body.saleId, "sale-1");
  assert.equal(body.hipId, "hip-1");
  assert.equal(body.hipNumber, "12");
  assert.equal(body.horseName, "Sample Star");
  assert.equal(body.damsire, "Sample Damsire");
  assert.equal(body.catalogPageNumber, "44");
  assert.equal(body.catalogPageText, request.catalogPageText);
});

test("structured hip analysis keeps the five bloodstock sections", () => {
  const parsed = parseHipAnalysis({
    pedigreePageRundown: "Yearling colt by Sample Sire.",
    raceRecord: "Unraced. Sold as a yearling.",
    sireAndFee: "Sample Sire stands for $25,000.",
    dams: "1st dam Sample Dam. 2nd dam Sample Second.",
    estimatedValue: "$40,000–$60,000",
    estimatedValueWhy: ["Sire fee supports the range.", "Dam has a winner."],
    usage: { used: 4, included: 100, remaining: 96 },
  });
  assert.ok(parsed);
  assert.equal(parsed.pedigreePageRundown, "Yearling colt by Sample Sire.");
  assert.equal(parsed.raceRecord, "Unraced. Sold as a yearling.");
  assert.equal(parsed.sireAndFee, "Sample Sire stands for $25,000.");
  assert.equal(parsed.dams, "1st dam Sample Dam. 2nd dam Sample Second.");
  assert.equal(parsed.estimatedValue, "$40,000–$60,000");
  assert.deepEqual(parsed.estimatedValueWhy, ["Sire fee supports the range.", "Dam has a winner."]);
  assert.equal(parsed.usage?.used, 4);
});

test("a fallback barn note is split into the five sections", () => {
  const parsed = parseHipAnalysis({
    answer: [
      "Pedigree Page Rundown: Catalog page lists Sample Star.",
      "Race Record & Where It Raced: Unraced.",
      "Sire & Stallion Fee: Fee not printed.",
      "1st Dam & 2nd Dam: Sample Dam out of Sample Second.",
      "Estimated Value & Why: $30,000-$45,000",
      "- Page is a yearling.",
    ].join("\n"),
  });
  assert.ok(parsed);
  assert.match(parsed.pedigreePageRundown, /Sample Star/);
  assert.match(parsed.raceRecord, /Unraced/);
  assert.match(parsed.sireAndFee, /Fee not printed/);
  assert.match(parsed.dams, /Sample Dam/);
  assert.match(parsed.estimatedValue, /\$30,000/);
});

test("fallback prompt asks for the five sections and stays within the copilot limit", () => {
  const prompt = hipAnalysisFallbackPrompt({ ...request, catalogPageText: "A".repeat(4000) });
  assert.ok(prompt.length <= 2000);
  assert.match(prompt, /Pedigree Page Rundown/);
  assert.match(prompt, /Estimated Value & Why/);
  assert.match(prompt, /catalogPageText/);
});

test("a missing hip-analysis route falls back, including the current workflow 400", () => {
  assert.equal(hipAnalysisRouteMissing({ status: 404, message: "Not found" }), true);
  assert.equal(hipAnalysisRouteMissing({ status: 400, message: "Name the Stayblz AI workflow.", code: "workflow_required" }), true);
  assert.equal(hipAnalysisRouteMissing({ status: 402, message: "Pay", code: "PAYMENT_METHOD_REQUIRED" }), false);
});
