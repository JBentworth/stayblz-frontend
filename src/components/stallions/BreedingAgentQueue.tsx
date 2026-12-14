import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { errorText } from "../community/api";
import { breedingReportApi, type AgentRequest } from "./breedingReportApi";
import StallionAdminNav from "./StallionAdminNav";
import StallionsNav from "./StallionsNav";
import "../community/community-glass.css";
import "./breeding-report.css";

function when(value: string) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "Date not recorded";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Pending agent requests. The list comes from GET /api/admin/breeding-report-agents. */
export default function BreedingAgentQueue() {
  const flags = useFeatures();
  const [rows, setRows] = useState<AgentRequest[] | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!flags.stallionBreedingReport) return;
    const controller = new AbortController();
    let live = true;
    setError("");
    breedingReportApi
      .listAgents("pending", controller.signal)
      .then((agents) => {
        if (live) setRows(agents);
      })
      .catch((err) => {
        if (!live || (err instanceof DOMException && err.name === "AbortError")) return;
        setRows([]);
        if (!(err instanceof ApiError && err.status === 404)) setError(errorText(err, "The request list could not be loaded."));
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [flags.stallionBreedingReport, version]);

  if (!flags.stallionBreedingReport) return null;

  async function decide(row: AgentRequest, decision: "approve" | "revoke") {
    setBusy(row.id);
    setNotice("");
    setError("");
    try {
      await breedingReportApi.decideAgent(row.id, decision);
      const subject = row.stallion?.name || row.farm?.name || "this listing";
      setNotice(decision === "approve" ? `${row.requester.name} can prepare the report for ${subject}.` : `${row.requester.name} can no longer open the report for ${subject}.`);
      setVersion((n) => n + 1);
    } catch (err) {
      setError(errorText(err, "The decision could not be saved."));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="br br-card gx-glass" aria-labelledby="breeding-agents">
      <h2 id="breeding-agents">Breeding report agents</h2>
      <p>A farm asks from the stallion page. You cannot approve your own request.</p>
      {rows === null && !error && <p role="status">Loading requests…</p>}
      {rows && rows.length === 0 && <p>No pending requests.</p>}
      {rows && rows.length > 0 && (
        <ul className="br-agents">
          {rows.map((row) => {
            const subject = row.stallion?.name || row.farm?.name || "This listing";
            return (
            <li key={row.id} className="br-agent">
              <p><strong>{row.requester.name}</strong></p>
              <p>
                {row.stallion?.id ? <Link to={`/stallions/${row.stallion.id}`}>{row.stallion.name || subject}</Link> : subject}
                {row.farm?.name && row.stallion ? ` · ${row.farm.name}` : ""}
              </p>
              <p className="care-note">{when(row.requestedAt)}</p>
              {row.proofUrl ? <a href={row.proofUrl} target="_blank" rel="noreferrer">View proof</a> : <p className="care-note">No proof file</p>}
              <div className="br-row">
                <button type="button" className="cm-btn cm-btn-primary" disabled={busy === row.id} aria-label={`Approve ${row.requester.name} for ${subject}`} onClick={() => void decide(row, "approve")}>
                  {busy === row.id ? "Saving…" : "Approve"}
                </button>
                <button type="button" className="cm-btn" disabled={busy === row.id} aria-label={`Revoke ${row.requester.name} for ${subject}`} onClick={() => void decide(row, "revoke")}>
                  Revoke
                </button>
              </div>
            </li>
            );
          })}
        </ul>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p className="cm-error" role="alert">{error}</p>}
    </section>
  );
}

export function BreedingAgentsPage() {
  return (
    <div className="st-page">
      <StallionsNav signedIn title="Agent requests" lead="Approve or revoke a farm's request to prepare a stallion breeding report." />
      <StallionAdminNav />
      <BreedingAgentQueue />
    </div>
  );
}
