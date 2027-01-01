import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { fmtDateTime } from "../../appTime";

type Report = {
  id: string;
  reporter_id: string;
  target_type: string;
  target_id: string;
  reason: string;
  note: string;
  status: string;
  resolution: string;
  created_at: string;
};

/** Admin review of content reports. */
export default function ReportsAdmin() {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const body = await api.get<{ reports: Report[] }>("/api/admin/reports");
      setReports(body.reports ?? []);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Reports could not be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function resolve(id: string, action: "dismiss" | "hide") {
    if (busy) return;
    setBusy(id);
    try {
      await api.post(`/api/admin/reports/${id}/resolve`, { action, resolution: action === "hide" ? "Hidden after review" : "Dismissed" });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The report could not be updated.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="panel">
      <h1>Content reports</h1>
      <p className="sub">Review reports of posts, messages, listings, and people. Hide removes a reported post from the feed.</p>
      {error ? <p className="form-error" role="alert">{error} <button type="button" className="btn btn-quiet" onClick={() => void load()}>Try again</button></p> : null}
      {!reports ? <p>Loading…</p> : null}
      {reports && reports.length === 0 ? <p>No reports yet.</p> : null}
      <ul className="acct-sections">
        {(reports ?? []).map((report) => (
          <li key={report.id} className="panel">
            <p><strong>{report.target_type}</strong> {report.target_id}</p>
            <p>{report.reason}{report.note ? ` · ${report.note}` : ""}</p>
            <p className="sub">{fmtDateTime(report.created_at)} · {report.status}</p>
            {report.status === "open" ? (
              <div className="acct-actions">
                <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => void resolve(report.id, "dismiss")}>Dismiss</button>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void resolve(report.id, "hide")}>Hide and close</button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
