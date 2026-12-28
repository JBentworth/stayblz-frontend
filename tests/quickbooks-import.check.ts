import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmImportLabel,
  headerMappingFromPreview,
  invoiceCounts,
  isQuickbooksSetupMessage,
  parseSkippedRows,
  pastePreviewBody,
  readQuickbooksPreview,
  showQuickbooksOnlineConnect,
} from "../src/components/billing/stable/quickbooksImportPreview.ts";

test("onlineConfigured false or a missing status hides QuickBooks Online connect", () => {
  assert.equal(showQuickbooksOnlineConnect({ onlineConfigured: false }), false);
  assert.equal(showQuickbooksOnlineConnect({}), false);
  assert.equal(showQuickbooksOnlineConnect(null), false);
  assert.equal(showQuickbooksOnlineConnect({ onlineConfigured: true }), true);
});

test("the scary QuickBooks setup error is recognized so the card can stay calm", () => {
  assert.equal(isQuickbooksSetupMessage("QuickBooks isn't set up on this server yet."), true);
  assert.equal(isQuickbooksSetupMessage("That file couldn't be read."), false);
});

test("Google Sheets paste posts text and paste.tsv to preview", () => {
  assert.deepEqual(pastePreviewBody("Invoice #\tOwner\nSB-1\tAda"), {
    source: "desktop",
    filename: "paste.tsv",
    text: "Invoice #\tOwner\nSB-1\tAda",
  });
});

test("preview counts keep paid history out of open balance and list skipped rows", () => {
  const preview = readQuickbooksPreview({
    batchId: "b1111111-1111-4111-8111-111111111111",
    summary: "I found 2 clients, 2 horses, $200.00 outstanding across 2 invoices.",
    preview: {
      clients: [{ name: "Ada" }, { name: "Bea" }],
      horses: [{ name: "Golden Gate" }, { name: "Night Watch" }],
      invoices: [
        { number: "SB-1", balanceCents: 20000, totalCents: 20000, status: "open" },
        { number: "SB-2", balanceCents: 0, totalCents: 8000, status: "paid" },
      ],
      duplicates: ["SB-1"],
      skipped: ["Row 4: the invoice number is missing.", "Row 5: the amount could not be read."],
      headers: ["Invoice #", "Owner", "Open Balance", "Status"],
      mapping: { invoiceNumber: "Invoice #", clientName: "Owner", openBalance: "Open Balance", status: "Status" },
    },
  });
  assert.ok(preview);
  assert.equal(preview.openCount, 1);
  assert.equal(preview.openBalanceCents, 20000);
  assert.equal(preview.paidCount, 1);
  assert.equal(preview.clientCount, 2);
  assert.equal(preview.horseCount, 2);
  assert.deepEqual(preview.duplicates, ["SB-1"]);
  assert.deepEqual(preview.skipped, [
    { row: "4", reason: "the invoice number is missing." },
    { row: "5", reason: "the amount could not be read." },
  ]);
  assert.equal(preview.mapping["Invoice #"], "invoiceNumber");
  assert.equal(confirmImportLabel(preview), "Confirm & import 2 invoices — no emails or texts will be sent");
});

test("skipped rows also accept object payloads with a row number and reason", () => {
  assert.deepEqual(parseSkippedRows([{ row: 7, reason: "the owner or client name is missing." }]), [
    { row: "7", reason: "the owner or client name is missing." },
  ]);
});

test("paid invoices do not inflate the open balance total", () => {
  assert.deepEqual(
    invoiceCounts([
      { status: "open", balanceCents: 15000, totalCents: 15000 },
      { status: "paid", balanceCents: 0, totalCents: 9000 },
    ]),
    { openCount: 1, paidCount: 1, openBalanceCents: 15000, invoiceCount: 2 },
  );
});

test("backend field-to-header mapping inverts for the remap selects", () => {
  assert.deepEqual(headerMappingFromPreview(["Invoice #", "Owner"], { invoiceNumber: "Invoice #", clientName: "Owner" }), {
    "Invoice #": "invoiceNumber",
    Owner: "clientName",
  });
});
