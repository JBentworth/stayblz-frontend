import { useState } from "react";
import { useConfirm } from "../../ui/Confirm";
import { safeReturnTo } from "../PaidFeature";
import { useStableBilling } from "./stableBillingApi";

async function fileToBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const INTUIT_HOSTS = new Set(["appcenter.intuit.com", "oauth.platform.intuit.com"]);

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

/** Connect QuickBooks or upload a Desktop export. Import waits for one confirm. */
export default function QuickbooksImport() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [summary, setSummary] = useState("");
  const [batchId, setBatchId] = useState("");
  const [imported, setImported] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function resetPreview() {
    setSummary("");
    setBatchId("");
    setImported(false);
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
      setError(caught instanceof Error ? caught.message : "QuickBooks couldn't start.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const excel = /\.xlsx?$/i.test(file.name);
      const preview = excel
        ? await billing.quickbooksPreview({
            source: "desktop",
            filename: file.name,
            bodyBase64: await fileToBase64(file),
          })
        : await billing.quickbooksPreview({ source: "desktop", filename: file.name, body: await file.text() });
      setBatchId(preview.batchId);
      setSummary(preview.summary);
      setImported(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That file couldn't be read.");
    } finally {
      setBusy(false);
    }
  }

  async function importBatch() {
    if (!batchId || busy) return;
    setBusy(true);
    setError("");
    try {
      await billing.quickbooksImport(batchId);
      setImported(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That QuickBooks batch couldn't be imported.");
    } finally {
      setBusy(false);
    }
  }

  async function undoBatch() {
    if (!batchId || busy) return;
    const ok = await confirm({
      title: "Undo this QuickBooks import?",
      message: "Stayblz removes the records from this batch. Nothing else in Barn Office changes.",
      confirmLabel: "Undo import",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await billing.quickbooksUndo(batchId);
      resetPreview();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That import couldn't be undone.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bl-card gx-glass qb-import" aria-labelledby="qb-import-h">
      <h2 id="qb-import-h">Move over from QuickBooks</h2>
      <p className="bl-muted">Connect QuickBooks Online, or upload a Desktop CSV, IIF, or Excel file. Stayblz never asks for your QuickBooks password. Imported invoices are not sent until you approve a send.</p>
      <div className="bl-actions">
        <button type="button" className="btn btn-primary" onClick={() => void connect()} disabled={busy}>
          Connect QuickBooks
        </button>
        <label className="btn btn-quiet">
          Upload Desktop export
          <input type="file" accept=".csv,.iif,.txt,.xlsx,.xls" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        </label>
      </div>
      {summary && (
        <div className="anna-card" role="group" aria-label="Confirm QuickBooks import">
          <p>{summary}</p>
          <div className="anna-actions">
            {!imported ? (
              <>
                <button type="button" className="btn btn-primary" disabled={busy || !batchId} onClick={() => void importBatch()}>
                  Confirm import
                </button>
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={resetPreview}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-quiet" disabled={busy || !batchId} onClick={() => void undoBatch()}>
                Undo import
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </section>
  );
}
