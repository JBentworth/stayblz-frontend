import { useEffect, useState } from "react";
import { errorText } from "../components/community/api";
import { CLAIM_LABEL, care, type StaffClaim } from "./api";
import "./care.css";

/** Administration → ownership claims. Held claims that share a match key are shown together. */
export default function ClaimsQueue() {
  const [status, setStatus] = useState<"claimed_pending" | "held" | "verified" | "rejected">("claimed_pending");
  const [claims, setClaims] = useState<StaffClaim[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load(next = status) {
    return care.claims(next).then((r) => setClaims(r.claims)).catch((e) => setError(errorText(e, "Claims couldn't be loaded.")));
  }
  useEffect(() => {
    void load(status);
  }, [status]);

  async function decide(claim: StaffClaim, decision: "verify" | "reject") {
    setBusy(claim.id);
    setError("");
    try {
      await care.decide(claim.id, decision, notes[claim.id] ?? "");
      await load();
    } catch (e) {
      setError(errorText(e, "That decision couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  const groups = new Map<string, StaffClaim[]>();
  for (const claim of claims ?? []) {
    const key = claim.status === "held" ? claim.matchKey : claim.id;
    groups.set(key, [...(groups.get(key) ?? []), claim]);
  }

  return (
    <section className="care-card gx-glass" aria-labelledby="care-claims-title">
      <h2 id="care-claims-title">Ownership claims</h2>
      <div className="care-tabs" role="group" aria-label="Claim status">
        {(["claimed_pending", "held", "verified", "rejected"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
            {CLAIM_LABEL[value]}
          </button>
        ))}
      </div>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {claims === null ? <p role="status">Loading…</p> : claims.length === 0 ? <p className="care-note">Nothing in this queue.</p> : (
        [...groups.entries()].map(([key, rows]) => (
          <div key={key} className="care-invite">
            {rows.length > 1 && <p className="care-kicker">Held together</p>}
            {rows.map((claim) => (
              <article key={claim.id}>
                <strong>{claim.registrationNumber || "No number"} · {claim.breed === "quarter_horse" ? "Quarter Horse" : "Thoroughbred"}</strong>
                <p className="care-note">{claim.evidence.replaceAll("_", " ")} · {claim.registry || "No registry"}</p>
                {(claim.status === "claimed_pending" || claim.status === "held") && (
                  <div className="care-actions">
                    <label className="cm-field">
                      <span>Note</span>
                      <input value={notes[claim.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [claim.id]: e.target.value }))} />
                    </label>
                    <button type="button" className="cm-btn cm-btn-primary" disabled={busy === claim.id} onClick={() => void decide(claim, "verify")}>Verify</button>
                    <button type="button" className="cm-btn" disabled={busy === claim.id} onClick={() => void decide(claim, "reject")}>Reject</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ))
      )}
    </section>
  );
}
