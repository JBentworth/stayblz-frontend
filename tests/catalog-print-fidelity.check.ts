import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const recreation = JSON.parse(readFileSync("tests/fixtures/shanghai-k326-2746.json", "utf8")) as { printedText: string };

function normalize(text: string): string {
  return text
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\s*-\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function pdfText(): Promise<string> {
  const data = new Uint8Array(readFileSync("tests/fixtures/keeneland-k326-2746.pdf"));
  const doc = await getDocument({ data, disableWorker: true }).promise;
  const page = await doc.getPage(1);
  const content = await page.getTextContent();
  const items = content.items
    .map((item) => ("str" in item ? item : null))
    .filter((item): item is { str: string; transform: number[]; fontName: string } => !!item && !!item.str.trim() && !/^\.+$/.test(item.str.trim()));
  items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
  return items.map((item) => item.str).join(" ");
}

test("Shanghai Tariff recreation matches the printed Hip 2746 PDF line by line", async () => {
  const printed = normalize(await pdfText());
  const lines = recreation.printedText.split("\n").map((line) => line.trim()).filter(Boolean);
  const diffs: string[] = [];
  for (const line of lines) {
    if (line === "Barn 43 & 44") {
      if (!printed.includes("Barn") || !printed.includes("43 & 44")) diffs.push(line);
      continue;
    }
    if (line === "Hip No. 2746") {
      if (!printed.includes("Hip No.") || !printed.includes("2746")) diffs.push(line);
      continue;
    }
    if (!printed.includes(normalize(line))) diffs.push(line);
  }
  console.log(`Hip 2746 line diff count: ${diffs.length}`);
  assert.equal(diffs.length, 0, diffs.join("\n"));
});
