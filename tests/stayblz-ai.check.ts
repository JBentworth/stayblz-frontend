import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_OVERAGE, AI_PRICE, parseResult, parseStatus, parseUsage, paymentRequired, priceLabel } from "../src/ai/contract.ts";
import { humanizeAiLabel } from "../src/ai/labels.ts";
import { cleanMatchMares } from "../src/ai/matchMares.ts";

test("the published plan is $19/month and $0.25", () => {
  assert.equal(priceLabel(1900, ""), AI_PRICE);
  assert.equal(priceLabel(null, ""), AI_PRICE);
  const status = parseStatus({ priceCents: 1900, overageCents: 25, includedRuns: 100, complimentary: false });
  assert.ok(status);
  assert.equal(status.priceLabel, AI_PRICE);
  assert.equal(status.overageLabel, AI_OVERAGE);
  assert.equal(status.includedRuns, 100);
  assert.equal(status.usage, null);
});

test("consent reads hasConsent or consented", () => {
  assert.equal(parseStatus({ hasConsent: true })?.hasConsent, true);
  assert.equal(parseStatus({ consented: true })?.hasConsent, true);
  assert.equal(parseStatus({ subscribed: true })?.hasConsent, false);
});

test("invoice lines read unitPriceCents and stallion matches stay structured", () => {
  const invoice = parseResult({ lines: [{ description: "Board", quantity: 2, unitPriceCents: 9500 }] });
  assert.equal(invoice?.lines[0]?.unitCents, 9500);
  assert.equal(invoice?.lines[0]?.lineCents, 19000);
  const matched = parseResult({
    matches: [{ stallionId: "s1", stallionName: "Sample Sire", farm: "Sample Farm", studFee: "$5,000", fitScore: 82, reasoning: ["Same nick"] }],
  });
  assert.equal(matched?.matches[0]?.name, "Sample Sire");
  assert.equal(matched?.matches[0]?.stallionId, "s1");
});

test("a result with no text is not invented", () => {
  assert.equal(parseResult({ ok: true }), null);
  const result = parseResult({ summary: "Only this sentence.", checked: true });
  assert.ok(result);
  assert.equal(result.summary, "Only this sentence.");
  assert.equal(result.title, "");
  assert.deepEqual(result.lines, []);
});

test("a race briefing and a sale brief keep the server's sections", () => {
  const briefing = parseResult({
    headline: "Claiming note",
    briefing: "Earnings are on the card.",
    angles: ["Tag is listed"],
    notChecked: ["Vet exam"],
  });
  assert.ok(briefing);
  assert.equal(briefing.title, "Claiming note");
  assert.equal(briefing.summary, "Earnings are on the card.");
  assert.equal(briefing.sections[0]?.label, "Angles");
  assert.equal(briefing.sections[0]?.body, "Tag is listed");
  assert.deepEqual(briefing.warnings, ["Vet exam"]);
  const sale = parseResult({ summary: "Catalog draft.", strengths: ["Black type"], riskFlags: ["Layoff"] });
  assert.equal(sale?.sections.map((section) => section.label).join(","), "Strengths,Risks");
});

test("402 PAYMENT_METHOD_REQUIRED is the billing redirect", () => {
  assert.equal(paymentRequired({ status: 402, code: "PAYMENT_METHOD_REQUIRED" }), true);
  assert.equal(paymentRequired({ status: 402, code: "OTHER" }), false);
  assert.equal(paymentRequired({ status: 404 }), false);
});

test("plain-English labels cover missing-info keys and usage history", () => {
  assert.equal(humanizeAiLabel("damSire"), "Broodmare sire");
  assert.equal(humanizeAiLabel("maxStudFeeDollars"), "Max stud fee");
  assert.equal(humanizeAiLabel("horsesOnFile"), "Horses on file");
  assert.equal(humanizeAiLabel("invoice_draft"), "Note-to-Invoice");
  assert.equal(humanizeAiLabel("sale_hip_analyze"), "Sale Hip Scout");
  assert.equal(humanizeAiLabel("barn_copilot"), "Barn Copilot");
  assert.equal(humanizeAiLabel("stallion_match"), "Stallion Match");
  assert.equal(humanizeAiLabel("coveringSire"), "Covering sire");
  const result = parseResult({ summary: "Draft.", notChecked: ["damSire", "maxStudFeeDollars", "horsesOnFile"] });
  assert.deepEqual(result?.warnings, ["Broodmare sire", "Max stud fee", "Horses on file"]);
});

test("run usage reads creditsUsed so the meter keeps a real count", () => {
  const usage = parseUsage({ creditsUsed: 13, creditsRemaining: 87, overageRuns: 0, includedCredits: 100 });
  assert.equal(usage?.used, 13);
  assert.equal(usage?.remaining, 87);
  assert.equal(usage?.included, 100);
  const history = parseUsage({
    used: 13,
    included: 100,
    remaining: 87,
    byFeature: [
      { feature: "invoice_draft", runs: 2 },
      { feature: "sale_hip_analyze", runs: 1 },
      { feature: "barn_copilot", runs: 4 },
      { feature: "stallion_match", runs: 3 },
    ],
  });
  assert.deepEqual(history?.features.map((row) => row.label), ["Note-to-Invoice", "Sale Hip Scout", "Barn Copilot", "Stallion Match"]);
  const status = parseStatus({ creditsUsed: 13, creditsRemaining: 87, includedRuns: 100, overageRuns: 0 });
  assert.equal(status?.usage?.used, 13);
});

test("stallion match mares drop Pending and keep one row per name", () => {
  const mares = cleanMatchMares([
    { id: "m1", name: "April Rain", sire: "Khozan", damSire: "", breed: "" },
    { id: "m1", name: "April Rain", sire: "Khozan", damSire: "", breed: "" },
    { id: "m2", name: "Pending", sire: "", damSire: "", breed: "" },
    { id: "m3", name: "April Rain", sire: "", damSire: "", breed: "" },
    { id: "m4", name: "Bay Ribbon", sire: "", damSire: "", breed: "" },
  ]);
  assert.deepEqual(mares.map((mare) => mare.name), ["April Rain", "Bay Ribbon"]);
});
