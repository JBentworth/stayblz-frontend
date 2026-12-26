import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { filingPayload } from "../src/registry/filingPayload.ts";
import { localFormDate, stampFormFields } from "../src/registry/formStamp.ts";

test("AQHA name-change payload keeps registration, AQHA ID, and a local form date", () => {
  const payload = filingPayload({
    proposedNames: ["June Bug"],
    speed: "regular",
    answers: { "Registration number": "6123456", "AQHA ID number": "7654321" },
    owners: [{ name: "Ann Archer" }],
    paymentMethod: "card",
    card: { number: "4111111111111111", expiry: "12/29", name: "Ann Archer", zip: "79101" },
    applySignature: false,
    formDate: localFormDate(new Date(2026, 11, 25)),
    registrationNumber: "6123456",
  });
  assert.equal(payload.answers["horse.registration_number"], "6123456");
  assert.equal(payload.answers["owner.member_id"], "7654321");
  assert.equal(payload.answers["form.date"], "12/25/2026");
});

test("Step 9 preview asks pdf.js not to inject a FontFace stylesheet", () => {
  const signHere = readFileSync("src/registry/SignHere.tsx", "utf8");
  assert.match(signHere, /disableFontFace:\s*true/);
});

test("identity stamp fills the live AQHA name-change boxes", async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  const reg = form.createTextField("REGISTRATION NUMBER");
  reg.setMaxLength(8);
  reg.addToPage(page, { x: 40, y: 700, width: 140, height: 16, borderWidth: 0 });
  const id = form.createTextField("AQHA ID NUMBER");
  id.setMaxLength(7);
  id.addToPage(page, { x: 40, y: 670, width: 140, height: 16, borderWidth: 0 });
  form.createTextField("DATE").addToPage(page, { x: 40, y: 640, width: 140, height: 16, borderWidth: 0 });
  form.updateFieldAppearances(font);
  const stamped = await stampFormFields(new Uint8Array(await pdf.save()), {
    registrationNumber: "6988001",
    aqhaId: "1122334",
    date: localFormDate(new Date(2026, 11, 25)),
  });
  const loaded = await PDFDocument.load(stamped);
  assert.equal(loaded.getForm().getTextField("REGISTRATION NUMBER").getText(), "6988001");
  assert.equal(loaded.getForm().getTextField("AQHA ID NUMBER").getText(), "1122334");
  assert.equal(loaded.getForm().getTextField("DATE").getText(), "12/25/2026");
});
