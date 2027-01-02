import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { cardDigits, expiryMmyy, formatExpiry, stampCard } from "../src/registry/cardPdf.ts";
import { filingPayload } from "../src/registry/filingPayload.ts";
import { aqhaIdFromAnswers, localFormDate, registrationFromAnswers, stampFormFields } from "../src/registry/formStamp.ts";
import { ownerReplyEmail } from "../src/registry/ownerEmail.ts";
import { PDF_WORKER_SRC, pdfWorkerSrc } from "../src/registry/pdfWorker.ts";
import { isSignatureField, roleLabel, signerOf } from "../src/registry/signSpots.ts";
import { isManualSignField } from "../src/registry/filingPayload.ts";
import { pdfIsFinal, wizardMissing } from "../src/registry/filingWizardUtils.ts";
import { proposedNameList } from "../src/registry/filingPayload.ts";
import { questionFor } from "../src/registry/formQuestions.ts";

async function nameChangeCardPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  const boxes: [string, number][] = [
    ["undefined_4", 48],
    ["undefined_5", 90],
    ["CARD NUMBER", 132],
    ["undefined_6", 174],
  ];
  for (const [name, x] of boxes) {
    const field = form.createTextField(name);
    field.setMaxLength(4);
    field.enableCombing();
    field.addToPage(page, { x, y: 120, width: 36, height: 16, borderWidth: 0 });
  }
  const exp = form.createTextField("EXP DATE MMYY");
  exp.setMaxLength(4);
  exp.enableCombing();
  exp.addToPage(page, { x: 220, y: 120, width: 40, height: 16, borderWidth: 0 });
  form.createTextField("CARDHOLDER NAME").addToPage(page, { x: 48, y: 90, width: 200, height: 16, borderWidth: 0 });
  const zip = form.createTextField("BILLING ZIP CODE");
  zip.setMaxLength(6);
  zip.enableCombing();
  zip.addToPage(page, { x: 260, y: 90, width: 60, height: 16, borderWidth: 0 });
  form.createTextField("Signature1_es_:signer:signature").addToPage(page, { x: 48, y: 220, width: 320, height: 22, borderWidth: 0 });
  form.updateFieldAppearances(font);
  return new Uint8Array(await pdf.save());
}

test("iOS AutoFill card formatting normalizes spaces, dashes, and MM/YYYY expiry", () => {
  assert.equal(cardDigits("4111 1111 1111 1111"), "4111111111111111");
  assert.equal(cardDigits("4111-1111-1111-1111"), "4111111111111111");
  assert.equal(formatExpiry("12 / 29"), "12/29");
  assert.equal(formatExpiry("12/2029"), "12/29");
  assert.equal(formatExpiry("122029"), "12/29");
  assert.equal(expiryMmyy("12 / 2029"), "1229");
});

test("card payload strips AutoFill punctuation and sends MMYY expiry", () => {
  const payload = filingPayload({
    proposedNames: ["June Bug"],
    speed: "regular",
    answers: {},
    owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
    paymentMethod: "card",
    card: { number: "4111 1111 1111 1111", expiry: "12 / 2029", name: "Ann Archer", zip: "79101" },
    applySignature: false,
  });
  assert.equal(payload.card.number, "4111111111111111");
  assert.equal(payload.card.exp, "1229");
  assert.deepEqual(payload.owners.map((owner) => owner.name), ["Ann Archer", "Ben Bishop"]);
});

test("stampCard writes AQHA 4-digit comb boxes and never throws on AutoFill values", async () => {
  const source = await nameChangeCardPdf();
  const stamped = await stampCard(source, {
    number: "4111 1111 1111 1111",
    expiry: "12 / 2029",
    name: "Ann Archer",
    zip: "79101",
  });
  const pdf = await PDFDocument.load(stamped);
  const form = pdf.getForm();
  assert.equal(form.getTextField("undefined_4").getText(), "4111");
  assert.equal(form.getTextField("undefined_5").getText(), "1111");
  assert.equal(form.getTextField("CARD NUMBER").getText(), "1111");
  assert.equal(form.getTextField("undefined_6").getText(), "1111");
  assert.equal(form.getTextField("EXP DATE MMYY").getText(), "1229");
  assert.equal(form.getTextField("CARDHOLDER NAME").getText(), "Ann Archer");
  assert.equal(form.getTextField("BILLING ZIP CODE").getText(), "79101");
});

test("name-change signature field is an owner spot", () => {
  assert.equal(isSignatureField("Signature1_es_:signer:signature"), true);
  assert.equal(signerOf("Signature1_es_:signer:signature", "aqha_horse_name_change").owner, true);
  assert.equal(isSignatureField("visa_es_:signature", "Btn"), false);
});

test("printed AQHA signature captions become signer spots", async () => {
  const { isPrintedSignatureLabel } = await import("../src/registry/signSpots.ts");
  assert.equal(isPrintedSignatureLabel("SELLER/AUTHORIZED AGENT'S SIGNATURE"), true);
  assert.equal(isPrintedSignatureLabel("PLEASE SIGN HERE"), false);
  assert.equal(signerOf("SELLER/AUTHORIZED AGENT'S SIGNATURE", "aqha_transfer_report").owner, true);
  assert.equal(signerOf("CARDHOLDER SIGNATURE", "aqha_transfer_report").who, "Cardholder");
  assert.equal(signerOf("SIGNATURE of owner of Dam at time of foaling", "aqha_registration_application").owner, true);
  assert.equal(signerOf("LESSEE/AUTHORIZED AGENT'S SIGNATURE", "aqha_registration_lease_form").owner, false);
  assert.equal(signerOf("SIGNATURE OF OWNER / AUTHORIZED AGENT", "aqha_horse_name_change").who, "Owner");
  assert.equal(roleLabel("You", "SIGNATURE OF OWNER / AUTHORIZED AGENT", "aqha_horse_name_change"), "Owner");
  assert.equal(roleLabel("You", "SELLER/AUTHORIZED AGENT'S SIGNATURE", "aqha_transfer_report"), "Seller");
  assert.equal(roleLabel("Cardholder", "CARDHOLDER SIGNATURE", "aqha_horse_name_change"), "Cardholder");
  assert.equal(roleLabel("Stallion owner", "SIGNATURE OF RECORDED OWNER/AUTHORIZED AGENT/LESSEE OF STALLION", "aqha_stallion_breeding_report"), "Stallion owner");
  assert.equal(roleLabel("Dam owner", "SIGNATURE of owner of Dam at time of foaling", "aqha_registration_application"), "Dam owner");
  assert.equal(signerOf("SIGNATURE OF RECORDED OWNER/AUTHORIZED AGENT/LESSEE OF STALLION AT TIME OF SERVICE", "aqha_stallion_breeding_report").who, "Stallion owner");
});

test("final PDF header skips client restamping and names keep spaces", () => {
  assert.equal(pdfIsFinal({ get: (name) => (name.toLowerCase() === "x-stayblz-pdf-final" ? "1" : null) }), true);
  assert.equal(pdfIsFinal({ get: () => null }), false);
  assert.deepEqual(proposedNameList(["QA Test star"]), ["QA Test star"]);
  const genetic = questionFor({
    key: "aqha_registration_application",
    title: "REGISTRATION APPLICATION",
    fields: [{ label: "Genetic testing selections (DNA/PV, panel, HYPP, coat color)", input: "choice", choices: [{ value: "dna/pv", label: "DNA/PV" }, { value: "hypp", label: "HYPP test" }] }],
  }, "Genetic testing selections (DNA/PV, panel, HYPP, coat color)");
  assert.equal(genetic.kind, "checkbox");
  assert.deepEqual(genetic.options, ["DNA/PV", "HYPP test"]);
  const sale = questionFor({
    key: "aqha_transfer_report",
    title: "TRANSFER REPORT",
    fields: [{ label: "Date of Sale", input: "date" }],
  }, "Date of Sale");
  assert.equal(sale.kind, "date");
});

test("fill-in dates stay wizard questions and required QA inputs are listed", () => {
  assert.equal(isManualSignField("Date of birth (MM/DD/YYYY)"), false);
  assert.equal(isManualSignField("Date of sale / date possession of horse actually changed (MM/DD/YYYY)"), false);
  assert.equal(isManualSignField("Lease dates (from - to)"), false);
  assert.equal(isManualSignField("Signature of owner / authorized agent"), true);
  const corrected = wizardMissing({ key: "aqha_corrected_certificate", title: "CORRECTED CERTIFICATE", prefill: { total: 2, filled: 2, missing: [] } });
  assert.ok(corrected.includes("COLOR - correct horse color"));
  assert.ok(corrected.includes("GENDER - correct horse gender"));
  const lease = wizardMissing({ key: "aqha_registration_lease_form", title: "REGISTRATION LEASE FORM", prefill: { total: 1, filled: 0, missing: ["Lease dates (from - to)"] } });
  assert.deepEqual(lease.filter((label) => /lease/i.test(label)), ["Lease start date", "Lease end date"]);
});

test("owner Reply-To prefers the form email, then the account email", () => {
  assert.equal(ownerReplyEmail({ answers: { "Owner email": "owner@example.test" }, accountEmail: "acct@example.test" }), "owner@example.test");
  assert.equal(ownerReplyEmail({ answers: { "Buyer email address": "buyer@example.test", "Owner email": "owner@example.test" }, accountEmail: "acct@example.test" }), "owner@example.test");
  assert.equal(ownerReplyEmail({ answers: {}, accountEmail: "acct@example.test" }), "acct@example.test");
  assert.equal(ownerReplyEmail({ answers: {}, accountEmail: "" }), "");
});

test("pdf.js worker is a same-origin absolute file and CSP allows workers", () => {
  assert.equal(PDF_WORKER_SRC, "/pdf.worker.min.mjs");
  assert.equal(typeof pdfWorkerSrc, "function");
  const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    rewrites: { source: string; destination: string }[];
    headers: { headers: { key: string; value: string }[] }[];
  };
  const csp = config.headers[0].headers.find((header) => header.key === "Content-Security-Policy")?.value ?? "";
  assert.match(csp, /worker-src 'self' blob:/);
  assert.match(csp, /script-src 'self'/);
  const spa = config.rewrites.find((row) => row.destination === "/index.html");
  assert.ok(spa);
  assert.match(spa!.source, /pdf\\.worker\\.min\\.mjs/);
  const worker = readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8");
  assert.match(worker, /WorkerMessageHandler/);
  const signHere = readFileSync("src/registry/SignHere.tsx", "utf8");
  assert.match(signHere, /loadPdfJs/);
  assert.doesNotMatch(signHere, /pdf\.worker\.min\.mjs\?url/);
  const sw = readFileSync("public/sw.js", "utf8");
  assert.match(sw, /\/pdf\.worker\.min\.mjs/);
  assert.match(signHere, /disableFontFace:\s*true/);
});

async function identityPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  const reg = form.createTextField("REGISTRATION NUMBER");
  reg.setMaxLength(8);
  reg.addToPage(page, { x: 48, y: 700, width: 120, height: 16, borderWidth: 0 });
  const aqha = form.createTextField("AQHA ID NUMBER");
  aqha.setMaxLength(7);
  aqha.addToPage(page, { x: 48, y: 670, width: 120, height: 16, borderWidth: 0 });
  form.createTextField("DATE").addToPage(page, { x: 48, y: 640, width: 120, height: 16, borderWidth: 0 });
  form.updateFieldAppearances(font);
  return new Uint8Array(await pdf.save());
}

test("local PDF date uses the device calendar day, not UTC", () => {
  const previous = process.env.TZ;
  process.env.TZ = "America/Denver";
  try {
    const eveningUtc = new Date("2026-12-26T04:56:00.000Z");
    assert.equal(eveningUtc.toISOString().slice(0, 10), "2026-12-26");
    assert.equal(localFormDate(eveningUtc), "12/25/2026");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("stampFormFields writes registration number, AQHA ID, and local date into max-length boxes", async () => {
  const source = await identityPdf();
  const stamped = await stampFormFields(source, {
    registrationNumber: "6123456",
    aqhaId: "1234567",
    date: "12/25/2026",
  });
  const pdf = await PDFDocument.load(stamped);
  const form = pdf.getForm();
  assert.equal(form.getTextField("REGISTRATION NUMBER").getText(), "6123456");
  assert.equal(form.getTextField("AQHA ID NUMBER").getText(), "1234567");
  assert.equal(form.getTextField("DATE").getText(), "12/25/2026");
  assert.equal(registrationFromAnswers({ "Registration number": "6123456" }), "6123456");
  assert.equal(aqhaIdFromAnswers({ "AQHA ID number": "1234567" }), "1234567");
});
