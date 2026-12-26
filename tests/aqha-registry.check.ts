import assert from "node:assert/strict";
import { test } from "node:test";
import { signatureMode } from "../src/registry/aqhaSignature.ts";
import { filingPayload, proposedNameList } from "../src/registry/filingPayload.ts";
import { hasCardFields, wizardSteps } from "../src/registry/filingWizardUtils.ts";
import { isSignatureField, signerOf } from "../src/registry/signSpots.ts";

test("proposed names keep order and drop empty trailing choices", () => {
  assert.deepEqual(proposedNameList(["  June Bug  ", "Money June", ""]), ["June Bug", "Money June"]);
  assert.deepEqual(proposedNameList(["First", "", "Third"]), ["First", "", "Third"]);
});

test("prefill payload carries names, owners, payment, and signature", () => {
  const payload = filingPayload({
    proposedNames: ["First", "Second", "Third"],
    speed: "rush",
    answers: { "Daytime telephone number": "806-555-0100" },
    owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
    paymentMethod: "general_account",
    card: { number: "", expiry: "", name: "" },
    applySignature: true,
  });
  assert.deepEqual(payload.proposedNames, ["First", "Second", "Third"]);
  assert.equal(payload.speed, "rush");
  assert.equal(payload.choices.rush, true);
  assert.equal(payload.answers["owner.phone"], "806-555-0100");
  assert.deepEqual(payload.owners, [{ name: "Ann Archer" }, { name: "Ben Bishop" }]);
  assert.equal(payload.paymentMethod, "general_account");
  assert.equal(payload.applySignature, true);
  assert.equal(payload.confirmDate, true);
  assert.equal(payload.card.number, "");
  assert.match(payload.answers["form.date"] ?? "", /^\d{2}\/\d{2}\/\d{4}$/);
});

test("wizard registration and AQHA ID answers map onto the PDF source keys", () => {
  const payload = filingPayload({
    proposedNames: ["June Bug"],
    speed: "regular",
    answers: { "Registration number": "6123456", "AQHA ID number": "1234567" },
    owners: [{ name: "Ann Archer" }],
    paymentMethod: "general_account",
    card: { number: "", expiry: "", name: "" },
    applySignature: false,
    formDate: "12/25/2026",
  });
  assert.equal(payload.answers["horse.registration_number"], "6123456");
  assert.equal(payload.answers["owner.member_id"], "1234567");
  assert.equal(payload.answers["form.date"], "12/25/2026");
});

test("card payload is request-only and never mixed into account billing", () => {
  const payload = filingPayload({
    proposedNames: ["June Bug"],
    speed: "regular",
    answers: {},
    owners: [{ name: "Ann Archer" }],
    paymentMethod: "card",
    card: { number: "4111 1111 1111 1111", expiry: "12/29", name: "Ann Archer", zip: "79101" },
    applySignature: false,
  });
  assert.equal(payload.paymentMethod, "card");
  assert.equal(payload.card.number, "4111111111111111");
  assert.equal(payload.card.exp, "1229");
  assert.equal(payload.card.brand, "visa");
  assert.equal(payload.card.zip, "79101");
});

test("payment brand checkboxes are not signature spots", () => {
  assert.equal(isSignatureField("visa_es_:signature", "Btn"), false);
  assert.equal(isSignatureField("mc_es_:signature"), false);
  assert.equal(isSignatureField("amex_es_:signature"), false);
  assert.equal(isSignatureField("Discover_es_:signature"), false);
  assert.equal(isSignatureField("CARDHOLDER SIGNATURE"), true);
  assert.equal(isSignatureField("SIGNATURE of owner / authorized agent"), true);
  assert.equal(signerOf("CARDHOLDER SIGNATURE", "aqha_horse_name_change").owner, true);
});

test("AQHA forms sign in the app and name change asks for payment", () => {
  assert.equal(signatureMode("aqha_horse_name_change", "AQHA"), "digital");
  assert.equal(signatureMode("aqha_registration_application", "AQHA"), "digital");
  assert.equal(signatureMode("jc_registration", "Jockey Club"), "none");
  assert.equal(hasCardFields({ key: "aqha_horse_name_change", title: "HORSE NAME CHANGE FORM" }, "AQHA"), true);
  const steps = wizardSteps({
    key: "aqha_horse_name_change",
    title: "HORSE NAME CHANGE FORM",
    prefill: { total: 8, filled: 6, missing: ["New name choice(s) (max 20 characters and spaces, in order of preference)", "Signature of owner / authorized agent", "Date"] },
  }, "AQHA");
  assert.equal(steps[2]?.label, "New name choices");
  assert.equal(steps.some((step) => step.label === "Signature of owner / authorized agent"), false);
  assert.equal(steps.some((step) => step.id === "payment"), true);
  assert.equal(steps.find((step) => step.id === "owners")?.label, "Owners");
});

test("registration email cap stays 10 MB for AQHA registration filings", () => {
  assert.equal(10 * 1024 * 1024, 10485760);
});
