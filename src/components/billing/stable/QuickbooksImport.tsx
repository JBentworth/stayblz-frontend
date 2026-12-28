import { useEffect, useState } from "react";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import { safeReturnTo } from "../PaidFeature";
import { useStableBilling } from "./stableBillingApi";
import {
  confirmImportLabel,
  importClashMessages,
  isQuickbooksSetupMessage,
  mappingForPreview,
  moneyFromCents,
  pastePreviewBody,
  QB_CANONICAL_FIELDS,
  QB_FIELD_LABELS,
  QB_ONLINE_NOTE,
  readQuickbooksPreview,
  showQuickbooksOnlineConnect,
  type QbCutoverPreview,
  type QbPreviewRequest,
} from "./quickbooksImportPreview";

async function fileToBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const INTUIT_HOSTS = new Set(["appcenter.intuit.com", "oauth.platform.intuit.com"]);
const MAX_PREVIEW_BYTES = 4.5 * 1024 * 1024;

/** Intuit OAuth must stay on Intuit HTTPS hosts. Tests may return a same-origin path. */
export function safeQuickbooksConnectUrl(url: string | null | undefined) {
  const relative = safeReturnTo(url ?? null);
  if (relative) return relative;
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (!INTUIT_HOSTS.has(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function errorMessage(caught: unknown, fallback: string) {
  if (caught instanceof ApiError && isQuickbooksSetupMessage(caught.message)) return "";
  if (caught instanceof Error && isQuickbooksSetupMessage(caught.message)) return "";
  return caught instanceof Error ? caught.message : fallback;
}

/** Bring invoices over from QuickBooks, Google Sheets, or Excel. Import waits for one confirm. */
export default function QuickbooksImport() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [onlineConfigured, setOnlineConfigured] = useState(false);
  const [preview, setPreview] = useState<QbCutoverPreview | null>(null);
  const [lastRequest, setLastRequest] = useState<QbPreviewRequest | null>(null);
  const [headerMapping, setHeaderMapping] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState("");
  const [imported, setImported] = useState(false);
  const [clashes, setClashes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    billing
      .quickbooksStatus()
      .then((status) => {
        if (!cancelled) setOnlineConfigured(showQuickbooksOnlineConnect(status));
      })
      .catch(() => {
        if (!cancelled) setOnlineConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [billing]);

  function resetPreview() {
    setPreview(null);
    setLastRequest(null);
    setHeaderMapping({});
    setImported(false);
    setClashes([]);
  }

  function applyPreview(response: Awaited<ReturnType<typeof billing.quickbooksPreview>>, request: QbPreviewRequest) {
    const next = readQuickbooksPreview(response);
    if (!next) throw new Error("That preview couldn't be read.");
    setPreview(next);
    setLastRequest(request);
    setHeaderMapping(next.mapping);
    setImported(false);
    setClashes([]);
  }

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const started = await billing.quickbooksConnect();
      const next = safeQuickbooksConnectUrl(started.url);
      if (!next) {
        setError("QuickBooks returned an address Stayblz will not open.");
        return;
      }
      window.location.assign(next);
    } catch (caught) {
      if (caught instanceof Error && isQuickbooksSetupMessage(caught.message)) {
        setOnlineConfigured(false);
        return;
      }
      setError(errorMessage(caught, "QuickBooks couldn't start."));
    } finally {
      setBusy(false);
    }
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
    if (!preview?.batchId || busy) return;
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

  return (
    <section className="bl-card gx-glass qb-import" aria-labelledby="qb-import-h">
      <h2 id="qb-import-h">Move over from QuickBooks or Google Sheets</h2>
      <p className="bl-muted">
        Upload a QuickBooks Desktop export, a CSV or Excel file, or paste rows from Google Sheets. Stayblz never asks for your
        QuickBooks password. Imported invoices stay in Barn Office until you approve a send.
      </p>
      {!onlineConfigured ? <p className="bl-muted qb-online-note">{QB_ONLINE_NOTE}</p> : null}
      <div className="bl-actions">
        {onlineConfigured ? (
          <button type="button" className="btn btn-primary" onClick={() => void connect()} disabled={busy}>
            Connect QuickBooks Online
          </button>
        ) : null}
        <label className="btn btn-quiet">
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
      {preview && (
        <div className="anna-card" role="group" aria-label="Confirm invoice import">
          {preview.summary ? <p>{preview.summary}</p> : null}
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
              <p className="bl-hint">Detected columns are mapped below. Change a column and preview again if a header was missed.</p>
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
          <div className="anna-actions">
            {!imported ? (
              <>
                <button type="button" className="btn btn-primary" disabled={busy || !preview.batchId} onClick={() => void importBatch()}>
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
