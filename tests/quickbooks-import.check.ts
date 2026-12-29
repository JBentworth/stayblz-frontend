import assert from "node:assert/strict";
import test from "node:test";
import {
  canConfirmImport,
  confirmImportLabel,
  fileOpenTotalFromText,
  headerMappingFromPreview,
  invoiceCounts,
  isQuickbooksSetupMessage,
  listedInvoices,
  missingMoneyWarning,
  parseSkippedRows,
  pastePreviewBody,
  readQuickbooksPreview,
} from "../src/components/billing/stable/quickbooksImportPreview.ts";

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
        { number: "SB-1", clientName: "Ada", balanceCents: 20000, totalCents: 20000, status: "open" },
        { number: "SB-2", clientName: "Bea", balanceCents: 0, totalCents: 8000, status: "paid" },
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
  assert.equal(preview.invoices[0]?.invoiceNumber, "SB-1");
  assert.equal(preview.invoices[0]?.clientName, "Ada");
  assert.equal(confirmImportLabel(preview), "Confirm & import 2 invoices — no emails or texts will be sent");
  assert.equal(canConfirmImport(preview), true);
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

test("current preview invoices are listed even before the backend adds previewInvoices", () => {
  const listed = listedInvoices({
    batchId: "b1111111-1111-4111-8111-111111111111",
    preview: {
      invoices: [
        { number: "1042", clientName: "Ada Archer", issuedOn: "2026-12-01", dueOn: "2026-12-16", balanceCents: 125000, status: "open" },
      ],
    },
  });
  assert.deepEqual(listed, [
    {
      clientName: "Ada Archer",
      invoiceNumber: "1042",
      issueDate: "2026-12-01",
      dueDate: "2026-12-16",
      openBalanceCents: 125000,
      status: "open",
    },
  ]);
});

test("previewInvoices from the later backend win over the older invoices array", () => {
  const listed = listedInvoices({
    previewInvoices: [
      { clientName: "Bea Cole", invoiceNumber: "SB-9", issueDate: "2026-11-02", dueDate: "2026-11-17", openBalanceCents: 50050, status: "open" },
    ],
    preview: { invoices: [{ number: "OLD", clientName: "Old", balanceCents: 1, status: "open" }] },
  });
  assert.equal(listed[0]?.invoiceNumber, "SB-9");
  assert.equal(listed[0]?.openBalanceCents, 50050);
});

test("a CSV file total is read so missing money can be shown against the current backend", () => {
  assert.equal(
    fileOpenTotalFromText("Invoice #,Owner,Open Balance\nSB-1,Ada,1000.00\nSB-2,Bea,1500.50\nTotal,,2500.50\n"),
    250050,
  );
});

test("zero imported invoices with skipped rows cannot be confirmed and warn about left-out money", () => {
  const preview = readQuickbooksPreview(
    {
      batchId: "b1111111-1111-4111-8111-111111111111",
      summary: "I found 0 clients, 0 horses, $0.00 outstanding across 0 invoices. 9 unsupported rows were kept in the skipped list.",
      preview: {
        clients: [],
        horses: [],
        invoices: [],
        skipped: ["Row 6: the invoice number is missing.", "Row 7: the owner or client name is missing."],
        headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
      },
    },
    "Date,Transaction type,Num,Due date,Open balance\n12/01/2026,Invoice,1001,12/16/2026,1000.00\n12/02/2026,Invoice,1002,12/17/2026,1500.50\n",
  );
  assert.ok(preview);
  assert.equal(preview.invoiceCount, 0);
  assert.equal(canConfirmImport(preview), false);
  assert.equal(preview.reconciliation.fileTotalCents, 250050);
  assert.equal(preview.reconciliation.importTotalCents, 0);
  assert.equal(preview.reconciliation.matches, false);
  assert.match(missingMoneyWarning(preview), /\$2,500\.50/);
  assert.match(missingMoneyWarning(preview), /left out/);
});

test("backend reconciliation is used when the preview sends it", () => {
  const preview = readQuickbooksPreview({
    batchId: "b1111111-1111-4111-8111-111111111111",
    preview: {
      invoices: [{ number: "SB-1", clientName: "Ada", balanceCents: 10000, status: "open" }],
      clients: [{ name: "Ada" }],
    },
    reconciliation: { fileTotalCents: 250050, importTotalCents: 10000, skippedTotalCents: 240050, matches: false },
    previewInvoices: [{ clientName: "Ada", invoiceNumber: "SB-1", issueDate: "2026-12-01", dueDate: "2026-12-16", openBalanceCents: 10000, status: "open" }],
  });
  assert.ok(preview);
  assert.equal(preview.reconciliation.fileTotalCents, 250050);
  assert.equal(preview.reconciliation.matches, false);
  assert.equal(preview.invoices[0]?.invoiceNumber, "SB-1");
  assert.match(missingMoneyWarning(preview), /\$2,400\.50 would be left out/);
});
