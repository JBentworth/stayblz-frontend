import { useState } from "react";
import { useStableBilling } from "./stableBillingApi";

async function fileToBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Connect QuickBooks or upload a Desktop export. Import waits for one confirm. */
export default function QuickbooksImport() {
  const billing = useStableBilling();
  const [summary, setSummary] = useState("");
  const [batchId, setBatchId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const started = await billing.quickbooksConnect();
      window.location.assign(started.url);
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
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That file couldn't be read.");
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
        <div className="anna-card">
          <p>{summary}</p>
          <div className="anna-actions">
            <button type="button" className="btn btn-primary" disabled={busy || !batchId} onClick={() => void billing.quickbooksImport(batchId)}>
              Import this QuickBooks batch
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy || !batchId} onClick={() => void billing.quickbooksUndo(batchId)}>
              Undo import
            </button>
          </div>
        </div>
      )}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </section>
  );
}
