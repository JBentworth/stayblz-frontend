import { useEffect, useState } from "react";
import { errorText } from "../components/community/api";
import {
  CLAIM_LABEL,
  OWNERSHIP_DISCLAIMER,
  TRANSFER_STATUS_LABEL,
  care,
  type RegistryEvidenceRow,
  type StaffClaim,
  type TransferStatus,
  type OwnershipTransfer,
} from "./api";
import { evidenceConfidencePercent, evidenceKindLabel, evidenceSourceLabel } from "./evidenceDisplay";
import "./care.css";

const CLAIM_FILTERS = ["claim_pending", "held", "registry_documented", "rejected"] as const;
const TRANSFER_FILTERS: TransferStatus[] = ["both_confirmed", "staff_approved", "buyer_requested", "owner_started", "disputed", "completed", "rejected", "cancelled"];
const FILTER_LABEL: Record<TransferStatus, string> = {
  owner_started: "Owner started",
  buyer_requested: "Buyer requested",
  both_confirmed: "Staff review",
  staff_approved: "72-hour hold",
  disputed: "Frozen",
  completed: "Complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

/** Administration → ownership claims. Document matches a Jockey Club or AQHA filing. */
export default function ClaimsQueue() {
  const [status, setStatus] = useState<(typeof CLAIM_FILTERS)[number]>("claim_pending");
  const [claims, setClaims] = useState<StaffClaim[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load(next = status, signal?: AbortSignal) {
    return care.claims(next, signal).then((r) => {
      if (signal?.aborted) return;
      setClaims(r.claims ?? []);
      setError("");
    }).catch((e) => {
      if (signal?.aborted) return;
      setClaims([]);
      setError(errorText(e, "Claims couldn't be loaded."));
    });
  }
  useEffect(() => {
    const controller = new AbortController();
    setClaims(null);
    void load(status, controller.signal);
    return () => controller.abort();
  }, [status]);

  async function decide(claim: StaffClaim, decision: "document" | "reject") {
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
      <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
      <div className="care-tabs" role="group" aria-label="Claim status">
        {CLAIM_FILTERS.map((value) => (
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
                <p className="care-note">{claim.evidence.replaceAll("_", " ")} · {claim.registry || "No registry"}{claim.documentName ? ` · ${claim.documentName}` : ""}</p>
                {(claim.status === "claim_pending" || claim.status === "held") && (
                  <div className="care-actions">
                    <label className="cm-field">
                      <span>Note</span>
                      <input value={notes[claim.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [claim.id]: e.target.value }))} />
                    </label>
                    <button type="button" className="cm-btn cm-btn-primary" disabled={busy === claim.id} onClick={() => void decide(claim, "document")}>Document</button>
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

/** Administration → transfers. Approve starts the 72-hour hold. Freeze disputes it. */
export function TransfersQueue() {
  const [status, setStatus] = useState<TransferStatus>("both_confirmed");
  const [rows, setRows] = useState<OwnershipTransfer[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load(next = status, signal?: AbortSignal) {
    return care.transfers(next, signal).then((r) => {
      if (signal?.aborted) return;
      setRows(r.transfers ?? []);
      setError("");
    }).catch((e) => {
      if (signal?.aborted) return;
      setRows([]);
      setError(errorText(e, "Transfers couldn't be loaded."));
    });
  }
  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    void load(status, controller.signal);
    return () => controller.abort();
  }, [status]);

  async function decide(row: OwnershipTransfer, decision: "approve" | "reject" | "dispute") {
    setBusy(row.id);
    setError("");
    try {
      await care.decideTransfer(row.id, decision);
      await load();
    } catch (e) {
      setError(errorText(e, "That decision couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="care-card gx-glass" aria-labelledby="care-transfers-title">
      <h2 id="care-transfers-title">Ownership transfers</h2>
      <p className="care-note">{OWNERSHIP_DISCLAIMER}</p>
      <div className="care-tabs" role="group" aria-label="Transfer status">
        {TRANSFER_FILTERS.map((value) => (
          <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
            {FILTER_LABEL[value]}
          </button>
        ))}
      </div>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {rows === null ? <p role="status">Loading…</p> : rows.length === 0 ? <p className="care-note">Nothing in this queue.</p> : (
        rows.map((row) => (
          <article key={row.id} className="care-invite">
            <strong>{row.registry || "Registry"} {row.registrationNumber}</strong>
            <p className="care-note">{row.documentName || "No name on the document"} · {TRANSFER_STATUS_LABEL[row.status]}{row.hasFile ? " · proof on file" : ""}</p>
            <div className="care-actions">
              {row.status === "both_confirmed" && (
                <button type="button" className="cm-btn cm-btn-primary" disabled={busy === row.id} onClick={() => void decide(row, "approve")}>Approve</button>
              )}
              {row.status !== "completed" && row.status !== "rejected" && row.status !== "cancelled" && (
                <button type="button" className="cm-btn" disabled={busy === row.id} onClick={() => void decide(row, "reject")}>Reject</button>
              )}
              {row.status === "staff_approved" && (
                <button type="button" className="cm-btn" disabled={busy === row.id} onClick={() => void decide(row, "dispute")}>Freeze</button>
              )}
            </div>
          </article>
        ))
      )}
    </section>
  );
}

/** Filings an automatic match did not land. Confidence is 0 to 1. */
export function EvidenceQueue() {
  const [rows, setRows] = useState<RegistryEvidenceRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    care.evidence(controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setRows(r.evidence ?? []);
      setError("");
    }).catch((e) => {
      if (controller.signal.aborted) return;
      setRows([]);
      setError(errorText(e, "Evidence couldn't be loaded."));
    });
    return () => controller.abort();
  }, []);

  return (
    <section className="care-card gx-glass" aria-labelledby="care-evidence-title">
      <h2 id="care-evidence-title">Registry evidence</h2>
      <p className="care-note">Automatic matches that did not land. A confidence of 100% is a full name, number, and registry match.</p>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {rows === null ? <p role="status">Loading…</p> : rows.length === 0 ? <p className="care-note">No unmatched filings.</p> : (
        <ul className="care-timeline">
          {rows.map((row) => (
            <li key={row.id}>
              <strong>{evidenceKindLabel(row.itemType)} · {row.registry} {row.registrationNumber}</strong>
              <small>{row.ownerNameOnRecord} · {row.event} · {evidenceSourceLabel(row.source)}{row.needsReview ? " · needs review" : ""}{row.ownerMismatch ? " · owner name differs" : ""}{row.authentication ? ` · ${row.authentication}` : ""}</small>
              <small>Confidence {evidenceConfidencePercent(row.matchConfidence)}%</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
