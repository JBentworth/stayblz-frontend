import { useMemo, useState } from "react";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import GlassSelect from "../../stallions/GlassSelect";
import { money } from "../billingApi";
import { downloadText, parseTable, rowsFrom, suggest, toCsv } from "./importParse";

const CLIENT_FIELDS = [
  { value: "", label: "Skip this column" },
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "company", label: "Company or partnership" },
  { value: "notes", label: "Private notes" },
];
const INVOICE_FIELDS = [
  { value: "", label: "Skip this column" },
  { value: "clientName", label: "Client name" },
  { value: "clientEmail", label: "Client email" },
  { value: "clientPhone", label: "Client phone" },
  { value: "externalNumber", label: "Invoice number" },
  { value: "issuedOn", label: "Issue date" },
  { value: "dueOn", label: "Due date" },
  { value: "description", label: "Description" },
  { value: "amount", label: "Amount" },
  { value: "paid", label: "Amount already paid" },
  { value: "balance", label: "Balance due" },
  { value: "notes", label: "Notes" },
];

const TEMPLATES = {
  clients: "name,email,phone,company,notes\nAda Owner,ada@example.com,8015550100,Ada Ranch,Pays by check\n",
  invoices: "client name,client email,client phone,invoice number,issue date,due date,description,amount,amount paid,balance due,notes\nAda Owner,ada@example.com,8015550100,QB-10,2026-01-02,2026-02-01,Board,100.00,40.00,110.00,January\nAda Owner,ada@example.com,8015550100,QB-10,2026-01-02,2026-02-01,Vet,50.00,40.00,110.00,January\n",
};

type Kind = "clients" | "invoices";
type Status = "ready" | "error" | "duplicate";
interface Line {
  key: string;
  title: string;
  detail: string;
  status: Status;
  reason: string;
}

export default function ImportSheet({
  kind,
  onClose,
  onImported,
  preview,
  commit,
}: {
  kind: Kind;
  onClose: () => void;
  onImported: () => void;
  preview: (rows: Record<string, string>[], createClients: boolean) => Promise<{ lines: Line[]; counts: { ready: number; error: number; duplicate: number }; outstandingCents?: number }>;
  commit: (rows: Record<string, string>[], createClients: boolean) => Promise<{ added: number; skipped: number; failed: number }>;
}) {
  const fields = kind === "clients" ? CLIENT_FIELDS : INVOICE_FIELDS;
  const [table, setTable] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<Record<number, string>>({});
  const [createClients, setCreateClients] = useState(true);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [counts, setCounts] = useState({ ready: 0, error: 0, duplicate: 0 });
  const [outstanding, setOutstanding] = useState<number | null>(null);
  const [result, setResult] = useState<{ added: number; skipped: number; failed: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const headers = table?.[0] ?? [];
  const mapped = useMemo(() => (table ? rowsFrom(table, mapping) : []), [table, mapping]);

  async function take(file: File) {
    setError("");
    setLines(null);
    setResult(null);
    if (file.size > 5 * 1024 * 1024) return setError("That file is over 5 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      const next = parseTable(file.name, bytes);
      if (next.length < 2) return setError("The file needs a header row and at least one client or invoice.");
      if (next.length - 1 > 5000) return setError("An import can be up to 5,000 rows.");
      const map: Record<number, string> = {};
      next[0].forEach((header, index) => {
        map[index] = suggest(header, kind);
      });
      setMapping(map);
      setTable(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That file couldn't be read.");
    }
  }

  async function look() {
    setBusy(true);
    setError("");
    try {
      const body = await preview(mapped, createClients);
      setLines(body.lines);
      setCounts(body.counts);
      setOutstanding(body.outstandingCents ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The file couldn't be checked.");
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    setBusy(true);
    setError("");
    try {
      const done = await commit(mapped, createClients);
      setResult(done);
      onImported();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The import didn't finish.");
    } finally {
      setBusy(false);
    }
  }

  function errorsCsv() {
    const bad = (lines ?? []).filter((line) => line.status !== "ready");
    downloadText(
      kind === "clients" ? "client-import-errors.csv" : "invoice-import-errors.csv",
      toCsv(["row", "status", "reason"], bad.map((line) => [line.title, line.status, line.reason])),
    );
  }

  return (
    <Modal label={kind === "clients" ? "Import clients" : "Import invoices"} onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog bl-import-sheet">
      <DialogHead kicker="BARN OFFICE" title={kind === "clients" ? "Import clients" : "Import invoices"} onClose={busy ? undefined : onClose} />
      <div className="dlg bl-import">
        <button type="button" className="btn btn-quiet" onClick={() => downloadText(kind === "clients" ? "clients-template.csv" : "invoices-template.csv", TEMPLATES[kind])}>
          Download template
        </button>
        <label
          className={`bl-drop${drag ? " is-on" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDrag(false);
            const file = event.dataTransfer.files?.[0];
            if (file) void take(file);
          }}
        >
          <span>Drop a CSV or Excel file, or choose one</span>
          <input
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void take(file);
            }}
          />
        </label>
        {headers.length > 0 && (
          <div className="bl-map">
            <p className="bl-muted">Match each column. A column you skip is left out.</p>
            {headers.map((header, index) => (
              <GlassSelect
                key={`${header}-${index}`}
                label={header || `Column ${index + 1}`}
                value={mapping[index] ?? ""}
                options={fields}
                onChange={(value) => {
                  setMapping((current) => ({ ...current, [index]: value }));
                  setLines(null);
                  setResult(null);
                }}
              />
            ))}
          </div>
        )}
        {kind === "invoices" && (
          <button type="button" className="btn btn-quiet" aria-pressed={createClients} onClick={() => setCreateClients((value) => !value)}>
            {createClients ? "New clients will be added" : "Only clients already on the list"}
          </button>
        )}
        {lines && !result && (
          <>
            <p className="bl-countline">
              {counts.ready} ready · {counts.error} to fix · {counts.duplicate} skipped as duplicates
              {outstanding != null ? ` · ${counts.ready} ${counts.ready === 1 ? "invoice" : "invoices"}, ${money(outstanding)} outstanding` : ""}
            </p>
            {lines.length === 0 ? (
              <div className="bl-empty">
                <strong>Nothing to import</strong>
                The file has a header and no rows underneath it.
              </div>
            ) : (
              <div className="bl-table-wrap">
                <table className="bl-table">
                  <caption className="sr-only">Import preview</caption>
                  <thead>
                    <tr>
                      <th scope="col">{kind === "clients" ? "Client" : "Invoice"}</th>
                      <th scope="col">Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line) => (
                      <tr key={line.key} className={line.status === "error" ? "is-flag" : undefined}>
                        <td>
                          {line.title}
                          <small>{line.detail}</small>
                        </td>
                        <td>{line.status === "ready" ? line.reason || "Ready" : line.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {counts.error + counts.duplicate > 0 && (
              <button type="button" className="btn btn-quiet" onClick={errorsCsv}>
                Download errors
              </button>
            )}
          </>
        )}
        {result && (
          <div className="bl-empty">
            <strong>{result.added} added · {result.skipped} skipped · {result.failed} failed</strong>
            {kind === "clients"
              ? "Added clients are on the list. Duplicates were left as they were."
              : "Imported invoices stay here until you send them or turn reminders on. Nobody was emailed."}
          </div>
        )}
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Close
          </button>
          {!result && (
            <button type="button" className="btn btn-quiet" disabled={busy || !mapped.length} onClick={() => void look()}>
              {busy ? "Checking…" : "Check file"}
            </button>
          )}
          {!result && lines && counts.ready > 0 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run()}>
              {busy ? "Importing…" : kind === "clients" ? `Add ${counts.ready} ${counts.ready === 1 ? "client" : "clients"}` : `Add ${counts.ready} ${counts.ready === 1 ? "invoice" : "invoices"}`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
