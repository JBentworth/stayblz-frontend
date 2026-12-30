import { useEffect, useState } from "react";
import { fetchAdminW9, isAbortError, reviewChallengeW9 } from "./api";
import { w9Pill } from "./w9Ui";
import type { ChallengeBreed, ChallengeW9 } from "./types";

export default function AdminW9Review({ onReviewed, breed }: { onReviewed: () => void; breed?: ChallengeBreed }) {
  const [rows, setRows] = useState<ChallengeW9[]>([]);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [filter, setFilter] = useState<"pending_review" | "verified" | "rejected">("pending_review");

  const load = (signal?: AbortSignal) => {
    fetchAdminW9(filter, signal, breed)
      .then((next) => {
        if (!signal?.aborted) setRows(next.submissions);
      })
      .catch((reason) => {
        if (isAbortError(reason, signal)) return;
        setError(reason instanceof Error ? reason.message : "The W-9 queue could not be loaded.");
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
      setError("Add audit notes before approving or rejecting a W-9.");
      return;
    }
    setBusyId(id);
    setError("");
    try {
      await reviewChallengeW9(id, { decision, notes: reviewNotes });
      setNotes((current) => ({ ...current, [id]: "" }));
      load();
      onReviewed();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The W-9 review could not be saved.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="sq-panel" aria-label="Admin W-9 review">
      <h2>Admin W-9 review</h2>
      <p className="sq-pool-sub">Approve or reject pending W-9 tax forms. Notes are stored on the audit trail. Only the last 4 TIN digits are shown.</p>
      <div className="sq-choice-row">
        <button type="button" className={`sq-choice${filter === "pending_review" ? " is-on" : ""}`} onClick={() => setFilter("pending_review")}>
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
      {rows.length === 0 ? <p className="sq-pool-sub">No W-9 submissions in this queue.</p> : null}
      <ul className="sq-verify-list">
        {rows.map((row) => {
          const pill = w9Pill(row.status);
          return (
            <li key={row.id} className="sq-verify-card">
              <div className="sq-pill-row">
                <strong>{row.legalName}</strong>
                <span className={`sq-pill sq-pill-${pill.tone}`}>{pill.text}</span>
              </div>
              <p className="sq-pool-sub">
                {row.taxClassification.replace(/_/g, " ")} · {row.tinType.toUpperCase()} last 4 {row.tinLast4}
              </p>
              <p className="sq-pool-sub">
                {row.addressLine1}, {row.city}, {row.state} {row.postalCode}
              </p>
              {row.status === "pending_review" ? (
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
