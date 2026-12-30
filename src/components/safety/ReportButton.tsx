import { useState } from "react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { useFeatures } from "../../features/flags";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import "./report.css";

const REASONS = [
  { id: "spam", label: "Spam" },
  { id: "harassment", label: "Harassment" },
  { id: "scam", label: "Scam" },
  { id: "inappropriate", label: "Inappropriate" },
  { id: "other", label: "Other" },
] as const;

type TargetType = "post" | "profile" | "message" | "listing" | "user";

/** Report a post, message, listing, or person. Hidden unless the API turns reports on. */
export default function ReportButton({
  targetType,
  targetId,
  label = "Report",
}: {
  targetType: TargetType;
  targetId: string;
  label?: string;
}) {
  const flags = useFeatures();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"]>("spam");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  if (!flags.reports || !user || !targetId) return null;

  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/api/reports", { targetType, targetId, reason, note });
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The report could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="sf-report-btn" onClick={() => { setOpen(true); setDone(false); setError(""); }}>
        {label}
      </button>
      {open && (
        <Modal label="Report" onClose={() => setOpen(false)} className="gx-layer">
          <DialogHead title="Report" onClose={() => setOpen(false)} />
          {done ? (
            <p className="sf-report-copy">Thanks. Stayblz will review this report.</p>
          ) : (
            <div className="sf-report-sheet">
              <p className="sf-report-copy">Tell us what is wrong. An admin reviews every report.</p>
              <div className="sf-report-reasons" role="group" aria-label="Reason">
                {REASONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={reason === item.id ? "is-on" : undefined}
                    onClick={() => setReason(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="sf-report-note">
                Optional note
                <textarea value={note} maxLength={1000} rows={3} onChange={(e) => setNote(e.target.value)} />
              </label>
              {error ? <p className="form-error" role="alert">{error}</p> : null}
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void send()}>
                {busy ? "Sending…" : "Send report"}
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
