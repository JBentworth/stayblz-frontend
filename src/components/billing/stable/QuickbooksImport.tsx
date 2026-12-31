import { useEffect, useState } from "react";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import { useStableBilling } from "./stableBillingApi";
import {
  canConfirmImport,
  confirmImportLabel,
  importClashMessages,
  isQuickbooksSetupMessage,
  mappingForPreview,
  missingMoneyWarning,
  moneyFromCents,
  pastePreviewBody,
  QB_CANONICAL_FIELDS,
  QB_FIELD_LABELS,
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

/** Bring invoices over from QuickBooks, Google Sheets, or Excel. Import waits for one confirm. */
export default function QuickbooksImport() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [source, setSource] = useState<ImportSource | null>(null);
  const [preview, setPreview] = useState<QbCutoverPreview | null>(null);
  const [lastRequest, setLastRequest] = useState<QbPreviewRequest | null>(null);
  const [headerMapping, setHeaderMapping] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState("");
  const [imported, setImported] = useState(false);
  const [clashes, setClashes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [onlineConfigured, setOnlineConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    billing.quickbooksStatus().then((status) => setOnlineConfigured(status.onlineConfigured === true)).catch(() => setOnlineConfigured(false));
  }, [billing]);

  function resetPreview() {
    setPreview(null);
    setLastRequest(null);
    setHeaderMapping({});
    setImported(false);
    setClashes([]);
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
  const warning = missingMoneyWarning(preview);
  const confirmReady = canConfirmImport(preview);
  const recon = preview?.reconciliation;

  return (
    <section className="bl-card gx-glass qb-import" aria-labelledby="qb-import-h" id="quickbooks">
      <h2 id="qb-import-h">Move over from QuickBooks or Google Sheets</h2>
      <p className="bl-muted">
        This is a one-time file move. Stayblz never asks for your QuickBooks password. Check the invoice list and totals, then
        confirm. Imported invoices stay in Barn Office until you approve a send. No emails or texts go out.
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

      {source === "qbo" && onlineConfigured === false ? (
        <div className="qb-guide" role="status">
          <p className="qb-step-label">QuickBooks Online</p>
          <h3>Connecting QuickBooks Online is coming soon</h3>
          <p className="bl-muted">
            Stayblz is not connected to Intuit on this server yet. You can still move invoices over with a QuickBooks Online export file below. Nothing is saved until you confirm.
          </p>
        </div>
      ) : null}

      {source === "qbo" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Export these two QuickBooks Online reports</h3>
          <p className="bl-muted">Menus can say Reports or Standard reports. Search by the report name if a menu has moved.</p>
          <ol className="qb-guide-list">
            <li>
              <strong>Customer Contact List</strong> — owner names, emails, and phones.
              <ol>
                <li>In QuickBooks Online, go to Reports, then Standard reports.</li>
                <li>Search for Customer Contact List and open it.</li>
                <li>Choose Export to Excel, or Export as CSV, and save the file.</li>
              </ol>
            </li>
            <li>
              <strong>Open Invoices</strong> — every unpaid invoice and the amount still owed.
              <ol>
                <li>Go to Reports, then Standard reports, and open Open Invoices. It is also listed under Who owes you.</li>
                <li>Set the report period to All Dates so no open invoice is left off.</li>
                <li>If you can customize columns, add Customer so each invoice row has the owner name.</li>
                <li>Choose Export to Excel and save the file. If Excel opens it in Protected View, choose Enable Editing.</li>
              </ol>
            </li>
          </ol>
          <p className="bl-hint">
            Upload Open Invoices first so the money comes over. Then upload Customer Contact List if you want emails and phones.
            Each upload is previewed on its own, and nothing is saved until you confirm.
          </p>
        </div>
      ) : null}

      {source === "desktop" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Export your open invoices from QuickBooks Desktop</h3>
          <ol className="qb-guide-list">
            <li>Open the invoice list, or run an Open Invoices report.</li>
            <li>Export or save it as Excel or CSV. Include the invoice number, owner name, and open balance.</li>
            <li>Upload that file below. Stayblz never asks for your QuickBooks password.</li>
          </ol>
        </div>
      ) : null}

      {source === "sheets" ? (
        <div className="qb-guide">
          <p className="qb-step-label">Step 2</p>
          <h3>Use the invoice rows from Google Sheets or Excel</h3>
          <ol className="qb-guide-list">
            <li>Keep a header row with invoice number, owner name, and open balance.</li>
            <li>Copy those rows, including the header, or download the sheet as CSV or Excel.</li>
            <li>Paste the rows here, or upload the file.</li>
          </ol>
        </div>
      ) : null}

      {source ? (
        <div className="qb-upload">
          <p className="qb-step-label">Step 3</p>
          <h3>Upload the file and check the preview</h3>
          <div className="bl-actions">
            <label className="btn btn-primary">
              Upload file
              <input
                type="file"
                accept=".csv,.tsv,.iif,.txt,.xlsx,.xls"
                hidden
                onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              />
            </label>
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
              rows={5}
            />
            <button type="button" className="btn btn-quiet" onClick={() => void previewPaste()} disabled={busy}>
              Preview pasted rows
            </button>
          </div>
        </div>
      ) : (
        <p className="bl-hint">Choose where you are coming from to see the export steps and the upload box.</p>
      )}

      {preview && (
        <div className="anna-card" role="group" aria-label="Confirm invoice import">
          {preview.summary ? <p>{preview.summary}</p> : null}
          {warning ? (
            <p className="qb-money-warning" role="alert">
              {warning}
            </p>
          ) : null}
          {recon ? (
            <div className={`qb-recon${recon.matches === false ? " is-mismatch" : recon.matches === true ? " is-match" : ""}`}>
              <h3>Do the totals match the file?</h3>
              <dl className="qb-preview-stats">
                <div>
                  <dt>File total</dt>
                  <dd>{recon.fileTotalCents == null ? "Not available yet" : moneyFromCents(recon.fileTotalCents)}</dd>
                </div>
                <div>
                  <dt>Ready to import</dt>
                  <dd>{moneyFromCents(recon.importTotalCents)}</dd>
                </div>
                <div>
                  <dt>Left out</dt>
                  <dd>{moneyFromCents(recon.skippedTotalCents)}</dd>
                </div>
              </dl>
              {recon.matches === true ? <p className="bl-ok">The open balance Stayblz found matches the file.</p> : null}
              {recon.matches === false ? <p className="bl-error">The totals do not match. Some money would be left out.</p> : null}
              {recon.matches == null ? (
                <p className="bl-hint">Stayblz could not read a file total from this upload. Check the invoice list against your QuickBooks or spreadsheet total.</p>
              ) : null}
            </div>
          ) : null}
          <dl className="qb-preview-stats">
            <div>
              <dt>Open invoices to import</dt>
              <dd>
                {preview.openCount} · {moneyFromCents(preview.openBalanceCents)} open balance
              </dd>
            </div>
            <div>
              <dt>Paid history rows</dt>
              <dd>{preview.paidCount}</dd>
            </div>
            <div>
              <dt>Clients / horses</dt>
              <dd>
                {preview.clientCount} clients · {preview.horseCount} horses
              </dd>
            </div>
            <div>
              <dt>Duplicate invoice numbers skipped</dt>
              <dd>{preview.duplicates.length}</dd>
            </div>
            <div>
              <dt>Needs attention / skipped rows</dt>
              <dd>{preview.skipped.length}</dd>
            </div>
          </dl>
          {preview.invoices.length ? (
            <div className="qb-invoice-list">
              <h3>Invoices in this preview</h3>
              <ul>
                {preview.invoices.map((invoice, index) => (
                  <li key={`${invoice.invoiceNumber}-${index}`}>
                    <strong>
                      {invoice.invoiceNumber} · {invoice.clientName}
                    </strong>
                    <span>
                      {moneyFromCents(invoice.openBalanceCents)} · {statusLabel(invoice.status)}
                      {invoice.issueDate ? ` · Issued ${invoice.issueDate}` : ""}
                      {invoice.dueDate ? ` · Due ${invoice.dueDate}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="bl-hint">No invoices are listed in this preview.</p>
          )}
          {preview.duplicates.length ? (
            <p className="bl-hint">Duplicate invoice numbers left out of the open balance: {preview.duplicates.join(", ")}.</p>
          ) : null}
          {preview.skipped.length ? (
            <details className="qb-skipped" open={skippedOpen}>
              <summary>Needs attention / skipped rows ({preview.skipped.length})</summary>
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
            <div className="qb-mapping">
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
            </div>
          ) : null}
          {!confirmReady && !imported ? (
            <p className="bl-hint">Confirm stays off until at least one invoice, client, or horse can be imported.</p>
          ) : null}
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
