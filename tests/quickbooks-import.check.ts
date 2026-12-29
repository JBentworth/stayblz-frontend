import assert from "node:assert/strict";
import test from "node:test";
import {
  canConfirmImport,
  confirmImportLabel,
  fileMoneyFromText,
  fileOpenTotalFromText,
  headerMappingFromPreview,
  invoiceCounts,
  invoiceReportWithNoInvoices,
  isQuickbooksSetupMessage,
  listedInvoices,
  missingMoneyWarning,
  parseSkippedRows,
  pastePreviewBody,
  previewBalanceMessage,
  previewSummaryLine,
  readableImportDate,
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

const sampleNothing = `Sample Test Barn,,,,,
Open Invoices Report,,,,,
,,,,,
,Date,Transaction type,Num,Due date,Open balance
ZZ Test Client One,,,,,
,11/01/2026,Payment,TEST-9100,,100.00
Total for ZZ Test Client One,,,,,$100.00
TOTAL,,,,,$100.00
`;

const sampleOpenInvoices = `Sample Test Barn,,,,
Open Invoices Report,,,,
"As of December 29, 2026",,,,
,,,,
,Date,Transaction type,Num,Due date,Open balance
ZZ Test Client One,,,,,
,11/01/2026,Invoice,TEST-9001,12/01/2026,"1,250.00"
,12/01/2026,Invoice,TEST-9002,12/31/2026,800.00
Total for ZZ Test Client One,,,,,"$2,050.00"
ZZ Test Client Two,,,,,
,11/15/2026,Invoice,TEST-9003,12/15/2026,450.50
Total for ZZ Test Client Two,,,,,$450.50
TOTAL,,,,,"$2,500.50"
`;

test("QuickBooks report totals skip group totals and keep payments out of the invoice sum", () => {
  assert.equal(fileOpenTotalFromText(sampleOpenInvoices), 250050);
  assert.deepEqual(fileMoneyFromText(sampleNothing), {
    invoiceTotalCents: 0,
    paymentCreditCents: 10000,
    paymentCreditCount: 1,
  });
});

test("a payment-only invoice report never shows a matching balance and does not offer a client import", () => {
  const preview = readQuickbooksPreview(
    {
      batchId: "b3333333-3333-4333-8333-333333333333",
      summary: "I found 1 clients, 0 horses, $0.00 outstanding across 0 invoices. 1 unsupported rows were kept in the skipped list.",
      preview: {
        clients: [{ name: "ZZ Test Client One" }],
        horses: [],
        invoices: [],
        skipped: ["Row 6: payment TEST-9100 for ZZ Test Client One was left out of the invoice import."],
        headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
        mapping: { issuedOn: "Date", invoiceNumber: "Num", dueOn: "Due date", openBalance: "Open balance" },
      },
      reconciliation: { fileTotalCents: 10000, importTotalCents: 0, skippedTotalCents: 10000, matches: true },
    },
    sampleNothing,
  );
  assert.ok(preview);
  assert.equal(preview.reconciliation.matches, false);
  assert.equal(invoiceReportWithNoInvoices(preview), true);
  assert.equal(canConfirmImport(preview), false);
  assert.equal(confirmImportLabel(preview), "Choose another file");
  const message = previewBalanceMessage(preview);
  assert.equal(message?.tone, "warn");
  assert.match(message?.text ?? "", /payments or credits/);
  assert.doesNotMatch(message?.text ?? "", /still owed/);
  assert.doesNotMatch(message?.text ?? "", /matches the file/);
  assert.equal(previewSummaryLine(preview), "");
  assert.match(message?.text ?? "", /No open invoices were found/);
});

test("a matching open-invoice report can show the match message", () => {
  const preview = readQuickbooksPreview(
    {
      batchId: "b1111111-1111-4111-8111-111111111111",
      preview: {
        clients: [{ name: "ZZ Test Client One" }, { name: "ZZ Test Client Two" }],
        horses: [],
        invoices: [
          { number: "TEST-9001", clientName: "ZZ Test Client One", issuedOn: "2026-11-01", dueOn: "2026-12-01", balanceCents: 125000, status: "open" },
          { number: "TEST-9002", clientName: "ZZ Test Client One", issuedOn: "2026-12-01", dueOn: "2026-12-31", balanceCents: 80000, status: "open" },
          { number: "TEST-9003", clientName: "ZZ Test Client Two", issuedOn: "2026-11-15", dueOn: "2026-12-15", balanceCents: 45050, status: "open" },
        ],
        headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
      },
    },
    sampleOpenInvoices,
  );
  assert.ok(preview);
  assert.equal(preview.reconciliation.fileTotalCents, 250050);
  assert.equal(preview.reconciliation.matches, true);
  assert.equal(previewBalanceMessage(preview)?.tone, "ok");
  assert.equal(previewSummaryLine(preview), "3 open invoices · $2,500.50 · 2 clients");
  assert.equal(readableImportDate("2026-12-01"), "Dec 1, 2026");
});

test("a customer contact list with no invoices can still be imported", () => {
  const preview = readQuickbooksPreview({
    batchId: "b4444444-4444-4444-8444-444444444444",
    preview: {
      clients: [{ name: "Ada Archer" }],
      horses: [],
      invoices: [],
      headers: ["Customer", "Email", "Phone"],
      mapping: { clientName: "Customer", email: "Email", phone: "Phone" },
    },
  });
  assert.ok(preview);
  assert.equal(invoiceReportWithNoInvoices(preview), false);
  assert.equal(canConfirmImport(preview), true);
  assert.equal(confirmImportLabel(preview), "Confirm & import clients — no emails or texts will be sent");
});
