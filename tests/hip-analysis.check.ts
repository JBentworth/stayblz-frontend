import assert from "node:assert/strict";
import { test } from "node:test";
import { textFromPdfContent } from "../src/components/auction/catalogPageText.ts";
import { displayFact } from "../src/components/auction/format.ts";
import {
  formatDamNotes,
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
    estimatedValueWhy: ["Sire fee supports the range.", "Dam has a winner.", "Third reason.", "Fourth reason.", "Fifth reason stays off."],
    usage: { used: 4, included: 100, remaining: 96 },
  });
  assert.ok(parsed);
  assert.equal(parsed.pedigreePageRundown, "Yearling colt by Sample Sire.");
  assert.equal(parsed.raceRecord, "Unraced. Sold as a yearling.");
  assert.equal(parsed.sireAndFee, "Sample Sire stands for $25,000.");
  assert.equal(parsed.dams, "1st dam Sample Dam. 2nd dam Sample Second.");
  assert.equal(parsed.estimatedValue, "$40,000–$60,000");
  assert.deepEqual(parsed.estimatedValueWhy, ["Sire fee supports the range.", "Dam has a winner.", "Third reason.", "Fourth reason."]);
  assert.equal(parsed.usage?.used, 4);
  assert.equal(parsed.familySalesHistory.length, 0);
});

test("gemini hip analysis keeps a short range, family sales, and https sources", () => {
  const parsed = parseHipAnalysis({
    source: "gemini",
    pedigreeRundown: "Hip 6 by Jackie's Warrior.",
    raceRecord: "Weanling.",
    sireAndFee: "Jackie's Warrior.",
    dams: "Heavenly Tap.",
    estimatedValue: {
      range: "$150K–$250K",
      confidence: "med",
      why: ["Sire yearling averages.", "Tapit broodmare sire.", "Family sales."],
      text: "A long paragraph that should not become the headline because it keeps going.",
    },
    familySalesHistory: [
      { horse: "Heavenly Tap", relation: "dam", sale: "Keeneland November", year: 2022, price: "$180,000", sourced: true },
    ],
    sources: [
      { label: "Keeneland", url: "https://www.keeneland.com/sales" },
      { label: "Bad", url: "http://example.com" },
    ],
    unsourced: [],
  });
  assert.ok(parsed);
  assert.equal(parsed.estimatedValue, "$150K–$250K");
  assert.equal(parsed.estimatedValueConfidence, "Medium");
  assert.equal(parsed.familySalesHistory[0]?.horse, "Heavenly Tap");
  assert.equal(parsed.sources.length, 1);
  assert.equal(parsed.gemini, true);
  assert.deepEqual(parsed.pendingSections, []);
});

test("a running hip analysis keeps the job id and pending sections", () => {
  const parsed = parseHipAnalysis({
    source: "gemini",
    jobId: "job-1",
    jobStatus: "running",
    pendingSections: ["familySales", "estimatedValue"],
    pedigreeRundown: "Hip 3 by Dornoch.",
    sireAndFee: "Dornoch fee on file.",
    raceRecord: "Unraced (2026 foal).",
  });
  assert.ok(parsed);
  assert.equal(parsed.jobId, "job-1");
  assert.equal(parsed.jobStatus, "running");
  assert.deepEqual(parsed.pendingSections, ["familySales", "estimatedValue"]);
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

test("dam notes keep one 1st dam label when the text already starts with it", () => {
  assert.equal(formatDamNotes("1st dam: 1st dam BH INXS SI 108. 2nd dam Sample Second."), "1st dam BH INXS SI 108. 2nd dam Sample Second.");
  assert.equal(formatDamNotes("1st dam BH INXS SI 108."), "1st dam BH INXS SI 108.");
  const doubled = parseHipAnalysis({
    pedigreePageRundown: "Yearling.",
    dams: "1st dam: 1st dam BH INXS SI 108. 2nd dam: 2nd dam Sample Second.",
  });
  assert.ok(doubled);
  assert.equal(doubled.dams, "1st dam BH INXS SI 108. 2nd dam Sample Second.");
  const structured = parseHipAnalysis({
    pedigreePageRundown: "Yearling.",
    dams: { firstDam: "1st dam BH INXS SI 108", secondDam: "Sample Second" },
  });
  assert.ok(structured);
  assert.equal(structured.dams, "1st dam BH INXS SI 108 2nd dam: Sample Second");
  const bare = parseHipAnalysis({
    pedigreePageRundown: "Yearling.",
    firstDam: "BH INXS SI 108",
    secondDam: "Sample Second",
  });
  assert.ok(bare);
  assert.equal(bare.dams, "1st dam: BH INXS SI 108 2nd dam: Sample Second");
});

test("a missing hip-analysis route falls back, including the current workflow 400", () => {
  assert.equal(hipAnalysisRouteMissing({ status: 404, message: "Not found" }), true);
  assert.equal(hipAnalysisRouteMissing({ status: 400, message: "Name the Stayblz AI workflow.", code: "workflow_required" }), true);
  assert.equal(hipAnalysisRouteMissing({ status: 402, message: "Pay", code: "PAYMENT_METHOD_REQUIRED" }), false);
});
