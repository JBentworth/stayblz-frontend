import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import { dayLabel, eventGroup, eventLabel, plusDays, todayIso, type EventGroup, type EventKind } from "./format";

export type CalItem = {
  key: string;
  dueOn: string;
  title: string;
  detail: string;
  href?: string;
  tone?: "paid" | "unpaid";
  kind?: EventKind;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1 + delta, 1));
  return next.toISOString().slice(0, 7);
}

function monthGrid(key: string): { iso: string; inMonth: boolean }[] {
  const [year, month] = key.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = first.getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: { iso: string; inMonth: boolean }[] = [];
  for (let i = 0; i < start; i += 1) cells.push({ iso: plusDays(`${key}-01`, i - start), inMonth: false });
  for (let day = 1; day <= days; day += 1) cells.push({ iso: `${key}-${String(day).padStart(2, "0")}`, inMonth: true });
  while (cells.length % 7) cells.push({ iso: plusDays(cells[cells.length - 1].iso, 1), inMonth: false });
  return cells;
}

/** Month grid. Desktop shows up to two names; a phone shows colored dots and a count.
 * Pass `month` (`YYYY-MM`) and `onMonth` when the parent loads that month from the API. */
export default function MonthBoard({
  items,
  month: monthProp,
  onMonth,
}: {
  items: CalItem[];
  month?: string;
  onMonth?: (month: string) => void;
}) {
  const dates = useMemo(() => [...new Set(items.map((item) => item.dueOn))].filter(Boolean).sort(), [items]);
  const first = dates[0] ?? todayIso();
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const activeMonth = monthProp ?? (month || monthKey(first));
  function move(delta: number) {
    const next = shiftMonth(activeMonth, delta);
    setDay("");
    if (onMonth) onMonth(next);
    if (monthProp === undefined) setMonth(next);
  }
  const inMonth = dates.filter((iso) => iso.startsWith(activeMonth));
  const activeDay = day && (day.startsWith(activeMonth) || !inMonth.length) ? day : inMonth[0] ?? `${activeMonth}-01`;
  const byDay = useMemo(() => {
    const map = new Map<string, CalItem[]>();
    for (const item of items) {
      const list = map.get(item.dueOn) ?? [];
      list.push(item);
      map.set(item.dueOn, list);
    }
    return map;
  }, [items]);
  const dayItems = byDay.get(activeDay) ?? [];

  return (
    <section className="nom-month gx-glass" aria-label="Month">
      <div className="nom-month-bar">
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => move(-1)}>
          Previous
        </button>
        <h2>{fmtDay(`${activeMonth}-01`, { month: "long", year: "numeric" })}</h2>
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => move(1)}>
          Next
        </button>
      </div>
      <div className="nom-weekdays" aria-hidden="true">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="nom-days">
        {monthGrid(activeMonth).map((cell) => {
          const rows = byDay.get(cell.iso) ?? [];
          const extra = Math.max(0, rows.length - 2);
          const groups = [...new Set(rows.map((row) => eventGroup(row.kind ?? "deadline")))] as EventGroup[];
          return (
            <button
              key={cell.iso}
              type="button"
              className={`nom-day${cell.inMonth ? "" : " is-out"}${cell.iso === activeDay ? " is-on" : ""}`}
              aria-pressed={cell.iso === activeDay}
              onClick={() => setDay(cell.iso)}
            >
              <span className="nom-day-num">{Number(cell.iso.slice(-2))}</span>
              <span className="nom-day-names">
                {rows.slice(0, 2).map((row) => {
                  const kind = row.kind ?? "deadline";
                  const text = `${eventLabel(kind)} · ${row.title}`;
                  return (
                    <span key={row.key} className={`is-${eventGroup(kind)}${row.tone ? ` is-${row.tone}` : ""}`}>
                      {text}
                    </span>
                  );
                })}
                {extra > 0 ? <span className="nom-day-more">+{extra}</span> : null}
              </span>
              {rows.length > 0 ? (
                <span className="nom-day-dots">
                  {groups.map((group) => (
                    <i key={group} className={`nom-dot is-${group}`} />
                  ))}
                  <small>{rows.length}</small>
                </span>
              ) : (
                <span className="nom-day-dots nom-day-gap"> </span>
              )}
            </button>
          );
        })}
      </div>
      <ul className="nom-legend" aria-label="Event types">
        <li><i className="nom-dot is-deadlines" /> Deadlines</li>
        <li><i className="nom-dot is-trials" /> Trials</li>
        <li><i className="nom-dot is-finals" /> Finals</li>
        <li><i className="nom-dot is-stakes" /> Stakes</li>
      </ul>
      <div className="nom-day-list">
        <h3>{dayLabel(activeDay)}</h3>
        {dayItems.length ? (
          <ul>
            {dayItems.map((item) => (
              <li key={item.key} className={item.tone ? `is-${item.tone}` : undefined}>
                <span className={`nom-badge is-${eventGroup(item.kind ?? "deadline")}`}>{eventLabel(item.kind ?? "deadline")}</span>
                {item.href ? <Link className="nom-link" to={item.href}>{item.title}</Link> : <strong>{item.title}</strong>}
                {item.detail ? <span> · {item.detail}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing falls on this day. Pick a day with a marker.</p>
        )}
      </div>
    </section>
  );
}
