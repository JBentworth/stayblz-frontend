import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { blobFromDataUrl, bytesFromDataUrl } from "../src/registry/dataUrlBytes.ts";
import { drawSignatures } from "../src/registry/signSpots.ts";
import { PDFDocument, StandardFonts } from "pdf-lib";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAHgAAABQCAIAAABd+SbeAAAAqElEQVR4nO3QsQkAIADAMP+/1MnN3S8UaqAHlIy5ly40nh98EmjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3OmDOwpmCWOYHAAAAAElFTkSuQmCC";
const DATA_URL = `data:image/png;base64,${PNG}`;

test("bytesFromDataUrl strips the data URL prefix and decodes base64", () => {
  const bytes = bytesFromDataUrl(DATA_URL);
  assert.equal(bytes[0], 0x89);
  assert.equal(bytes[1], 0x50);
  assert.equal(bytes[2], 0x4e);
  assert.equal(bytes[3], 0x47);
  assert.deepEqual(bytes, bytesFromDataUrl(PNG));
});

test("bytesFromDataUrl does not call fetch on a data URL", () => {
  const original = globalThis.fetch;
  let called = 0;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    called += 1;
    throw new Error(`fetch should not run for ${String(input)}`);
  }) as typeof fetch;
  try {
    const bytes = bytesFromDataUrl(DATA_URL);
    assert.ok(bytes.byteLength > 8);
    assert.equal(called, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("blobFromDataUrl keeps the PNG mime type", async () => {
  const blob = blobFromDataUrl(DATA_URL);
  assert.equal(blob.type, "image/png");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.equal(bytes[0], 0x89);
});

test("drawSignatures embeds decoded PNG bytes without fetching a data URL", async () => {
  const original = globalThis.fetch;
  let called = 0;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    called += 1;
    throw new Error(`fetch should not run for ${String(input)}`);
  }) as typeof fetch;
  try {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([612, 792]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("Sign", { x: 48, y: 500, size: 12, font });
    const source = new Uint8Array(await pdf.save());
    const signed = await drawSignatures(source, [{ page: 1, x: 48, y: 480, width: 240, height: 28 }], bytesFromDataUrl(DATA_URL));
    assert.equal(signed[0], 0x25);
    const loaded = await PDFDocument.load(signed);
    assert.equal(loaded.getPageCount(), 1);
    assert.equal(called, 0);
    const raw = Buffer.from(signed).toString("latin1");
    assert.match(raw, /\/Subtype\s*\/Image/);
  } finally {
    globalThis.fetch = original;
  }
});

test("registry signing code never fetches a data URL or passes one to pdf-lib", () => {
  const dir = join("src", "registry");
  for (const name of readdirSync(dir)) {
    if (!/\.(ts|tsx)$/.test(name)) continue;
    const text = readFileSync(join(dir, name), "utf8");
    assert.doesNotMatch(text, /fetch\(\s*(png|data|dataUrl|url|saved)/, `${name} fetches a signature payload`);
    assert.doesNotMatch(text, /fetch\(\s*[`'"]data:/, `${name} fetches a data URL`);
    assert.doesNotMatch(text, /embedPng\(\s*[`'"]/, `${name} passes a string to embedPng`);
    assert.doesNotMatch(text, /embedJpg\(\s*[`'"]/, `${name} passes a string to embedJpg`);
    assert.doesNotMatch(text, /embedPng\(\s*[a-zA-Z]*[Dd]ataUrl/, `${name} passes a data URL to embedPng`);
  }
  const signHere = readFileSync(join(dir, "SignHere.tsx"), "utf8");
  assert.match(signHere, /bytesFromDataUrl/);
  assert.doesNotMatch(signHere, /fetch\(/);
});
