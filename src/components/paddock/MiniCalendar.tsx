import { useEffect, useRef } from "react";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "./icons";
import { addDays, addMonths, dayStart, longDay, monthName, monthStart, sameDay, weekStart } from "./time";
import { fmt, zoneParts } from "../../appTime";

/**
 * The month at a glance on the Paddock home: a dot under each day with meetings (repeating ones on every
 * date they happen). Picking a day shows it in the agenda; arrow keys move between days.
 */
export default function MiniCalendar({
  month,
  selected,
  today,
  counts,
  onMonth,
  onPick,
  onSchedule,
}: {
  /** First day of the month shown (ms). */
  month: number;
  selected: number;
  today: number;
  /** Meetings per day (key = start of the day). */
  counts: Map<number, number>;
  onMonth: (month: number) => void;
  onPick: (day: number) => void;
  onSchedule: (day: number) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const first = weekStart(month);
  const last = addDays(monthStart(addMonths(month, 1)), -1);
  const weeks = Math.round((weekStart(last) - first) / (7 * 86_400_000)) + 1;
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i));
  const heads = days.slice(0, 7).map((d) => ({
    short: fmt(d, { weekday: "narrow" }),
    long: fmt(d, { weekday: "long" }),
  }));

  // After an arrow key, keep the keyboard on the newly picked day.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(".pd-cal-day.is-selected")?.focus();
  }, [selected, month]);

  function key(e: React.KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    moved.current = true;
    onPick(addDays(selected, step));
  }

  const canSchedule = dayStart(selected) >= dayStart(today);
  return (
    <section className="pd-section-card gx-glass pd-cal" aria-labelledby="pd-cal-title">
      <header className="pd-cal-head">
        <h2 id="pd-cal-title" aria-live="polite">
          {monthName(month)}
        </h2>
        <div className="pd-cal-nav">
          <button type="button" className="pd-icon-btn" aria-label="Previous month" onClick={() => onMonth(addMonths(month, -1))}>
            <ChevronLeftIcon size={16} />
          </button>
          <button type="button" className="pd-icon-btn" aria-label="Next month" onClick={() => onMonth(addMonths(month, 1))}>
            <ChevronRightIcon size={16} />
          </button>
        </div>
      </header>
      <div className="pd-cal-grid" role="grid" aria-labelledby="pd-cal-title" ref={grid} onKeyDown={key}>
        <div className="pd-cal-row" role="row">
          {heads.map((h, i) => (
            <span key={i} className="pd-cal-wd" role="columnheader" aria-label={h.long}>
              {h.short}
            </span>
          ))}
        </div>
        {Array.from({ length: days.length / 7 }, (_, w) => (
          <div className="pd-cal-row" role="row" key={w}>
            {days.slice(w * 7, w * 7 + 7).map((d) => {
              const n = counts.get(d) ?? 0;
              const isSelected = sameDay(d, selected);
              const outside = zoneParts(d).month !== zoneParts(month).month;
              return (
                <span role="gridcell" key={d} aria-selected={isSelected}>
                  <button
                    type="button"
                    tabIndex={isSelected ? 0 : -1}
                    className={`pd-cal-day${isSelected ? " is-selected" : ""}${sameDay(d, today) ? " is-today" : ""}${outside ? " is-out" : ""}${dayStart(d) < dayStart(today) ? " is-past" : ""}`}
                    aria-label={`${fmt(d, { weekday: "long", month: "long", day: "numeric" })}${sameDay(d, today) ? ", today" : ""}${n ? `, ${n} meeting${n === 1 ? "" : "s"}` : ""}`}
                    onClick={() => onPick(d)}
                  >
                    {zoneParts(d).day}
                    {n > 0 && (
                      <span className="pd-cal-dots" aria-hidden="true">
                        {Array.from({ length: Math.min(3, n) }, (_, i) => (
                          <i key={i} />
                        ))}
                      </span>
                    )}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <button type="button" className="pd-btn is-quiet is-small pd-cal-add" onClick={() => onSchedule(selected)} disabled={!canSchedule}>
        <PlusIcon size={15} /> {canSchedule ? `Schedule on ${sameDay(selected, today) ? "today" : longDay(selected)}` : "Pick today or a later day to schedule"}
      </button>
    </section>
  );
}
