import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import {
  eventMonths,
  foalingFacts,
  monthGrid,
  nextEventDay,
  nextFoalingDay,
  shiftMonth,
  type ReproCalEvent,
} from "./calendarEvents";
import { formatDay, formatDays } from "./dates";
import ReproSheet from "./ReproSheet";
import type { RecipIdentity } from "./recipLabel";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function monthLabel(month: string): string {
  return fmtDay(`${month}-01`, { month: "long", year: "numeric" }) || month;
}

function dayHeading(day: string): string {
  return formatDay(day) || day;
}

export default function ReproCalendar({
  kind,
  events,
  today,
  onViewMare,
}: {
  kind: "breeding" | "foaling";
  events: ReproCalEvent[];
  today: string;
  onViewMare?: (horseId: string, recip?: RecipIdentity | null) => void;
}) {
  const breeding = kind === "breeding";
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const [open, setOpen] = useState<ReproCalEvent | null>(null);
  const monthEvents = useMemo(() => events.filter((item) => item.day.startsWith(month)), [events, month]);
  const byDay = useMemo(() => {
    const map = new Map<string, ReproCalEvent[]>();
    for (const item of monthEvents) {
      const list = map.get(item.day) ?? [];
      list.push(item);
      map.set(item.day, list);
    }
    return map;
  }, [monthEvents]);
  const months = eventMonths(events);
  const jumpDay = breeding ? nextEventDay(events, today) : nextFoalingDay(events, today);
  const agendaDays = [...byDay.keys()].sort();
  const selectedDay = picked.startsWith(month) ? picked : monthEvents[0]?.day ?? `${month}-01`;
  const dayEvents = byDay.get(selectedDay) ?? [];

  function goMonth(next: string, day?: string) {
    setMonth(next);
    setPicked(day && day.startsWith(next) ? day : next === today.slice(0, 7) ? today : `${next}-01`);
  }

  function jumpToday() {
    goMonth(today.slice(0, 7), today);
  }

  function jumpNext() {
    if (!jumpDay) return;
    goMonth(jumpDay.slice(0, 7), jumpDay);
  }

  return (
    <section className={`rp-cal rp-cal-${kind}`} aria-labelledby={`rp-cal-${kind}-title`}>
      <header className="rp-cal-head gx-glass">
        <div>
          <p className="rp-kicker">{breeding ? "Breeding only" : "Foaling only"}</p>
          <h2 id={`rp-cal-${kind}-title`}>{breeding ? "Breeding Calendar" : "Foaling Calendar"}</h2>
          <p className="rp-muted">
            {breeding
              ? "Mare checks, breeding windows, covers, ovulation, pregnancy checks, and ET dates. Foaling dates stay on the Foaling Calendar."
              : "LIVE FOALING DATE, 10-day and 3-day reminders, and completed foalings. Breeding checks stay on the Breeding Calendar."}
          </p>
        </div>
        <span className={`rp-cal-badge${breeding ? "" : " is-foaling"}`}>{breeding ? "Breeding Calendar" : "Foaling Calendar"}</span>
      </header>

      <div className="rp-cal-toolbar">
        <div className="rp-cal-nav">
          <button type="button" className="rp-btn" onClick={() => goMonth(shiftMonth(month, -1))} aria-label="Previous month">
            Previous
          </button>
          <strong className="rp-cal-month">{monthLabel(month)}</strong>
          <button type="button" className="rp-btn" onClick={() => goMonth(shiftMonth(month, 1))} aria-label="Next month">
            Next
          </button>
        </div>
        <div className="rp-actions">
          <button type="button" className="rp-btn" onClick={jumpToday}>Today</button>
          <button type="button" className="rp-btn is-primary" onClick={jumpNext} disabled={!jumpDay}>
            {breeding ? "Next event" : "Next Foaling"}
          </button>
        </div>
        {!breeding && months.length ? (
          <label className="rp-cal-season">
            Foaling months
            <select
              aria-label="Foaling months"
              value={months.includes(month) ? month : ""}
              onChange={(event) => {
                const next = event.target.value;
                if (next) goMonth(next);
              }}
            >
              <option value="">Jump to a foaling month</option>
              {months.map((item) => (
                <option key={item} value={item}>{monthLabel(item)}</option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {events.length === 0 ? (
        <p className="rp-muted rp-cal-empty">
          {breeding
            ? "No breeding events yet. Mare checks, covers, ovulation, pregnancy checks, and breeding reminders will show here."
            : "No foaling events yet. Expected foaling dates, 10-day and 3-day reminders, and completed foalings will show here."}
        </p>
      ) : null}

      <div className="rp-cal-desktop">
        <div className="rp-cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((name) => <span key={name}>{name}</span>)}
        </div>
        <div className="rp-cal-grid" role="grid" aria-label={`${breeding ? "Breeding" : "Foaling"} month`}>
          {monthGrid(month).map((cell) => {
            const rows = byDay.get(cell.iso) ?? [];
            const extra = Math.max(0, rows.length - 2);
            return (
              <button
                key={cell.iso}
                type="button"
                role="gridcell"
                className={[
                  "rp-cal-day",
                  cell.inMonth ? "" : "is-out",
                  cell.iso === selectedDay ? "is-on" : "",
                  cell.iso === today ? "is-today" : "",
                  rows.some((item) => item.highlight) ? "is-live" : "",
                  rows.length ? "is-marked" : "",
                ].filter(Boolean).join(" ")}
                aria-pressed={cell.iso === selectedDay}
                aria-label={`${dayHeading(cell.iso)}${rows.length ? `, ${rows.length} event${rows.length === 1 ? "" : "s"}` : ""}`}
                onClick={() => {
                  if (!cell.inMonth) goMonth(cell.iso.slice(0, 7), cell.iso);
                  else setPicked(cell.iso);
                }}
              >
                <span className="rp-cal-num">{Number(cell.iso.slice(-2))}</span>
                <span className="rp-cal-chips">
                  {rows.slice(0, 2).map((item) => (
                    <span key={item.id} className={`rp-cal-chip${item.highlight ? " is-live" : ""}`}>
                      {item.mareName}
                    </span>
                  ))}
                  {extra > 0 ? <span className="rp-cal-more">+{extra}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className="rp-cal-daylist">
          <h3>{dayHeading(selectedDay)}</h3>
          {dayEvents.length ? (
            <ul className="rp-list">
              {dayEvents.map((item) => (
                <li key={item.id}>
                  <EventCard event={item} kind={kind} onOpen={() => setOpen(item)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rp-muted">{monthEvents.length ? "Nothing on this day. Pick a marked day." : "Nothing this month."}</p>
          )}
        </div>
      </div>

      <div className="rp-cal-agenda">
        {agendaDays.length ? (
          agendaDays.map((day) => (
            <section key={day} className="rp-cal-agenda-day">
              <h3>{dayHeading(day)}{day === today ? " · Today" : ""}</h3>
              <ul className="rp-list">
                {(byDay.get(day) ?? []).map((item) => (
                  <li key={item.id}>
                    <EventCard event={item} kind={kind} onOpen={() => setOpen(item)} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="rp-muted">{events.length ? `Nothing this month. Use ${breeding ? "Next event" : "Next Foaling"} or the month arrows to find dates.` : null}</p>
        )}
      </div>

      {open ? (
        <ReproSheet title={open.title} label={`${breeding ? "Breeding" : "Foaling"} event`} onClose={() => setOpen(null)}>
          <p className="rp-kicker">{dayHeading(open.day)}</p>
          <h3 className="rp-cal-sheet-mare">{open.mareName}</h3>
          {kind === "foaling" ? (
            <div className="rp-mare-facts">
              {foalingFacts(open).map((line) => (
                <p key={line} className={line.includes("not set") ? "rp-muted" : undefined}>{line}</p>
              ))}
            </div>
          ) : (
            <div className="rp-mare-facts">
              <p>{open.stallion ? `Stallion ${open.stallion}` : "Stallion not set yet"}</p>
              {open.method ? <p>{open.method}</p> : null}
              {open.breedDates.length ? <p>Bred {formatDays(open.breedDates)}</p> : null}
            </div>
          )}
          {open.status ? <p>Status: {open.status}</p> : null}
          {open.notes ? <p className="rp-muted">{open.notes}</p> : <p className="rp-muted">No notes on this event.</p>}
          <div className="rp-pills">
            {open.badges.map((badge) => (
              <span key={badge} className={`rp-pill${open.highlight ? " is-warn" : ""}`}>{badge}</span>
            ))}
          </div>
          <div className="rp-actions">
            {onViewMare ? (
              <button type="button" className="rp-btn is-primary" onClick={() => onViewMare(open.mareId)}>View Mare</button>
            ) : (
              <Link className="rp-btn is-primary" to={`/workspace/reproduction/mares/${open.mareId}`}>View Mare</Link>
            )}
          </div>
        </ReproSheet>
      ) : null}
    </section>
  );
}

function EventCard({
  event,
  kind,
  onOpen,
}: {
  event: ReproCalEvent;
  kind: "breeding" | "foaling";
  onOpen: () => void;
}) {
  return (
    <button type="button" className={`rp-row rp-cal-event${event.highlight ? " is-live" : ""}`} onClick={onOpen}>
      <div>
        <strong>{event.mareName}</strong>
        <p className="rp-muted">{event.title}{event.status ? ` · ${event.status}` : ""}</p>
        {kind === "foaling" ? (
          <div className="rp-mare-facts">
            {foalingFacts(event).map((line) => (
              <p key={line} className={line.includes("not set") ? "rp-muted" : undefined}>{line}</p>
            ))}
          </div>
        ) : (
          <p className="rp-muted">
            {event.stallion ? event.stallion : "Stallion not set yet"}
            {event.method ? ` · ${event.method}` : ""}
          </p>
        )}
        {event.notes ? <p className="rp-muted">{event.notes}</p> : null}
        <div className="rp-pills">
          {event.badges.map((badge) => (
            <span key={badge} className={`rp-pill${event.highlight || badge.includes("LIVE") ? " is-warn" : ""}`}>{badge}</span>
          ))}
        </div>
      </div>
    </button>
  );
}
