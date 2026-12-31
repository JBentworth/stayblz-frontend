import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { stallionsApi } from "./api";
import { CLAIM_STATUS_LABEL, claimConflictMessage } from "./listing";
import StallionsNav from "./StallionsNav";
import { dateText } from "./options";
import type { StallionClaim } from "./types";

/** Claims this account has sent. A pending one can be withdrawn. */
export default function MyClaims() {
  const [state, setState] = useState<{ loading: boolean; error: string; claims: StallionClaim[] }>({ loading: true, error: "", claims: [] });
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    stallionsApi
      .myClaims()
      .then((claims) => live && setState({ loading: false, error: "", claims }))
      .catch((e) => live && setState({ loading: false, error: e instanceof Error ? e.message : "Your claims couldn't be loaded.", claims: [] }));
    return () => {
      live = false;
    };
  }, [version]);

  async function withdraw(claim: StallionClaim) {
    setBusy(claim.id);
    setNotice("");
    try {
      await stallionsApi.withdrawClaim(claim.id);
      setNotice("Claim withdrawn.");
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice(claimConflictMessage(e, "That claim couldn't be withdrawn."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="st-page">
      <StallionsNav signedIn title="My claims" lead="Farms and stallions you've asked to manage. Stayblz reviews each one before anything moves." />
      {notice && (
        <p className="st-alert is-ok" role="status">
          {notice}
        </p>
      )}
      {state.loading ? (
        <p className="st-count-line" role="status">
          Loading claims…
        </p>
      ) : state.error ? (
        <div className="st-empty gx-glass" role="alert">
          <h2>Your claims couldn't be loaded.</h2>
          <p>{state.error}</p>
          <button type="button" className="btn btn-quiet" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </div>
      ) : !state.claims.length ? (
        <div className="st-empty gx-glass">
          <h2>You haven't claimed a stallion or a farm.</h2>
          <p>On an unclaimed listing, use Claim this stallion / farm. Stayblz reviews it before the horses move to you.</p>
          <Link to="/stallions" className="btn btn-primary">
            Browse stallions
          </Link>
        </div>
      ) : (
        <ul className="st-requests">
          {state.claims.map((claim) => {
            const subject = claim.scope === "farm" ? claim.farmName || "Farm" : claim.stallionName || "Stallion";
            const href = claim.stallionId ? `/stallions/${claim.stallionId}` : claim.farmId ? `/stallions/farms/${claim.farmId}` : "";
            return (
              <li key={claim.id} className="st-request gx-glass">
                <div className="st-request-head">
                  <div>
                    <h2>{href ? <Link to={href}>{subject}</Link> : subject}</h2>
                    <p className="st-muted">
                      {claim.scope === "farm" ? "Whole farm" : "This stallion"} · {dateText(claim.createdAt)}
                      {claim.roleAtFarm ? ` · ${claim.roleAtFarm}` : ""}
                    </p>
                  </div>
                  <span className={`st-tag is-${claim.status === "approved" ? "ok" : claim.status === "rejected" ? "danger" : claim.status === "pending" ? "warn" : "muted"}`}>
                    {CLAIM_STATUS_LABEL[claim.status] ?? claim.status}
                  </span>
                </div>
                {claim.decisionNote && <p className="st-muted">Stayblz: {claim.decisionNote}</p>}
                {claim.status === "pending" && (
                  <div className="st-request-actions">
                    <button type="button" className="btn btn-quiet" disabled={busy === claim.id} onClick={() => void withdraw(claim)}>
                      {busy === claim.id ? "Withdrawing…" : "Withdraw claim"}
                    </button>
                  </div>
                )}
                {claim.status === "approved" && claim.stallionId && (
                  <div className="st-request-actions">
                    <Link to={`/stallions/manage/${claim.stallionId}`} className="btn btn-primary">
                      Add photos and details
                    </Link>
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
