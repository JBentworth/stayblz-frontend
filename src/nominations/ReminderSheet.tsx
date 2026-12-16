import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { ApiError, nominationsApi, type ReminderPrefs } from "./api";

const DAYS = [
  { day: 14, label: "14 days before" },
  { day: 7, label: "7 days before" },
  { day: 2, label: "2 days before" },
  { day: 1, label: "1 day before" },
  { day: 0, label: "Day of" },
];

export default function ReminderSheet({ onClose }: { onClose: () => void }) {
  const [prefs, setPrefs] = useState<ReminderPrefs>({ enabled: true, daysBefore: [14, 7, 1], remindTrainers: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    nominationsApi
      .reminders()
      .then((next) => {
        if (!controller.signal.aborted) setPrefs(next);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.message : "Reminders couldn't be loaded.");
      });
    return () => controller.abort();
  }, []);

  function toggleDay(day: number) {
    setSaved(false);
    setPrefs((current) => {
      const has = current.daysBefore.includes(day);
      const daysBefore = has ? current.daysBefore.filter((item) => item !== day) : [...current.daysBefore, day].sort((a, b) => b - a);
      return { ...current, daysBefore };
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      await nominationsApi.saveReminders(prefs);
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Reminders couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label="Nomination reminders" className="modal-sm gx-layer nom-modal" onClose={onClose}>
      <div className="nom-sheet">
        <DialogHead kicker="Nominations" title="Alert me" onClose={onClose} />
        <p className="nom-lead">A bell on this device when a payment is coming due. Nothing is sent before 9 AM Mountain Time. No email or text.</p>
        <div className="nom-chips" role="group" aria-label="Reminders">
          <button type="button" className="nom-chip" aria-pressed={prefs.enabled} onClick={() => setPrefs((current) => ({ ...current, enabled: !current.enabled }))}>
            {prefs.enabled ? "Automatic nomination reminders on" : "Automatic nomination reminders off"}
          </button>
        </div>
        <div className="nom-chips" role="group" aria-label="How many days before">
          {DAYS.map((lead) => (
            <button key={lead.day} type="button" className="nom-chip" aria-pressed={prefs.daysBefore.includes(lead.day)} disabled={!prefs.enabled} onClick={() => toggleDay(lead.day)}>
              {lead.label}
            </button>
          ))}
        </div>
        <div className="nom-chips" role="group" aria-label="Trainers">
          <button
            type="button"
            className="nom-chip"
            aria-pressed={prefs.remindTrainers}
            disabled={!prefs.enabled}
            onClick={() => setPrefs((current) => ({ ...current, remindTrainers: !current.remindTrainers }))}
          >
            Also alert trainers
          </button>
        </div>
        {error && (
          <p className="nom-error" role="alert">
            {error}
          </p>
        )}
        <div className="nom-row-actions">
          <button type="button" className="nom-btn" onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : saved ? "Saved" : "Save alerts"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
