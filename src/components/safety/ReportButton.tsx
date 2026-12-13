import { useState } from "react";
import { createPortal } from "react-dom";
import { ApiError, api } from "../../api";
import { useFeatures } from "../../features/flags";
import Modal from "../Modal";
import "./report.css";

export type ReportTarget = "post" | "profile" | "message" | "listing";

const REASONS = [
  { id: "spam", label: "Spam" },
  { id: "harassment", label: "Harassment" },
  { id: "scam", label: "Scam" },
  { id: "inappropriate", label: "Inappropriate" },
  { id: "other", label: "Other" },
] as const;

/** Report control. Hidden unless FEATURE_REPORTS is on. */
export default function ReportButton({ targetType, targetId, label = "Report" }: { targetType: ReportTarget; targetId: string; label?: string }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  if (!flags.reports || !targetId) return null;
  return (
    <>
      <button type="button" className="rpt-open" onClick={() => setOpen(true)}>{label}</button>
      {open && createPortal(
        <ReportSheet targetType={targetType} targetId={targetId} onClose={() => setOpen(false)} />,
        document.body,
      )}
    </>
  );
}

function ReportSheet({ targetType, targetId, onClose }: { targetType: ReportTarget; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"] | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function send() {
    if (!reason || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/api/reports", { targetType, targetId, reason, note: note.trim() });
      setDone("Thanks. We received your report.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setError("Reporting isn't available yet. Nothing was sent.");
      } else {
        setError(caught instanceof Error ? caught.message : "The report could not be sent.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal className="rpt-sheet gx-glass gx-layer" label="Report" onClose={onClose}>
      <h2>Report</h2>
      {done ? (
        <p role="status">{done}</p>
      ) : (
        <>
          <p>Tell us what is wrong. We review reports. This does not notify the other person.</p>
          <div className="rpt-reasons" role="group" aria-label="Reason">
            {REASONS.map((item) => (
              <button key={item.id} type="button" className="rpt-reason" aria-pressed={reason === item.id} onClick={() => setReason(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <label className="rpt-note">
            Note <span>Optional</span>
            <textarea value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="rpt-send" disabled={!reason || busy} onClick={() => void send()}>
            {busy ? "Sending…" : "Send report"}
          </button>
        </>
      )}
      <button type="button" className="rpt-close" onClick={onClose}>Close</button>
    </Modal>
  );
}
