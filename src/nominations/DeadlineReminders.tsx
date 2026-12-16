import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { ApiError, nominationsApi, type ExtraReminder } from "./api";
import { zonedTime } from "../appTime";
import { plusDays, todayIso } from "./format";

const HOURS = ["06:00", "08:00", "12:00", "17:00"];

function days(count: number): string[] {
  const start = todayIso();
  return Array.from({ length: count }, (_, index) => plusDays(start, index));
}

/** Auto line plus extra reminders. A preset is two taps: Add reminder, then the chip. Pass autoOn when the parent already loaded prefs. */
export default function DeadlineReminders({
  horseId,
  deadlineId,
  autoOn: autoOnProp,
}: {
  horseId: string;
  deadlineId: string;
  autoOn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ExtraReminder[]>([]);
  const [custom, setCustom] = useState(false);
  const [when, setWhen] = useState(todayIso());
  const [hour, setHour] = useState("08:00");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoOn, setAutoOn] = useState(autoOnProp ?? true);

  useEffect(() => {
    if (autoOnProp !== undefined) {
      setAutoOn(autoOnProp);
      return;
    }
    let live = true;
    nominationsApi.reminders().then((prefs) => {
      if (live) setAutoOn(prefs.enabled);
    }).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [autoOnProp]);

  useEffect(() => {
    if (!horseId.trim() || !deadlineId.trim()) return;
    let live = true;
    nominationsApi.deadlineReminders(horseId, deadlineId).then((next) => {
      if (live) setRows(next);
    }).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [horseId, deadlineId]);

  function remindAt(day: string, time: string) {
    const [year, month, date] = day.split("-").map(Number);
    const [hour, minute] = time.split(":").map(Number);
    return new Date(zonedTime(year, month, date, hour, minute)).toISOString();
  }

  async function add(input: { daysBefore?: 14 | 7 | 1; remindAt?: string; note?: string }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await nominationsApi.addReminder(horseId, deadlineId, input);
      setRows((current) => [...current, saved]);
      setOpen(false);
      setCustom(false);
      setNote("");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That reminder couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await nominationsApi.deleteReminder(horseId, deadlineId, id);
      setRows((current) => current.filter((row) => row.id !== id));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That reminder couldn't be removed.");
    }
  }

  return (
    <div className="nom-remind">
      <p className="nom-meta">{autoOn ? "Auto reminders: 14 days, 7 days, 1 day before" : "Automatic reminders are off"}</p>
      <ul className="nom-docs">
        {rows.map((row) => (
          <li key={row.id} className="nom-doc">
            <span>{row.label}{row.note ? ` · ${row.note}` : ""}</span>
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void remove(row.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setOpen(true)}>
        Add reminder
      </button>
      {error && !open ? <p className="nom-error" role="alert">{error}</p> : null}
      {open && (
        <Modal label="Add reminder" className="modal-sm gx-layer nom-modal nom-reminder-sheet" onClose={() => setOpen(false)}>
          <div className="nom-sheet">
            <DialogHead kicker="Nominations" title="Add reminder" onClose={() => setOpen(false)} />
            <div className="nom-chips" role="group" aria-label="Preset reminders">
              <button type="button" className="nom-chip" disabled={busy} onClick={() => void add({ daysBefore: 14 })}>14 days</button>
              <button type="button" className="nom-chip" disabled={busy} onClick={() => void add({ daysBefore: 7 })}>7 days</button>
              <button type="button" className="nom-chip" disabled={busy} onClick={() => void add({ daysBefore: 1 })}>1 day</button>
            </div>
            <button type="button" className="nom-btn nom-btn-quiet" aria-expanded={custom} onClick={() => setCustom((value) => !value)}>
              Custom date and time
            </button>
            {custom && (
              <div className="nom-custom">
                <p className="nom-meta">Day</p>
                <div className="nom-chips" role="group" aria-label="Day">
                  {days(14).map((iso) => (
                    <button key={iso} type="button" className="nom-chip" aria-pressed={when === iso} onClick={() => setWhen(iso)}>
                      {iso.slice(5)}
                    </button>
                  ))}
                </div>
                <p className="nom-meta">Time</p>
                <div className="nom-chips" role="group" aria-label="Time">
                  {HOURS.map((value) => (
                    <button key={value} type="button" className="nom-chip" aria-pressed={hour === value} onClick={() => setHour(value)}>
                      {value}
                    </button>
                  ))}
                </div>
                <label className="nom-field">
                  <span>Note, optional</span>
                  <textarea value={note} maxLength={200} rows={2} onChange={(event) => setNote(event.target.value)} />
                </label>
                <button type="button" className="nom-btn" disabled={busy} onClick={() => void add({ remindAt: remindAt(when, hour), note: note.trim() })}>
                  {busy ? "Saving…" : "Save reminder"}
                </button>
              </div>
            )}
            {error ? <p className="nom-error" role="alert">{error}</p> : null}
          </div>
        </Modal>
      )}
    </div>
  );
}
