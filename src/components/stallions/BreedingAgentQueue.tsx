import { useState } from "react";
import { useFeatures } from "../../features/flags";
import { errorText } from "../community/api";
import { breedingReportApi } from "./breedingReportApi";
import StallionAdminNav from "./StallionAdminNav";
import StallionsNav from "./StallionsNav";
import "../community/community-glass.css";
import "./breeding-report.css";

/** Staff approve or revoke one agent request. The API does not return a list of pending requests. */
export default function BreedingAgentQueue() {
  const flags = useFeatures();
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  if (!flags.stallionBreedingReport) return null;

  async function decide(decision: "approve" | "revoke") {
    const agentId = id.trim();
    if (!agentId) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const saved = await breedingReportApi.decideAgent(agentId, decision);
      setNotice(saved.agent.status === "approved" ? "Approved. That person can prepare the report." : "Revoked. That person can no longer open the report.");
    } catch (err) {
      setError(errorText(err, "The decision could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="br br-card gx-glass" aria-labelledby="breeding-agents">
      <h2 id="breeding-agents">Breeding report agents</h2>
      <p>
        A farm asks for access from the stallion page and receives a request id. Stayblz does not list those requests here.
        You cannot approve your own request.
      </p>
      <label className="dc-field">
        <span>Request id</span>
        <input value={id} onChange={(event) => setId(event.target.value)} autoComplete="off" />
      </label>
      <div className="br-row">
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy || !id.trim()} onClick={() => void decide("approve")}>
          {busy ? "Saving…" : "Approve request"}
        </button>
        <button type="button" className="cm-btn" disabled={busy || !id.trim()} onClick={() => void decide("revoke")}>
          Revoke access
        </button>
      </div>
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
