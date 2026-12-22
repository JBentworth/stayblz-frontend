import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import type { ScheduleItem } from "./api";
import { dayLabel, eventGroup, eventLabel, plusDays, todayIso, type EventGroup, type EventKind } from "./format";

export type CalItem = {
  key: string;
  dueOn: string;
  title: string;
  detail: string;
  href?: string;
  tone?: "paid" | "mailed" | "unpaid" | "passed";
  kind?: EventKind;
  thumb?: string;
  source?: ScheduleItem;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function shiftMonth(key: string, delta: number): string {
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

/** Today when it has a marker, otherwise the next marked day. Never an empty day 1. */
export function preferredDay(month: string, dates: string[], today = todayIso()): string {
  const inMonth = dates.filter((iso) => iso.startsWith(month)).sort();
  if (!inMonth.length) return "";
  if (today.startsWith(month)) {
    if (inMonth.includes(today)) return today;
    return inMonth.find((iso) => iso > today) ?? inMonth[inMonth.length - 1];
  }
  return inMonth[0];
}

export default function MonthBoard({
  items,
  month,
  onMonth,
  dots = false,
  dayPanel,
}: {
  items: CalItem[];
  month?: string;
  onMonth?: (month: string) => void;
  dots?: boolean;
  dayPanel?: (day: string, items: CalItem[]) => ReactNode;
}) {
  const dates = useMemo(() => [...new Set(items.map((item) => item.dueOn))].filter(Boolean).sort(), [items]);
  const today = todayIso();
  const [localMonth, setLocalMonth] = useState("");
  const [picked, setPicked] = useState("");
  const activeMonth = month || localMonth || dates[0]?.slice(0, 7) || today.slice(0, 7);
  const activeDay = picked.startsWith(activeMonth) ? picked : preferredDay(activeMonth, dates, today);
  const byDay = useMemo(() => {
    const map = new Map<string, CalItem[]>();
    for (const item of items) {
      const list = map.get(item.dueOn) ?? [];
      list.push(item);
      map.set(item.dueOn, list);
    }
    return map;
  }, [items]);
  const dayItems = activeDay ? byDay.get(activeDay) ?? [] : [];

  function move(delta: number) {
    const next = shiftMonth(activeMonth, delta);
    setPicked("");
    if (onMonth) onMonth(next);
    else setLocalMonth(next);
  }

  return (
    <section className={`nom-month gx-glass${dots ? " is-dots" : ""}`} aria-label="Month">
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
          const passed = rows.length > 0 && rows.every((row) => row.tone === "passed");
          const classes = [
            "nom-day",
            cell.inMonth ? "" : "is-out",
            cell.iso === activeDay ? "is-on" : "",
            cell.iso === today ? "is-today" : "",
            passed ? "is-passed" : "",
            rows.length ? "is-marked" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={cell.iso}
              type="button"
              className={classes}
              aria-pressed={cell.iso === activeDay}
              aria-label={`${dayLabel(cell.iso)}${rows.length ? `, ${rows.length} deadline${rows.length === 1 ? "" : "s"}` : ""}`}
              onClick={() => setPicked(cell.iso)}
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
                {!dots && extra > 0 ? <span className="nom-day-more">+{extra}</span> : null}
              </span>
              {rows.length > 0 ? (
                <span className="nom-day-dots">
                  {(dots ? rows.slice(0, 2) : groups.map((group) => rows.find((row) => eventGroup(row.kind ?? "deadline") === group)!)).map((row) => (
                    <i key={row.key} className={`nom-dot is-${eventGroup(row.kind ?? "deadline")}`} />
                  ))}
                  {dots ? <small>{rows.length}</small> : extra > 0 ? <small>+{extra}</small> : <small>{rows.length}</small>}
                </span>
              ) : (
                <span className="nom-day-dots nom-day-gap"> </span>
              )}
            </button>
          );
        })}
      </div>
      {dots ? null : (
        <ul className="nom-legend" aria-label="Event types">
          <li><i className="nom-dot is-deadlines" /> Deadlines</li>
          <li><i className="nom-dot is-trials" /> Trials</li>
          <li><i className="nom-dot is-finals" /> Finals</li>
          <li><i className="nom-dot is-stakes" /> Stakes</li>
        </ul>
      )}
      {dayPanel ? (
        dayPanel(activeDay, dayItems)
      ) : (
        <div className="nom-day-list">
          <h3>{activeDay ? dayLabel(activeDay) : "Nothing this month"}</h3>
          {dayItems.length ? (
            <ul>
              {dayItems.map((item) => (
                <li key={item.key} className={item.tone ? `is-${item.tone}` : undefined}>
                  {item.thumb ? <img className="nom-thumb" src={item.thumb} alt="" width={44} height={44} /> : null}
                  <span className={`nom-badge is-${eventGroup(item.kind ?? "deadline")}`}>{eventLabel(item.kind ?? "deadline")}</span>
                  {item.href ? <Link className="nom-link" to={item.href}>{item.title}</Link> : <strong>{item.title}</strong>}
                  {item.detail ? <span> · {item.detail}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p>{activeDay ? "Nothing falls on this day. Pick a day with a marker." : "Nothing falls in this month."}</p>
          )}
        </div>
      )}
    </section>
  );
}
