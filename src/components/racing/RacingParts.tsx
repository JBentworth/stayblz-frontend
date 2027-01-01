import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../../api";
import SectionNav from "../SectionNav";
import { conditionLabels, currencySymbol, odds, ordinal, payout, raceFacts, raceTitle, shiftDate, dateLabel, todayISO } from "./format";
import type { Race, Runner } from "./types";
import "./racing.css";
import SaddleTowel from "../SaddleTowel";
import AiLaunch from "../../ai/AiLaunch";
import { useFeatures } from "../../features/flags";

export const racingLinks = [
  { to: "/dashboard", label: "Overview" },
  { to: "/stayblz-data/entries", label: "Entries" },
  { to: "/stayblz-data/results", label: "Results" },
  { to: "/workouts", label: "Workouts" },
  { to: "/nominations?tab=shop", label: "Stakes" },
  { to: "/stayblz-data?tab=stats", label: "Leaders" },
  { to: "/pps", label: "PPs" },
];

export function racingNavLinks(pps: boolean) {
  return pps ? racingLinks : racingLinks.filter((link) => link.to !== "/pps");
}

export function RacingHead({ eyebrow, title, sub, actions }: { eyebrow: string; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  const flags = useFeatures();
  return (
    <>
      <header className="page-head rc-head">
        <div>
          <div className="eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {actions && <div className="rc-head-actions">{actions}</div>}
      </header>
      <SectionNav label="Racing pages" links={racingNavLinks(flags.pps)} />
    </>
  );
}

type LoadState<T> = { data: T | null; loading: boolean; error: string; missing: boolean };
/**
 * Loads one API path. Keeps the last good data visible while reloading, ignores late
 * replies after the path changed, and separates "not published" (404) from errors.
 */
export function useRacing<T>(path: string | null) {
  const [state, setState] = useState<LoadState<T>>({ data: null, loading: !!path, error: "", missing: false });
  const [attempt, setAttempt] = useState(0);
  const current = useRef(path);
  useEffect(() => {
    current.current = path;
    if (!path) return;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "", missing: false }));
    api
      .get<T>(path, { signal: controller.signal })
      .then((data) => {
        if (current.current === path) setState({ data, loading: false, error: "", missing: false });
      })
      .catch((reason) => {
        if (controller.signal.aborted || current.current !== path) return;
        if (reason instanceof ApiError && reason.status === 404)
          setState({ data: null, loading: false, error: "", missing: true });
        else
          setState((s) => ({
            ...s,
            loading: false,
            error: reason instanceof Error ? reason.message : "Racing data could not be loaded.",
          }));
      });
    return () => controller.abort();
  }, [path, attempt]);
  return { ...state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

export function LoadNotice({ loading, error, retry, label = "Loading racing data…" }: { loading: boolean; error: string; retry: () => void; label?: string }) {
  if (error)
    return (
      <div className="form-error rc-error" role="alert">
        {error}{" "}
        <button type="button" className="btn btn-quiet" onClick={retry}>
          Try again
        </button>
      </div>
    );
  if (loading)
    return (
      <div className="rc-skeleton" aria-busy="true">
        <p className="sr-only" role="status">
          {label}
        </p>
        <span />
        <span />
        <span />
      </div>
    );
  return null;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rc-empty">
      <span aria-hidden="true">✦</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}

function monthCells(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
  for (let day = 1; day <= count; day++) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  return cells;
}

/** Glass date control. The browser's calendar input is not used. */
function GlassDate({ date, onChange, racingDates }: { date: string; onChange: (date: string) => void; racingDates?: Set<string> }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(date.slice(0, 7));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setMonth(date.slice(0, 7)), [date]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const shiftMonth = (step: number) => {
    const [year, monthNumber] = month.split("-").map(Number);
    const next = new Date(Date.UTC(year, monthNumber - 1 + step, 1));
    setMonth(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`);
  };
  const monthName = new Date(month + "-01T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="rc-date-pick" ref={box}>
      <button type="button" className="rc-date-btn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}>
        {dateLabel(date, "short")}
      </button>
      {open && (
        <div className="rc-cal" role="dialog" aria-label="Choose a date">
          <div className="rc-cal-bar">
            <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
            <strong>{monthName}</strong>
            <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
          </div>
          <div className="rc-cal-grid">
            {monthCells(month).map((day, index) =>
              day ? (
                <button
                  key={day}
                  type="button"
                  className={`${day === date ? "is-current" : ""}${racingDates?.has(day) ? " has-racing" : ""}`}
                  aria-pressed={day === date}
                  aria-label={dateLabel(day)}
                  onClick={() => {
                    onChange(day);
                    setOpen(false);
                  }}
                >
                  {Number(day.slice(8))}
                </button>
              ) : (
                <span key={`pad-${index}`} />
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Previous/next day buttons plus a glass date button. Dates with racing are marked in the strip. */
export function DateNav({ date, onChange, racingDates }: { date: string; onChange: (date: string) => void; racingDates?: Set<string> }) {
  const strip = Array.from({ length: 7 }, (_, i) => shiftDate(date, i - 3));
  return (
    <div className="rc-datenav">
      <button type="button" className="rc-day-step" onClick={() => onChange(shiftDate(date, -1))} aria-label="Previous day">
        ‹
      </button>
      <ol className="rc-strip" aria-label="Nearby days">
        {strip.map((day) => (
          <li key={day}>
            <button
              type="button"
              className={`rc-strip-day${day === date ? " is-current" : ""}${racingDates?.has(day) ? " has-racing" : ""}`}
              aria-pressed={day === date}
              aria-label={`${dateLabel(day)}${racingDates?.has(day) ? " (racing)" : ""}`}
              onClick={() => onChange(day)}
            >
              <small>{new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}</small>
              <strong>{Number(day.slice(8))}</strong>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="rc-day-step" onClick={() => onChange(shiftDate(date, 1))} aria-label="Next day">
        ›
      </button>
      <GlassDate date={date} onChange={onChange} racingDates={racingDates} />
      {date !== todayISO() && (
        <button type="button" className="btn btn-quiet rc-today" onClick={() => onChange(todayISO())}>
          Today
        </button>
      )}
    </div>
  );
}

const personLink = (person: Runner["jockey"]) =>
  person ? <Link to={`/stayblz-data?tab=stats&q=${encodeURIComponent(person.name)}`}>{person.name}</Link> : <span className="rc-muted">—</span>;

/** Entries (before the race) or the result chart (once official). */
export function RaceView({ race, compact = false, card }: { race: Race; compact?: boolean; card?: { track: string; date: string } }) {
  const runners = race.runners ?? [];
  const official = race.status === "official";
  const rider = race.breed === "harness" ? "Driver" : "Jockey";
  return (
    <section className={`rc-race status-${race.status}`} aria-labelledby={`race-${race.id}`}>
      <header className="rc-race-head">
        <div className="rc-race-num" aria-hidden="true">
          {race.number}
        </div>
        <div>
          <h2 id={`race-${race.id}`}>
            {compact ? (
              <Link
                to={
                  card?.date || card?.track
                    ? `/stayblz-data?${new URLSearchParams({
                        ...(card?.date ? { date: card.date } : {}),
                        ...(card?.track ? { track: card.track } : {}),
                        race: String(race.number),
                      }).toString()}`
                    : `/racing/races/${race.id}`
                }
              >
                {raceTitle(race)}
              </Link>
            ) : (
              raceTitle(race)
            )}
          </h2>
          <p className="rc-facts">
            {race.postTime && <span>Post {race.postTime}</span>}
            {raceFacts(race).map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
            <span className={`rc-status rc-status-${race.status}`}>
              {official ? "Official" : race.status === "cancelled" ? "Cancelled" : "Entries"}
            </span>
          </p>
          {race.conditions && <p className="rc-conditions">{race.conditions}</p>}
          <AiLaunch
            tool="race-briefing"
            label="AI Race Briefing"
            prefill={{
              race: race.name || "",
              raceNumber: String(race.number),
              track: card?.track ?? "",
              date: card?.date ?? "",
              distance: race.distance,
              raceClass: race.type,
              surface: race.surface,
              runners: String(race.runnerCount),
              mode: race.status === "official" ? "post_race" : "pre_race",
              raceId: race.id,
              source: "entries-results",
            }}
          />
        </div>
      </header>
      {!runners.length ? (
        <p className="rc-muted">No runners have been published for this race yet.</p>
      ) : (
        <div className="table-wrap rc-table-wrap">
          <table className="data rc-table">
            <caption className="sr-only">{official ? "Result" : "Entries"} for {raceTitle(race)}</caption>
            <thead>
              <tr>
                {official && <th scope="col">Fin</th>}
                <th scope="col">#</th>
                <th scope="col">Horse</th>
                <th scope="col">{rider}</th>
                <th scope="col">Trainer</th>
                {!compact && <th scope="col">Owner</th>}
                <th scope="col">Wgt</th>
                {official ? (
                  <>
                    <th scope="col">Lengths</th>
                    <th scope="col">Odds</th>
                  </>
                ) : (
                  <th scope="col">M/L</th>
                )}
              </tr>
            </thead>
            <tbody>
              {runners.map((runner) => (
                <tr key={runner.id} className={runner.scratched ? "is-scratched" : runner.finish === 1 ? "is-winner" : undefined}>
                  {official && <td>{runner.scratched ? "SCR" : ordinal(runner.finish)}</td>}
                  <td>
                    <SaddleTowel program={runner.program} />
                  </td>
                  <td>
                    <Link to={`/h/${encodeURIComponent(runner.horse.id)}`} className="rc-horse">
                      {runner.horse.name}
                      {runner.horse.country && <small> ({runner.horse.country})</small>}
                    </Link>
                    {runner.scratched && (
                      <small className="rc-scratch">Scratched{runner.scratchReason ? ` · ${runner.scratchReason}` : ""}</small>
                    )}
                    {!compact && (runner.horse.sire || runner.horse.dam) && (
                      <small className="rc-pedigree">
                        {runner.horse.sire || "?"} – {runner.horse.dam || "?"}
                      </small>
                    )}
                    {official && runner.comment && <small className="rc-pedigree">{runner.comment}</small>}
                  </td>
                  <td>{personLink(runner.jockey)}</td>
                  <td>{personLink(runner.trainer)}</td>
                  {!compact && <td>{personLink(runner.owner)}</td>}
                  <td>{runner.weight ?? "—"}</td>
                  {official ? (
                    <>
                      <td>{runner.finish === 1 ? "—" : runner.lengths ?? "—"}</td>
                      <td>{odds(runner.odds)}</td>
                    </>
                  ) : (
                    <td>{runner.morningLine || "—"}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {official && (race.winningTime || race.condition || race.payouts.length > 0 || race.footnotes) && (
        <div className="rc-chart-foot">
          <dl className="rc-chart-facts">
            {race.winningTime && (
              <div>
                <dt>Winning time</dt>
                <dd>{race.winningTime}</dd>
              </div>
            )}
            {race.condition && (
              <div>
                <dt>Track</dt>
                <dd>{conditionLabels[race.condition] ?? race.condition}</dd>
              </div>
            )}
          </dl>
          {race.payouts.length > 0 && (
            <table className="data rc-payouts">
              <caption>
                {race.currency && race.currency !== "USD" ? `Tote dividends (${currencySymbol(race.currency)})` : "Payouts (per $2 unless stated)"}
              </caption>
              <tbody>
                {race.payouts.map((line, n) => (
                  <tr key={n}>
                    <th scope="row">{line.pool}</th>
                    <td>{line.combination}</td>
                    <td>{payout(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {race.footnotes && <p className="rc-footnotes">{race.footnotes}</p>}
        </div>
      )}
    </section>
  );
}

export function useRacingDate(search: URLSearchParams, setSearch: (next: URLSearchParams, opts?: { replace?: boolean }) => void) {
  const raw = search.get("date");
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayISO();
  const setDate = (next: string) => {
    const copy = new URLSearchParams(search);
    copy.set("date", next);
    setSearch(copy, { replace: true });
  };
  return [date, setDate] as const;
}
