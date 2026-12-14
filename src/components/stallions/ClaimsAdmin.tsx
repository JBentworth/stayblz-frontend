import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { stallionsApi } from "./api";
import { CLAIM_STATUS_LABEL, safeWeb } from "./listing";
import StallionAdminNav from "./StallionAdminNav";
import StallionsNav from "./StallionsNav";
import { dateText } from "./options";
import type { StallionClaim } from "./types";

const STATUSES = ["pending", "approved", "rejected", "withdrawn"] as const;

/** The queue of farm and stallion claims. Reject needs a note of at least 3 characters. */
export default function ClaimsAdmin() {
  const [params, setParams] = useSearchParams();
  const status = STATUSES.includes(params.get("status") as (typeof STATUSES)[number]) ? (params.get("status") as (typeof STATUSES)[number]) : "pending";
  const [state, setState] = useState<{ loading: boolean; error: string; claims: StallionClaim[] }>({ loading: true, error: "", claims: [] });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    stallionsApi
      .claims(status, c.signal)
      .then((data) => {
        if (!c.signal.aborted) setState({ loading: false, error: "", claims: data.claims ?? [] });
      })
      .catch((e) => {
        if (!c.signal.aborted) setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "Claims couldn't be loaded." }));
      });
    return () => c.abort();
  }, [status, version]);

  async function decide(claim: StallionClaim, decision: "approve" | "reject") {
    const note = (notes[claim.id] ?? "").trim();
    if (decision === "reject" && note.length < 3) return;
    setBusy(claim.id);
    setResult("");
    try {
      const data = await stallionsApi.decideClaim(claim.id, { decision, note });
      const horses = data.stallionCount === 1 ? "1 stallion" : `${data.stallionCount} stallions`;
      const requests = data.requestCount === 1 ? "1 breeding request" : `${data.requestCount} breeding requests`;
      setResult(decision === "approve" ? `Approved. ${horses} transferred. ${requests} moved to their board.` : `Rejected. ${horses} transferred. ${requests} moved.`);
      setVersion((v) => v + 1);
    } catch (e) {
      setResult(e instanceof Error ? e.message : "That decision couldn't be saved.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="st-page">
      <StallionsNav signedIn title="Claims" lead="Approve a claim to give the farm, or one stallion, to the person who asked. Rejecting needs a short note." />
      <StallionAdminNav />
      <div className="st-seg st-seg-wrap" role="group" aria-label="Claim status">
        {STATUSES.map((value) => (
          <button key={value} type="button" aria-pressed={status === value} onClick={() => setParams(value === "pending" ? {} : { status: value }, { replace: true })}>
            {CLAIM_STATUS_LABEL[value]}
          </button>
        ))}
      </div>
      {result && (
        <p className="st-alert is-ok" role="status">
          {result}
        </p>
      )}
      {state.loading ? (
        <p className="st-count-line" role="status">
          Loading claims…
        </p>
      ) : state.error ? (
        <div className="st-empty gx-glass" role="alert">
          <h2>Claims couldn't be loaded.</h2>
          <p>{state.error}</p>
          <button type="button" className="btn btn-quiet" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </div>
      ) : !state.claims.length ? (
        <div className="st-empty gx-glass">
          <h2>No {CLAIM_STATUS_LABEL[status].toLowerCase()} claims.</h2>
        </div>
      ) : (
        <ul className="st-requests">
          {state.claims.map((claim) => {
            const subject = claim.scope === "farm" ? claim.farmName || "Farm" : claim.stallionName || "Stallion";
            const href = claim.scope === "farm" && claim.farmId ? `/stallions/farms/${claim.farmId}` : claim.stallionId ? `/stallions/${claim.stallionId}` : "";
            const web = safeWeb(claim.website);
            const note = notes[claim.id] ?? "";
            return (
              <li key={claim.id} className="st-request gx-glass">
                <div className="st-request-head">
                  <div>
                    <h2>{href ? <Link to={href}>{subject}</Link> : subject}</h2>
                    <p className="st-muted">
                      {claim.scope === "farm" ? "Whole farm" : "One stallion"} · {claim.claimantName || "Stayblz member"} · {dateText(claim.createdAt)}
                    </p>
                  </div>
                  <span className={`st-tag is-${claim.status === "approved" ? "ok" : claim.status === "rejected" ? "danger" : "warn"}`}>{CLAIM_STATUS_LABEL[claim.status] ?? claim.status}</span>
                </div>
                <dl className="st-request-mare">
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      {claim.contactName}
                      {claim.roleAtFarm ? `, ${claim.roleAtFarm}` : ""}
                    </dd>
                  </div>
                  {claim.phone && (
                    <div>
                      <dt>Phone</dt>
                      <dd>{claim.phone}</dd>
                    </div>
                  )}
                  {claim.email && (
                    <div>
                      <dt>Email</dt>
                      <dd>{claim.email}</dd>
                    </div>
                  )}
                  {web && (
                    <div>
                      <dt>Website</dt>
                      <dd>
                        <a href={web} target="_blank" rel="noreferrer">
                          {claim.website}
                        </a>
                      </dd>
                    </div>
                  )}
                  {claim.evidence && (
                    <div>
                      <dt>Evidence</dt>
                      <dd>{claim.evidence}</dd>
                    </div>
                  )}
                  {claim.note && (
                    <div>
                      <dt>Note</dt>
                      <dd>{claim.note}</dd>
                    </div>
                  )}
                  {claim.decisionNote && (
                    <div>
                      <dt>Decision</dt>
                      <dd>{claim.decisionNote}</dd>
                    </div>
                  )}
                </dl>
                {status === "pending" && (
                  <div className="st-claim-decide">
                    <label className="st-field">
                      <span>Note (required to reject)</span>
                      <textarea rows={2} maxLength={500} value={note} disabled={busy === claim.id} onChange={(e) => setNotes((n) => ({ ...n, [claim.id]: e.target.value }))} />
                    </label>
                    <div className="st-actions">
                      <button type="button" className="btn btn-primary" disabled={busy === claim.id} onClick={() => void decide(claim, "approve")}>
                        Approve
                      </button>
                      <button type="button" className="btn btn-danger" disabled={busy === claim.id || note.trim().length < 3} onClick={() => void decide(claim, "reject")}>
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
