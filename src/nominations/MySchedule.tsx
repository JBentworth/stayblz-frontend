import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, nominationsApi, type ScheduleItem, type WindowFilter } from "./api";
import { horseLabel, inWindow, isPaid, moneyCents, paidLabel, dayLabel } from "./format";
import { FilterChips, LoadState, NomEmpty, PayActions, RaceLink } from "./ui";
import ReminderSheet from "./ReminderSheet";
import "./nominations.css";

const WINDOWS: { value: WindowFilter; label: string }[] = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "unpaid", label: "Unpaid" },
];

const EMPTY: Record<WindowFilter, { title: string; body: string }> = {
  week: {
    title: "Nothing is due in the next 7 days",
    body: "Point a horse, foal, or expected foal at a race and the next payment lines up here.",
  },
  month: {
    title: "Nothing is due this month",
    body: "Switch to Unpaid to see later payments, or open the calendar to point a horse at a race.",
  },
  unpaid: {
    title: "No unpaid nominations",
    body: "When you point a horse at a race, payments you still owe show up in this list.",
  },
};

function byDue(a: ScheduleItem, b: ScheduleItem): number {
  if (!a.dueOn && !b.dueOn) return 0;
  if (!a.dueOn) return 1;
  if (!b.dueOn) return -1;
  return a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0;
}

export default function MySchedule() {
  const [window, setWindow] = useState<WindowFilter>("week");
  const [items, setItems] = useState<ScheduleItem[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);

  useEffect(() => {
    let live = true;
    setError("");
    nominationsApi
      .mySchedule(window)
      .then((rows) => {
        if (live) setItems(rows);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "Your schedule couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [window, attempt]);

  const shown = (items ?? []).filter((item) => inWindow(item.dueOn, window, item.paymentStatus)).sort(byDue);
  const copy = EMPTY[window];

  return (
    <div className="nom">
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>My schedule</h1>
        <p className="nom-lead">Every horse you own or train, including foals, yearlings, and a mare's expected foal. You pay the association yourself.</p>
      </header>
      <div className="nom-toolbar">
        <FilterChips label="Schedule" value={window} options={WINDOWS} onChange={setWindow} />
        <div className="nom-toolbar-links">
          <Link className="nom-btn nom-btn-quiet" to="/nominations/calendar">
            Calendar
          </Link>
          <button type="button" className="nom-btn" onClick={() => setAlerts(true)}>
            Alert me
          </button>
        </div>
      </div>
      <LoadState loading={items === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {items && !shown.length && !error ? (
        <NomEmpty title={copy.title}>{copy.body}</NomEmpty>
      ) : (
        <ol className="nom-list">
          {shown.map((item) => (
            <li key={`${item.horseId}-${item.deadlineId}`} className="nom-card gx-glass">
              <div className="nom-card-main">
                <p className="nom-horse">
                  {horseLabel(item)}
                  {item.ageBand && item.ageBand !== "expected_foal" ? <span className="nom-band">{item.ageBand}</span> : null}
                </p>
                <p className="nom-race">
                  <RaceLink id={item.raceId} name={item.raceName} />
                  <span> · {item.label}</span>
                </p>
                <p className="nom-meta">
                  {dayLabel(item.dueOn)} · {moneyCents(item.amountCents)} · {paidLabel(item.paymentStatus)}
                </p>
              </div>
              {!isPaid(item.paymentStatus) && (
                <PayActions
                  horseId={item.horseId}
                  deadlineId={item.deadlineId}
                  payeeName={item.payeeName}
                  paymentUrl={item.paymentUrl}
                  howToPay={item.howToPay}
                  status={item.paymentStatus}
                  canMark
                />
              )}
            </li>
          ))}
        </ol>
      )}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
