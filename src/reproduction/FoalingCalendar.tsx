import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import {
  eventMonths,
  firstFoalingMonth,
  foalingChipLabel,
  foalingFacts,
  monthGrid,
  nextFoalingDay,
  shiftMonth,
  type FoalingScheduleRow,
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

function showDate(day: string): string {
  return day ? formatDay(day) || day : "Not set";
}

export default function FoalingCalendar({
  events,
  schedule,
  today,
  onViewMare,
}: {
  events: ReproCalEvent[];
  schedule: FoalingScheduleRow[];
  today: string;
  onViewMare?: (horseId: string, recip?: RecipIdentity | null) => void;
}) {
  const [panel, setPanel] = useState<"month" | "schedule">("month");
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const [landed, setLanded] = useState(false);
  const [open, setOpen] = useState<ReproCalEvent | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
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
  const jumpDay = nextFoalingDay(events, today);
  const jumpMonth = jumpDay.slice(0, 7);
  const agendaDays = [...byDay.keys()].sort();
  const selectedDay = picked.startsWith(month) ? picked : monthEvents[0]?.day ?? `${month}-01`;
  const dayEvents = byDay.get(selectedDay) ?? [];
  useEffect(() => {
    if (landed || events.length === 0) return;
    const day = nextFoalingDay(events, today);
    if (day) {
      setMonth(day.slice(0, 7));
      setPicked(day);
    } else {
      setMonth(firstFoalingMonth(events, today));
    }
    setLanded(true);
  }, [events, today, landed]);
  const shown = schedule.filter((row) => {
    if (status !== "all" && row.statusKey !== status) return false;
    const hay = `${row.mareName} ${row.stallion} ${row.donorMareName ?? ""} ${row.clientName} ${row.status}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  function goMonth(next: string, day?: string) {
    setMonth(next);
    setPicked(day && day.startsWith(next) ? day : `${next}-01`);
  }

  return (
    <section className="rp-cal rp-cal-foaling" aria-labelledby="rp-cal-foaling-title">
      <header className="rp-cal-head gx-glass">
        <div>
          <p className="rp-kicker">Foaling only</p>
          <h2 id="rp-cal-foaling-title">Foaling Calendar</h2>
          <p className="rp-muted">LIVE FOALING DATE, 10-day and 3-day reminders, and the master foaling schedule. Breeding checks stay on the Breeding Calendar.</p>
        </div>
        <span className="rp-cal-badge is-foaling">Foaling Calendar</span>
      </header>

      <div className="rp-seg rp-view-toggle" role="tablist" aria-label="Foaling Calendar views">
        <button type="button" role="tab" aria-selected={panel === "month"} className={panel === "month" ? "is-on" : ""} onClick={() => setPanel("month")}>
          Month-by-Month
        </button>
        <button type="button" role="tab" aria-selected={panel === "schedule"} className={panel === "schedule" ? "is-on" : ""} onClick={() => setPanel("schedule")}>
          Master Schedule
        </button>
      </div>

      {panel === "month" ? (
        <>
          <div className="rp-cal-toolbar">
            <div className="rp-cal-nav">
              <button type="button" className="rp-btn" onClick={() => goMonth(shiftMonth(month, -1))} aria-label="Previous month">Previous</button>
              <strong className="rp-cal-month">{monthLabel(month)}</strong>
              <button type="button" className="rp-btn" onClick={() => goMonth(shiftMonth(month, 1))} aria-label="Next month">Next</button>
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn" onClick={() => goMonth(today.slice(0, 7), today)}>Today</button>
              <button
                type="button"
                className="rp-btn is-primary"
                onClick={() => jumpDay && goMonth(jumpMonth, jumpDay)}
                disabled={!jumpDay}
              >
                {jumpMonth ? `Jump to ${monthLabel(jumpMonth)}` : "Next Foaling"}
              </button>
            </div>
            {months.length ? (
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
            <p className="rp-muted rp-cal-empty">No foaling events yet. Expected foaling dates, 10-day and 3-day reminders, and completed foalings will show here.</p>
          ) : null}

          <div className="rp-cal-desktop">
            <div className="rp-cal-weekdays" aria-hidden="true">
              {WEEKDAYS.map((name) => <span key={name}>{name}</span>)}
            </div>
            <div className="rp-cal-grid" role="grid" aria-label="Foaling month">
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
                          {foalingChipLabel(item)}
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
                      <FoalingEventCard event={item} onOpen={() => setOpen(item)} />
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
                        <FoalingEventCard event={item} onOpen={() => setOpen(item)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <p className="rp-muted">{events.length ? "Nothing this month. Use Jump to the next foaling month or the month arrows." : null}</p>
            )}
          </div>
        </>
      ) : (
        <section className="rp-schedule" aria-label="Master Schedule">
          <div className="rp-schedule-filters">
            <label className="rp-field">
              Search mares
              <input
                aria-label="Search mares"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Mare, stallion, or client"
              />
            </label>
            <label className="rp-field">
              Status
              <select aria-label="Foaling status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="in_foal">In foal</option>
                <option value="foal_watch">Foal watch</option>
                <option value="foaled">Foaled</option>
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <p className="rp-muted">No mares match this search.</p>
          ) : (
            <>
              <div className="rp-schedule-table-wrap">
                <table className="rp-schedule-table">
                  <thead>
                    <tr>
                      <th>Mare</th>
                      <th>Stallion</th>
                      <th>Breed date</th>
                      <th>Due date</th>
                      <th>10-day</th>
                      <th>3-day</th>
                      <th>Countdown</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row) => (
                      <tr key={row.id}>
                        <td>
                          {onViewMare ? (
                            <button type="button" className="rp-mare-name" onClick={() => onViewMare(row.mareId)}>{row.mareName}</button>
                          ) : (
                            <Link to={`/workspace/reproduction/mares/${row.mareId}`}>{row.mareName}</Link>
                          )}
                          {row.clientMare ? <span className="rp-pill is-client">Client Mare</span> : null}
                        </td>
                        <td>
                          {row.stallion || "Stallion not set yet"}
                          {row.donorMareName ? <span className="rp-muted"> · Donor {row.donorMareName}</span> : null}
                        </td>
                        <td>{row.breedDates.length ? formatDays(row.breedDates) : "Not set"}</td>
                        <td>{showDate(row.dueDate)}</td>
                        <td>{showDate(row.reminder10)}</td>
                        <td>{showDate(row.reminder3)}</td>
                        <td>{row.countdown || "—"}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="rp-list rp-schedule-cards">
                {shown.map((row) => (
                  <li key={row.id} className="rp-card gx-glass rp-schedule-card">
                    <div className="rp-schedule-card-head">
                      <h3>{row.mareName}</h3>
                      {row.clientMare ? <span className="rp-pill is-client">Client Mare</span> : null}
                    </div>
                    <p className="rp-muted">{row.status}{row.clientName ? ` · ${row.clientName}` : ""}</p>
                    <dl className="rp-schedule-facts">
                      <div><dt>Stallion</dt><dd>{row.stallion || "Stallion not set yet"}</dd></div>
                      {row.donorMareName ? <div><dt>Donor mare</dt><dd>{row.donorMareName}</dd></div> : null}
                      <div><dt>Breed date</dt><dd>{row.breedDates.length ? formatDays(row.breedDates) : "Not set"}</dd></div>
                      <div><dt>Due date</dt><dd>{showDate(row.dueDate)}</dd></div>
                      <div><dt>10-day reminder</dt><dd>{showDate(row.reminder10)}</dd></div>
                      <div><dt>3-day reminder</dt><dd>{showDate(row.reminder3)}</dd></div>
                      <div><dt>Countdown</dt><dd>{row.countdown || "—"}</dd></div>
                    </dl>
                    {onViewMare ? (
                      <button type="button" className="rp-btn is-primary" onClick={() => onViewMare(row.mareId)}>View Mare</button>
                    ) : (
                      <Link className="rp-btn is-primary" to={`/workspace/reproduction/mares/${row.mareId}`}>View Mare</Link>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {open ? (
        <ReproSheet title={open.title} label="Foaling event" onClose={() => setOpen(null)}>
          <p className="rp-kicker">{dayHeading(open.day)}</p>
          <h3 className="rp-cal-sheet-mare">{open.mareName}</h3>
          {open.ownership === "client" ? <span className="rp-pill is-client">Client Mare</span> : null}
          <div className="rp-mare-facts">
            {foalingFacts(open).map((line) => (
              <p key={line} className={line.includes("not set") ? "rp-muted" : undefined}>{line}</p>
            ))}
          </div>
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

function FoalingEventCard({ event, onOpen }: { event: ReproCalEvent; onOpen: () => void }) {
  return (
    <button type="button" className={`rp-row rp-cal-event${event.highlight ? " is-live" : ""}`} onClick={onOpen}>
      <div>
        <strong>{event.mareName}</strong>
        {event.ownership === "client" ? <span className="rp-pill is-client">Client Mare</span> : null}
        <p className="rp-muted">{event.title}{event.status ? ` · ${event.status}` : ""}</p>
        <div className="rp-mare-facts">
          {foalingFacts(event).map((line) => (
            <p key={line} className={line.includes("not set") ? "rp-muted" : undefined}>{line}</p>
          ))}
        </div>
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
