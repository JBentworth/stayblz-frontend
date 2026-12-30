import { useEffect, useState } from "react";
import { fetchAdminVerifications, isAbortError, reviewOwnershipVerification } from "./api";
import { ownershipPill } from "./ownershipUi";
import type { ChallengeBreed, OwnershipVerification } from "./types";
import { OWNERSHIP_ROLE_LABELS, PROOF_DOCUMENT_LABELS } from "./types";

export default function AdminVerificationReview({ onReviewed, breed }: { onReviewed: () => void; breed?: ChallengeBreed }) {
  const [rows, setRows] = useState<OwnershipVerification[]>([]);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [filter, setFilter] = useState<"pending_verification" | "verified" | "rejected">("pending_verification");

  const load = (signal?: AbortSignal) => {
    fetchAdminVerifications(filter, signal, breed)
      .then((next) => {
        if (!signal?.aborted) setRows(next.verifications);
      })
      .catch((reason) => {
        if (isAbortError(reason, signal)) return;
        setError(reason instanceof Error ? reason.message : "The verification queue could not be loaded.");
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    load(controller.signal);
    return () => controller.abort();
  }, [filter, breed]);

  const review = async (id: string, decision: "verified" | "rejected") => {
    const reviewNotes = (notes[id] ?? "").trim();
    if (!reviewNotes) {
      setError("Add audit notes before approving or rejecting a verification.");
      return;
    }
    setBusyId(id);
    setError("");
    try {
      await reviewOwnershipVerification(id, { decision, notes: reviewNotes });
      setNotes((current) => ({ ...current, [id]: "" }));
      load();
      onReviewed();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The review could not be saved.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="sq-panel" aria-label="Admin verification review">
      <h2>Admin verification review</h2>
      <p className="sq-pool-sub">Approve or reject pending ownership and role packets. Notes are stored on the audit trail.</p>
      <div className="sq-choice-row">
        <button type="button" className={`sq-choice${filter === "pending_verification" ? " is-on" : ""}`} onClick={() => setFilter("pending_verification")}>
          Pending
        </button>
        <button type="button" className={`sq-choice${filter === "verified" ? " is-on" : ""}`} onClick={() => setFilter("verified")}>
          Verified
        </button>
        <button type="button" className={`sq-choice${filter === "rejected" ? " is-on" : ""}`} onClick={() => setFilter("rejected")}>
          Rejected
        </button>
      </div>
      {error ? <p className="sq-error">{error}</p> : null}
      {rows.length === 0 ? <p className="sq-pool-sub">No verifications in this queue.</p> : null}
      <ul className="sq-verify-list">
        {rows.map((row) => {
          const pill = ownershipPill(row.verificationStatus);
          return (
            <li key={row.id} className="sq-verify-card">
              <div className="sq-pill-row">
                <strong>
                  {OWNERSHIP_ROLE_LABELS[row.role]} · {row.legalEntityName || "Unnamed entity"}
                </strong>
                <span className={`sq-pill sq-pill-${pill.tone}`}>{pill.text}</span>
              </div>
              <p className="sq-pool-sub">
                {PROOF_DOCUMENT_LABELS[row.proofDocumentType]} · {row.documentReference}
              </p>
              <p className="sq-pool-sub">Race-record match: {row.raceRecordMatchStatus.replace(/_/g, " ")}</p>
              {row.verificationStatus === "pending_verification" ? (
                <>
                  <label>
                    Audit notes
                    <textarea
                      value={notes[row.id] ?? ""}
                      onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))}
                      rows={3}
                    />
                  </label>
                  <div className="sq-choice-row">
                    <button type="button" className="sq-primary" disabled={busyId === row.id} onClick={() => void review(row.id, "verified")}>
                      Approve
                    </button>
                    <button type="button" className="sq-choice" disabled={busyId === row.id} onClick={() => void review(row.id, "rejected")}>
                      Reject
                    </button>
                  </div>
                </>
              ) : row.reviewNotes ? (
                <p className="sq-pool-sub">Review notes: {row.reviewNotes}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
