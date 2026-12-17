import { useState, type FormEvent } from "react";
import { ApiError } from "../../api";
import { stallionsApi } from "./api";
import {
  IMPORT_TEMPLATE,
  PHOTO_IMPORT_CHUNK,
  chunkList,
  csvCell,
  csvRecords,
  importPayloadBytes,
  readRosterFile,
  sumImportSummaries,
  withFileRows,
  type RosterFile,
  IMPORT_MAX_BYTES,
} from "./importFile";
import StallionAdminNav from "./StallionAdminNav";
import StallionsNav from "./StallionsNav";
import type { ImportSummary } from "./types";

const COUNT_LABELS: { key: keyof ImportSummary; label: string }[] = [
  { key: "created", label: "Created" },
  { key: "updated", label: "Updated" },
  { key: "createdAssigned", label: "Created and given to the farm" },
  { key: "updatedAssigned", label: "Updated and given to the farm" },
  { key: "skippedClaimed", label: "Skipped, already claimed" },
  { key: "duplicates", label: "Duplicates in the file" },
  { key: "errors", label: "Errors" },
  { key: "rehosted", label: "Photos copied" },
  { key: "failed", label: "Photos not copied" },
  { key: "skipped_owner_photo", label: "Owner photos kept" },
  { key: "kept", label: "Stored photos kept" },
];

function failReason(row: ImportSummary["results"][number]) {
  if (row.photo === "failed") return row.photoReason || row.message || "The photo was not copied.";
  return row.message || "Check this row.";
}

function GlassToggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="st-glass-toggle" disabled={disabled} onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className="st-glass-switch" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Upload a CSV or JSON roster, preview it, then post it as one JSON body. */
export default function ImportAdmin() {
  const [file, setFile] = useState<RosterFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [source, setSource] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [attest, setAttest] = useState(false);
  const [rehostPhotos, setRehostPhotos] = useState(false);
  const [overrideStoredPhotos, setOverrideStoredPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  async function pick(list: FileList | null) {
    const picked = list?.[0];
    setSummary(null);
    setError("");
    if (!picked) {
      setFile(null);
      setFileName("");
      return;
    }
    setFileName(picked.name);
    const roster = await readRosterFile(picked);
    setFile(roster);
    if (roster.error) setError(roster.error);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file || file.error || !file.rows) return setError(file?.error || "Choose a CSV or JSON file first.");
    if (!source.trim()) return setError("Add where this roster came from.");
    if (!sourceUrl.trim()) return setError("Add the link for that source.");
    if (!attest) return setError("Tick the box to confirm these details come from public farm information.");
    const flags = { rehostPhotos, overrideStoredPhotos };
    const base = { attestPublic: true as const, source: source.trim(), sourceUrl: sourceUrl.trim(), ...flags };
    const whole = { ...base, ...(file.format === "csv" ? { csv: file.csv ?? "" } : { rows: file.jsonRows ?? [] }) };
    if (importPayloadBytes(whole) > IMPORT_MAX_BYTES) return setError("That's larger than 8 MB. Split the file and run it again.");
    const records = file.format === "csv" ? csvRecords(file.csv ?? "") : (file.jsonRows ?? []);
    const chunked = rehostPhotos && records.length > PHOTO_IMPORT_CHUNK;
    setBusy(true);
    setError("");
    setSummary(null);
    setProgress("");
    const parts: ImportSummary[] = [];
    try {
      if (!chunked) {
        setSummary(await stallionsApi.importRoster(whole));
      } else {
        const chunks = chunkList(records, PHOTO_IMPORT_CHUNK);
        let sent = 0;
        for (const chunk of chunks) {
          sent += chunk.length;
          setProgress(`Importing ${sent} of ${records.length}`);
          const part = await stallionsApi.importRoster({ ...base, rows: chunk });
          parts.push(withFileRows(part, sent - chunk.length, file.format));
        }
        setSummary(sumImportSummaries(parts));
      }
    } catch (err) {
      if (parts.length) setSummary(sumImportSummaries(parts));
      const failed = err instanceof ApiError && err.code === "import_failed";
      const message = err instanceof Error ? err.message : "The import couldn't be finished.";
      setError(failed ? `${message} Posting the same file again is safe.` : message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  const previewKeys = file?.preview.length ? Object.keys(file.preview[0]).slice(0, 6) : [];
  const failedRows = summary?.results.filter((row) => row.status === "error" || row.photo === "failed") ?? [];

  return (
    <div className="st-page">
      <StallionsNav
        signedIn
        title="Import stallions"
        lead="A public roster, as CSV or JSON. Up to 8,000 stallions and 8 MB. Running the same file again updates horses that are still unclaimed."
      />
      <StallionAdminNav />
      <form className="st-form" onSubmit={(e) => void submit(e)} noValidate>
        <section className="st-form-section gx-glass">
          <h2 className="st-panel-title">Roster file</h2>
          <p className="st-muted">The file stays in this browser until you import it. A claimed stallion is never overwritten.</p>
          <p>
            <button type="button" className="btn btn-quiet" onClick={() => downloadText("stallion-roster-template.csv", IMPORT_TEMPLATE)}>
              Download template CSV
            </button>
          </p>
          <label className="st-field">
            <span>CSV or JSON file</span>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              aria-label="Roster file"
              onChange={(e) => void pick(e.target.files)}
            />
          </label>
          {file && (
            <p className="st-count-line" role="status">
              {fileName ? `${fileName}: ` : ""}
              <strong>
                {file.rows.toLocaleString("en-US")} {file.rows === 1 ? "stallion" : "stallions"}
              </strong>
              {file.format === "csv" ? " (not counting the header)" : ""}
            </p>
          )}
          {file && file.preview.length > 0 && (
            <div className="st-table-wrap">
              <table className="st-table">
                <caption className="st-sr">First rows</caption>
                <thead>
                  <tr>
                    {previewKeys.map((key) => (
                      <th key={key}>{key}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {file.preview.map((row, i) => (
                    <tr key={i}>
                      {previewKeys.map((key) => (
                        <td key={key}>{row[key] ?? ""}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="st-grid-2">
            <label className="st-field">
              <span>Source</span>
              <input value={source} maxLength={200} placeholder="Lazy E roster" disabled={busy} onChange={(e) => setSource(e.target.value)} />
            </label>
            <label className="st-field">
              <span>Source link</span>
              <input value={sourceUrl} maxLength={300} placeholder="https://" disabled={busy} onChange={(e) => setSourceUrl(e.target.value)} />
            </label>
          </div>
          <p className="st-muted">
            These fill any row that doesn't set its own source. A row can still override them. Photo columns are sent as they are in the file:
            photo_url, photo_credit, photo_license_url, photo_page_url, photo_source.
          </p>
          <div className="st-photo-options">
            <GlassToggle label="Copy photos to Stayblz" checked={rehostPhotos} disabled={busy} onChange={setRehostPhotos} />
            <GlassToggle label="Replace stored photos" checked={overrideStoredPhotos} disabled={busy} onChange={setOverrideStoredPhotos} />
          </div>
          <p className="st-muted">Copying stores each photo on Stayblz. Replacing changes a photo that is already stored. An owner's own photo stays.</p>
          <label className="st-check st-confirm">
            <input type="checkbox" checked={attest} disabled={busy} onChange={(e) => setAttest(e.target.checked)} />
            These details come from public farm information
          </label>
          {progress && (
            <p className="st-count-line" role="status">
              {progress}
            </p>
          )}
          {error && (
            <p className="st-alert is-error" role="alert">
              {error}
            </p>
          )}
          <div className="st-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !file || !!file.error || !file.rows}>
              {busy ? "Importing…" : "Import"}
            </button>
          </div>
        </section>
      </form>

      {summary && (
        <section className="st-panel gx-glass" aria-label="Import result">
          <h2 className="st-panel-title">Import result</h2>
          <ul className="st-import-counts">
            {COUNT_LABELS.map((item) => (
              <li key={item.key}>
                <strong>{Number(summary[item.key] ?? 0).toLocaleString("en-US")}</strong>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
          <div className="st-actions">
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!failedRows.length}
              onClick={() => {
                const lines = ["row,status,message", ...failedRows.map((row) => [row.row, row.photo === "failed" ? "failed" : row.status, failReason(row)].map((cell) => csvCell(String(cell))).join(","))];
                downloadText("stallion-import-errors.csv", `${lines.join("\n")}\n`);
              }}
            >
              Download errors
            </button>
          </div>
          {failedRows.length > 0 && (
            <>
              <h3 className="st-import-fails-title">Rows that failed</h3>
              <ul className="st-import-fails" aria-label="Rows that failed">
                {failedRows.map((row) => (
                  <li key={`${row.row}-${row.status}-${row.photo ?? ""}`}>
                    <span>Row {row.row}</span>
                    <span>{failReason(row)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
