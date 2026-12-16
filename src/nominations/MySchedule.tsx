import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError, nominationsApi, scheduleHorses, type ScheduleItem, type WindowFilter } from "./api";
import { eventGroup, eventLabel, horseLabel, inWindow, isPaid, moneyCents, paidLabel, dayLabel, type EventGroup } from "./format";
import MonthBoard, { type CalItem } from "./MonthBoard";
import { YourCopies } from "./Documents";
import DeadlineReminders from "./DeadlineReminders";
import { FilterChips, LoadState, NomEmpty, PayActions, RaceLink, TypeFilters } from "./ui";
import NominationsViews from "./NominationsViews";
import RaceSearch from "./RaceSearch";
import ReminderSheet from "./ReminderSheet";
import StakesDirectory from "./StakesDirectory";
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

let prefsInflight: Promise<boolean> | null = null;

function loadAutoReminders(): Promise<boolean> {
  if (prefsInflight) return prefsInflight;
  const pending = nominationsApi
    .reminders()
    .then((prefs) => prefs.enabled)
    .catch(() => true)
    .finally(() => {
      if (prefsInflight === pending) prefsInflight = null;
    });
  prefsInflight = pending;
  return pending;
}

function byDue(a: ScheduleItem, b: ScheduleItem): number {
  if (!a.dueOn && !b.dueOn) return 0;
  if (!a.dueOn) return 1;
  if (!b.dueOn) return -1;
  return a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0;
}

function ScheduleRow({ item, autoOn }: { item: ScheduleItem; autoOn: boolean }) {
  const [open, setOpen] = useState(false);
  const canOpen = Boolean(item.raceId || (item.deadlineId && !isPaid(item.paymentStatus)));
  return (
    <li className="nom-card gx-glass">
      <div className="nom-card-main">
        <p className="nom-horse">
          {item.eventKind !== "deadline" ? <span className={`nom-badge is-${eventGroup(item.eventKind)}`}>{eventLabel(item.eventKind)}</span> : null}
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
        {canOpen ? (
          <button type="button" className="nom-btn nom-btn-quiet" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? "Hide copies and reminders" : "Copies and reminders"}
          </button>
        ) : null}
        {open && item.raceId
          ? scheduleHorses(item).map((horse) => <YourCopies key={`${horse.id}-copies`} horseId={horse.id} raceId={item.raceId} />)
          : null}
        {open && item.deadlineId && !isPaid(item.paymentStatus)
          ? scheduleHorses(item).map((horse) => (
              <DeadlineReminders key={`${horse.id}-remind`} horseId={horse.id} deadlineId={item.deadlineId} autoOn={autoOn} />
            ))
          : null}
      </div>
      {!isPaid(item.paymentStatus) && (
        <PayActions
          raceId={item.raceId}
          horseId={scheduleHorses(item)[0]?.id ?? ""}
          deadlineId={item.deadlineId}
          payeeName={item.payeeName}
          paymentUrl={item.paymentUrl}
          howToPay={item.howToPay}
          status={item.paymentStatus}
          canMark
        />
      )}
    </li>
  );
}

export default function MySchedule() {
  const [params] = useSearchParams();
  const stakes = params.get("view") === "stakes";
  const [window, setWindow] = useState<WindowFilter>("week");
  const [items, setItems] = useState<ScheduleItem[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [types, setTypes] = useState<EventGroup[]>(["deadlines", "trials", "finals", "stakes"]);
  const [calItems, setCalItems] = useState<CalItem[] | null>(null);
  const [autoOn, setAutoOn] = useState(true);

  useEffect(() => {
    let live = true;
    loadAutoReminders().then((enabled) => {
      if (live) setAutoOn(enabled);
    });
    return () => {
      live = false;
    };
  }, []);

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

  useEffect(() => {
    if (!calendar) return;
    let live = true;
    Promise.all([nominationsApi.mySchedule("month"), nominationsApi.mySchedule("unpaid")])
      .then(([monthRows, unpaidRows]) => {
        if (!live) return;
        const seen = new Set<string>();
        const merged = [...monthRows, ...unpaidRows].filter((item) => {
          const key = `${item.horseId}-${item.deadlineId}`;
          if (seen.has(key) || !item.dueOn) return false;
          seen.add(key);
          return true;
        });
        setCalItems(
          merged.map((item) => ({
            key: `${item.horseId}-${item.deadlineId}`,
            dueOn: item.dueOn as string,
            title: `${horseLabel(item)} · ${item.raceName}`,
            detail: item.label,
            href: `/nominations/races/${item.raceId}`,
            tone: isPaid(item.paymentStatus) ? "paid" : "unpaid",
            kind: item.eventKind,
          })),
        );
      })
      .catch(() => {
        if (live) setCalItems([]);
      });
    return () => {
      live = false;
    };
  }, [calendar]);

  const shown = (items ?? [])
    .filter((item) => inWindow(item.dueOn, window, item.paymentStatus) || item.eventKind === "trial" || item.eventKind === "final" || item.eventKind === "consolation" || item.eventKind === "stakes_day")
    .filter((item) => types.includes(eventGroup(item.eventKind)))
    .sort(byDue);
  const copy = EMPTY[window];

  if (stakes) {
    return (
      <div className="nom">
        <NominationsViews current="stakes" />
        <StakesDirectory />
      </div>
    );
  }

  return (
    <div className="nom">
      <NominationsViews current="schedule" />
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>My schedule</h1>
        <p className="nom-lead">Every horse you own or train, including foals, yearlings, and a mare's expected foal. You pay the association yourself.</p>
      </header>
      <RaceSearch />
      <div className="nom-toolbar">
        <FilterChips label="Schedule" value={window} options={WINDOWS} onChange={setWindow} />
        <TypeFilters value={types} onChange={setTypes} />
        <div className="nom-toolbar-links">
          <button type="button" className="nom-chip" aria-pressed={calendar} onClick={() => setCalendar((value) => !value)}>
            Calendar
          </button>
          <button type="button" className="nom-btn" onClick={() => setAlerts(true)}>
            Alert me
          </button>
        </div>
      </div>
      <LoadState loading={items === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {calendar && calItems && <MonthBoard items={calItems.filter((item) => !item.kind || types.includes(eventGroup(item.kind)))} />}
      {calendar ? null : items && !shown.length && !error ? (
        <NomEmpty title={copy.title}>{copy.body}</NomEmpty>
      ) : (
        <ol className="nom-list">
          {shown.map((item) => (
            <ScheduleRow key={`${item.deadlineId}-${item.raceId}`} item={item} autoOn={autoOn} />
          ))}
        </ol>
      )}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
