import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, nominationsApi, type ReminderRow } from "./api";
import { dayLabel, moneyCents } from "./format";
import { NomEmpty, NomSkeleton } from "./ui";

const DAYS = [30, 14, 7, 2, 1];

function daysLeft(value: number | null) {
  if (value == null) return "";
  if (value === 0) return "Due today";
  if (value === 1) return "1 day left";
  if (value > 1) return `${value} days left`;
  return "";
}

function paidLabel(status: string) {
  if (status === "paid_stayblz" || status === "paid_manual") return "Paid";
  return "";
}

function Row({ row, onChange }: { row: ReminderRow; onChange: (next: ReminderRow) => void }) {
  const [error, setError] = useState("");
  const when = row.dueOn ? dayLabel(row.dueOn, "") : "";
  const left = daysLeft(row.daysLeft);
  const amount = row.amountCents == null ? "" : moneyCents(row.amountCents);
  const paid = paidLabel(row.status);
  const facts = [row.trackName, row.title, amount, when, left].filter(Boolean).join(" · ");

  async function save(enabled: boolean, days: number[]) {
    const previous = row.reminder;
    onChange({ ...row, reminder: { enabled, days } });
    setError("");
    try {
      const saved = await nominationsApi.saveReminderRow({ horseId: row.horseId, deadlineId: row.deadlineId, enabled, days });
      onChange({ ...row, reminder: saved });
    } catch (reason) {
      onChange({ ...row, reminder: previous });
      setError(reason instanceof ApiError ? reason.message : "That reminder couldn't be saved.");
    }
  }

  function toggleDay(day: number) {
    if (!row.reminder) return;
    const days = row.reminder.days.includes(day) ? row.reminder.days.filter((item) => item !== day) : [...row.reminder.days, day];
    void save(row.reminder.enabled, days.length ? days : row.reminder.days);
  }

  return (
    <li className="nom-remind-row gx-glass">
      <div className="nom-remind-copy">
        <strong>{row.raceName}</strong>
        <p>{facts}</p>
        {paid ? <span className="nom-badge is-paid_stayblz">{paid}</span> : null}
        {error ? <p className="nom-error" role="alert">{error}</p> : null}
      </div>
      {row.reminder ? (
        <div className="nom-remind-controls">
          <button
            type="button"
            role="switch"
            className="nom-switch"
            aria-checked={row.reminder.enabled}
            aria-label={`Reminder for ${row.raceName} ${row.title}`}
            onClick={() => void save(!row.reminder?.enabled, row.reminder?.days ?? [14, 7, 2])}
          >
            <span className="nom-switch-knob" aria-hidden="true" />
          </button>
          {row.reminder.enabled ? (
            <div className="nom-chips" role="group" aria-label={`Days before ${row.raceName} ${row.title}`}>
              {DAYS.map((day) => (
                <button key={day} type="button" className="nom-chip" aria-pressed={row.reminder?.days.includes(day)} onClick={() => toggleDay(day)}>
                  {day} {day === 1 ? "day" : "days"}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Groups({ rows, grouped, onChange }: { rows: ReminderRow[]; grouped: boolean; onChange: (next: ReminderRow) => void }) {
  if (!grouped) {
    return (
      <ul className="nom-remind-list">
        {rows.map((row) => <Row key={`${row.horseId}-${row.deadlineId}`} row={row} onChange={onChange} />)}
      </ul>
    );
  }
  const horses = [...new Map(rows.map((row) => [row.horseId, row.horseName])).entries()];
  return (
    <div className="nom-remind-groups">
      {horses.map(([id, name]) => (
        <section key={id}>
          <h3>{name}</h3>
          <ul className="nom-remind-list">
            {rows.filter((row) => row.horseId === id).map((row) => <Row key={`${row.horseId}-${row.deadlineId}`} row={row} onChange={onChange} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Upcoming nomination payments, each named, with its own reminder. */
export default function ReminderBoard() {
  const [params] = useSearchParams();
  const horse = params.get("horse") ?? "";
  const [rows, setRows] = useState<ReminderRow[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    nominationsApi
      .reminderBoard(horse)
      .then((next) => {
        if (live) setRows(next);
      })
      .catch((reason) => {
        if (!live) return;
        setRows([]);
        setError(reason instanceof ApiError ? reason.message : "Reminders couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horse, attempt]);

  function change(next: ReminderRow) {
    setRows((current) => current?.map((row) => (row.horseId === next.horseId && row.deadlineId === next.deadlineId ? next : row)) ?? null);
  }

  const upcoming = (rows ?? []).filter((row) => row.status === "due" || row.status === "paid_stayblz" || row.status === "paid_manual");
  const past = (rows ?? []).filter((row) => row.status === "missed" || row.status === "not_eligible");
  const shop = `/nominations?tab=shop${params.get("breed") ? `&breed=${encodeURIComponent(params.get("breed") ?? "")}` : ""}${params.get("track") ? `&track=${encodeURIComponent(params.get("track") ?? "")}` : ""}${horse ? `&horse=${encodeURIComponent(horse)}` : ""}`;

  return (
    <div className="nom-panel nom-remind-guide">
      <h2>Reminders</h2>
      <p className="nom-lead">Reminders for upcoming nomination payments. We'll notify you before each deadline.</p>
      {rows === null && !error ? <NomSkeleton rows={3} /> : null}
      {error ? (
        <p className="nom-error" role="alert">
          {error}{" "}
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      ) : null}
      {rows && upcoming.length === 0 ? (
        <NomEmpty title="Nothing to remind you about" action={<Link className="nom-btn nom-btn-glass" to={shop}>Shop stakes</Link>}>
          There isn't an unpaid nomination payment coming up. Browse the shop to nominate a horse.
        </NomEmpty>
      ) : null}
      {upcoming.length ? <Groups rows={upcoming} grouped={!horse} onChange={change} /> : null}
      {past.length ? (
        <details className="nom-remind-past">
          <summary>Show past/ineligible</summary>
          <Groups rows={past} grouped={!horse} onChange={change} />
        </details>
      ) : null}
    </div>
  );
}
