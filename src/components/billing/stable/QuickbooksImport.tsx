import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import { useStableBilling } from "./stableBillingApi";
import {
  canConfirmImport,
  confirmImportLabel,
  importClashMessages,
  invoiceReportWithNoInvoices,
  isQuickbooksSetupMessage,
  mappingForPreview,
  moneyFromCents,
  pastePreviewBody,
  previewBalanceMessage,
  previewNeedsAttention,
  previewSummaryLine,
  QB_CANONICAL_FIELDS,
  QB_FIELD_LABELS,
  readableImportDate,
  readQuickbooksPreview,
  requestFileText,
  type QbCutoverPreview,
  type QbPreviewRequest,
} from "./quickbooksImportPreview";

async function fileToBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const MAX_PREVIEW_BYTES = 4.5 * 1024 * 1024;

type ImportSource = "qbo" | "desktop" | "sheets";

function errorMessage(caught: unknown, fallback: string) {
  if (caught instanceof ApiError && isQuickbooksSetupMessage(caught.message)) return "";
  if (caught instanceof Error && isQuickbooksSetupMessage(caught.message)) return "";
  return caught instanceof Error ? caught.message : fallback;
}

function statusLabel(status: string) {
  if (status === "paid") return "Paid";
  if (status === "open") return "Open";
  return status;
}

function invoiceMeta(invoice: QbCutoverPreview["invoices"][number]) {
  const parts = [moneyFromCents(invoice.openBalanceCents), statusLabel(invoice.status)];
  const issued = readableImportDate(invoice.issueDate);
  const due = readableImportDate(invoice.dueDate);
  if (issued) parts.push(`Issued ${issued}`);
  if (due) parts.push(`Due ${due}`);
  return parts.join(" · ");
}

/** Bring invoices over from QuickBooks, Google Sheets, or Excel. Import waits for one confirm. */
export default function QuickbooksImport() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const previewRef = useRef<HTMLDivElement | null>(null);
  const uploadRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [source, setSource] = useState<ImportSource | null>(null);
  const [preview, setPreview] = useState<QbCutoverPreview | null>(null);
  const [lastRequest, setLastRequest] = useState<QbPreviewRequest | null>(null);
  const [headerMapping, setHeaderMapping] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState("");
  const [imported, setImported] = useState(false);
  const [clashes, setClashes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!preview) return;
    previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [preview]);

  function resetPreview() {
    setPreview(null);
    setLastRequest(null);
    setHeaderMapping({});
    setImported(false);
    setClashes([]);
  }

  function chooseAnotherFile() {
    resetPreview();
    window.setTimeout(() => {
      uploadRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      fileInputRef.current?.click();
    }, 0);
  }

  function applyPreview(response: Awaited<ReturnType<typeof billing.quickbooksPreview>>, request: QbPreviewRequest) {
    const next = readQuickbooksPreview(response, requestFileText(request));
    if (!next) throw new Error("That preview couldn't be read.");
    setPreview(next);
    setLastRequest(request);
    setHeaderMapping(next.mapping);
    setImported(false);
    setClashes([]);
  }

  async function downloadTemplate() {
    setBusy(true);
    setError("");
    try {
      await billing.quickbooksTemplate();
    } catch (caught) {
      setError(errorMessage(caught, "The Stayblz CSV template couldn't be downloaded."));
    } finally {
      setBusy(false);
    }
  }

  async function previewRequest(request: QbPreviewRequest) {
    setBusy(true);
    setError("");
    try {
      const response = await billing.quickbooksPreview(request);
      applyPreview(response, request);
    } catch (caught) {
      setError(errorMessage(caught, "That file couldn't be read."));
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    if (file.size > MAX_PREVIEW_BYTES) {
      setError("That file is too large to preview. Save a smaller CSV or paste the rows from Google Sheets.");
      return;
    }
    const excel = /\.xlsx?$/i.test(file.name);
    const request: QbPreviewRequest = excel
      ? { source: "desktop", filename: file.name, bodyBase64: await fileToBase64(file) }
      : { source: "desktop", filename: file.name, body: await file.text() };
    await previewRequest(request);
  }

  async function previewPaste() {
    const text = pasteText.trim();
    if (!text) {
      setError("Paste the Google Sheets or Excel rows first.");
      return;
    }
    await previewRequest(pastePreviewBody(text));
  }

  async function remapAndPreview() {
    if (!lastRequest || lastRequest.source === "qbo") return;
    const mapping = mappingForPreview(headerMapping);
    await previewRequest({ ...lastRequest, mapping });
  }

  async function importBatch() {
    if (!preview?.batchId || busy || !canConfirmImport(preview)) return;
    setBusy(true);
    setError("");
    try {
      const result = await billing.quickbooksImport(preview.batchId);
      setImported(true);
      setClashes(importClashMessages(result));
    } catch (caught) {
      setError(errorMessage(caught, "That import batch couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function undoBatch() {
    if (!preview?.batchId || busy) return;
    const ok = await confirm({
      title: "Undo this import?",
      message: "Stayblz removes the records from this batch. Nothing else in Barn Office changes.",
      confirmLabel: "Undo import",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await billing.quickbooksUndo(preview.batchId);
      resetPreview();
    } catch (caught) {
      setError(errorMessage(caught, "That import couldn't be undone."));
    } finally {
      setBusy(false);
    }
  }

  const skippedOpen = (preview?.skipped.length ?? 0) > 0;
  const warning = previewBalanceMessage(preview);
  const confirmReady = canConfirmImport(preview);
  const emptyInvoiceReport = invoiceReportWithNoInvoices(preview);
  const mappingOpen = previewNeedsAttention(preview);
  const quickbooksSource = source === "qbo" || source === "desktop";

  const uploadControls = (
    <>
      <div className="bl-actions">
        <label className="btn btn-primary">
          Upload file
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.iif,.txt,.xlsx,.xls"
            hidden
            onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
          />
        </label>
        {!quickbooksSource ? (
          <button type="button" className="btn btn-quiet" onClick={() => void downloadTemplate()} disabled={busy}>
            Download CSV template
          </button>
        ) : null}
      </div>
      {!quickbooksSource ? (
        <div className="bl-field qb-paste">
          <label htmlFor="qb-paste">Paste from Google Sheets or Excel</label>
          <textarea
            id="qb-paste"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Copy the invoice rows, including the header, then paste them here."
            rows={5}
          />
          <button type="button" className="btn btn-quiet" onClick={() => void previewPaste()} disabled={busy}>
            Preview pasted rows
          </button>
        </div>
      ) : (
        <details className="qb-more-upload">
          <summary>Use a Stayblz CSV template or paste rows</summary>
          <div className="bl-actions">
            <button type="button" className="btn btn-quiet" onClick={() => void downloadTemplate()} disabled={busy}>
              Download CSV template
            </button>
          </div>
          <div className="bl-field qb-paste">
            <label htmlFor="qb-paste">Paste from Google Sheets or Excel</label>
            <textarea
              id="qb-paste"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Copy the invoice rows, including the header, then paste them here."
              rows={4}
            />
            <button type="button" className="btn btn-quiet" onClick={() => void previewPaste()} disabled={busy}>
              Preview pasted rows
            </button>
          </div>
        </details>
      )}
    </>
  );

  return (
    <section className="bl-card gx-glass qb-import" aria-labelledby="qb-import-h" id="quickbooks">
      <h2 id="qb-import-h">Move over from QuickBooks or Google Sheets</h2>
      <p className="bl-muted">
        Upload one file, check the invoices, then confirm. Stayblz never asks for your QuickBooks password. No emails or texts
        go out.
      </p>

      <div className="qb-steps">
        <p className="qb-step-label">Step 1</p>
        <h3>Where are you coming from?</h3>
        <div className="qb-source-grid" role="group" aria-label="Where are you coming from?">
          <button type="button" className={`btn ${source === "qbo" ? "btn-primary" : "btn-quiet"}`} aria-pressed={source === "qbo"} onClick={() => setSource("qbo")}>
            QuickBooks Online
          </button>
          <button type="button" className={`btn ${source === "desktop" ? "btn-primary" : "btn-quiet"}`} aria-pressed={source === "desktop"} onClick={() => setSource("desktop")}>
            QuickBooks Desktop
          </button>
          <button type="button" className={`btn ${source === "sheets" ? "btn-primary" : "btn-quiet"}`} aria-pressed={source === "sheets"} onClick={() => setSource("sheets")}>
            Google Sheets or Excel
          </button>
        </div>
      </div>

      {source === "qbo" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Export Open Invoices first</h3>
          <ol className="qb-guide-list">
            <li>
              <strong>Open Invoices</strong> — unpaid invoices and the amount still owed.
              <ol>
                <li>In QuickBooks Online, open Reports and search for Open Invoices.</li>
                <li>Set the dates to All Dates, then Export to Excel or CSV.</li>
              </ol>
            </li>
            <li>
              <strong>Customer Contact List</strong> — optional, for emails and phones.
              <ol>
                <li>Search Reports for Customer Contact List, then export it the same way.</li>
              </ol>
            </li>
          </ol>
          <p className="bl-hint">Upload Open Invoices first. Each file is previewed on its own, and nothing is saved until you confirm.</p>
        </div>
      ) : null}

      {source === "desktop" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Export Open Invoices first</h3>
          <ol className="qb-guide-list">
            <li>Run the Open Invoices report, or open the unpaid invoice list.</li>
            <li>Save it as Excel or CSV with the invoice number, owner name, and open balance.</li>
            <li>A customer list is optional, and only needed if you want emails and phones.</li>
          </ol>
        </div>
      ) : null}

      {source === "sheets" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Use your invoice rows</h3>
          <ol className="qb-guide-list">
            <li>Keep a header row with invoice number, owner name, and open balance.</li>
            <li>Upload the file, or paste the rows including the header.</li>
          </ol>
        </div>
      ) : null}

      {source ? (
        <div className="qb-upload" ref={uploadRef}>
          <p className="qb-step-label">Step 3</p>
          <h3>Upload the file and check the preview</h3>
          {uploadControls}
        </div>
      ) : (
        <p className="bl-hint">Choose where you are coming from to see the export steps and the upload box.</p>
      )}

      {preview && (
        <div className="anna-card qb-preview" role="group" aria-label="Confirm invoice import" ref={previewRef}>
          {previewSummaryLine(preview) ? <p>{previewSummaryLine(preview)}</p> : null}
          {warning ? (
            <p className={warning.tone === "warn" ? "qb-money-warning" : warning.tone === "ok" ? "bl-ok" : "bl-hint"} role={warning.tone === "warn" ? "alert" : undefined}>
              {warning.text}
            </p>
          ) : emptyInvoiceReport ? (
            <p className="qb-money-warning" role="alert">
              No open invoices were found.
            </p>
          ) : null}
          {emptyInvoiceReport && !imported ? (
            <div className="anna-actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={chooseAnotherFile}>
                Choose another file
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={resetPreview}>
                Cancel
              </button>
            </div>
          ) : null}
          {preview.invoices.length ? (
            <div className="qb-invoice-list">
              <h3>Invoices in this preview</h3>
              <ul>
                {preview.invoices.map((invoice, index) => (
                  <li key={`${invoice.invoiceNumber}-${index}`}>
                    <strong>
                      {invoice.invoiceNumber} · {invoice.clientName}
                    </strong>
                    <span>{invoiceMeta(invoice)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : !emptyInvoiceReport ? (
            <p className="bl-hint">No invoices are listed in this preview.</p>
          ) : null}
          {preview.duplicates.length ? (
            <p className="bl-hint">Duplicate invoice numbers left out of the open balance: {preview.duplicates.join(", ")}.</p>
          ) : null}
          {preview.skipped.length ? (
            <details className="qb-skipped" open={skippedOpen}>
              <summary>
                {preview.skipped.length === 1 ? "1 row needs attention" : `${preview.skipped.length} rows need attention`}
              </summary>
              <ul>
                {preview.skipped.map((row, index) => (
                  <li key={`${row.row}-${index}`}>
                    {row.row ? `Row ${row.row}: ${row.reason}` : row.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {preview.headers.length ? (
            <details className="qb-mapping" open={mappingOpen || undefined}>
              <summary>Fix columns</summary>
              <p className="bl-hint">If a header was missed, change the column and preview again. Each invoice row needs an owner name and an invoice number.</p>
              <div className="qb-mapping-grid">
                {preview.headers.map((header) => (
                  <label key={header} className="bl-field">
                    {header}
                    <select
                      value={headerMapping[header] ?? ""}
                      onChange={(e) => setHeaderMapping((current) => ({ ...current, [header]: e.target.value }))}
                    >
                      <option value="">Leave unmapped</option>
                      {QB_CANONICAL_FIELDS.map((field) => (
                        <option key={field} value={field}>
                          {QB_FIELD_LABELS[field]}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-quiet" disabled={busy || !lastRequest} onClick={() => void remapAndPreview()}>
                Preview with this mapping
              </button>
            </details>
          ) : null}
          {!confirmReady && !emptyInvoiceReport && !imported ? (
            <p className="bl-hint">Confirm stays off until at least one invoice, client, or horse can be imported.</p>
          ) : null}
          {!emptyInvoiceReport ? (
          <div className="anna-actions">
            {!imported ? (
              <>
                <button type="button" className="btn btn-primary" disabled={busy || !confirmReady} onClick={() => void importBatch()}>
                  {confirmImportLabel(preview)}
                </button>
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={resetPreview}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-quiet" disabled={busy || !preview.batchId} onClick={() => void undoBatch()}>
                Undo import
              </button>
            )}
          </div>
          ) : imported ? (
            <div className="anna-actions">
              <button type="button" className="btn btn-quiet" disabled={busy || !preview.batchId} onClick={() => void undoBatch()}>
                Undo import
              </button>
            </div>
          ) : null}
          {clashes.length ? (
            <div className="qb-clashes" role="status">
              <p>Some rows could not be saved:</p>
              <ul>
                {clashes.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
      {error && !isQuickbooksSetupMessage(error) ? (
        <p className="bl-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
