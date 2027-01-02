import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import Brand from "../Brand";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { codeFrom, PADDOCK_NAME } from "./brand";
import { useActiveCall } from "./engine/store";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, KeyboardIcon, LinkIcon, PlusIcon } from "./icons";
import { CopyLink } from "./InfoTab";
import MeetingRow from "./MeetingRow";
import { paddockApi, type Meeting } from "./paddockApi";
import ScheduleDialog from "./ScheduleDialog";
import MiniCalendar from "./MiniCalendar";
import { addDays, addMonths, dayStart, isUpcoming, longDay, meetingStarts, monthStart, sameDay, weekStart } from "./time";
import { useNow } from "./useCall";
import { fmt, zoneParts } from "../../appTime";
type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; meetings: Meeting[] };
const startOf = (m: Meeting) => Date.parse(m.scheduledFor ?? m.createdAt);
const endOf = (m: Meeting) => startOf(m) + m.durationMinutes * 60_000;
/** One date of a meeting (a repeating meeting has many): the meeting as it looks on that date. */
interface Occurrence {
  key: string;
  at: number;
  meeting: Meeting;
  /** The meeting as the API sent it (edit the whole series, not one date). */
  source: Meeting;
}

/** /paddock — like a meeting app's home: start or join, a week of scheduled meetings, live calls and recent ones. */
export default function PaddockHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const active = useActiveCall();
  const liveCall = active?.isLive() ? active : null;
  const now = useNow(30_000);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState<"" | "now" | "link">("");
  const [actionError, setActionError] = useState("");
  const [schedule, setSchedule] = useState<{ meeting?: Meeting; day?: number } | null>(null);
  const [made, setMade] = useState<Meeting | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [day, setDay] = useState(() => dayStart(Date.now()));
  const [week, setWeek] = useState(() => weekStart(Date.now()));
  const [month, setMonth] = useState(() => monthStart(Date.now()));
  const firstName = (user?.displayName ?? "").trim().split(/\s+/)[0];
  const instantTitle = firstName ? `${firstName}'s meeting` : "My meeting";

  const fetchHome = useCallback(async (signal: AbortSignal, quiet: boolean) => {
    if (!quiet) setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    try {
      const data = await paddockApi.home(signal);
      if (!signal.aborted) setLoad({ status: "ready", meetings: data.meetings });
    } catch (error) {
      // A quiet refresh that fails keeps what's on screen.
      if (!signal.aborted && !quiet) setLoad({ status: "error", message: error instanceof Error ? error.message : "Meetings didn't load." });
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void fetchHome(controller.signal, false);
    const timer = window.setInterval(() => document.visibilityState === "visible" && void fetchHome(controller.signal, true), 20_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchHome, refresh]);

  async function create(kind: "now" | "link") {
    setBusy(kind);
    setActionError("");
    try {
      const { meeting } = await paddockApi.create({ title: instantTitle });
      if (kind === "now") navigate(`/paddock/${meeting.code}`);
      else {
        setMade(meeting);
        setRefresh((n) => n + 1);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The meeting couldn't be created. Try again.");
    } finally {
      setBusy("");
    }
  }

  function join() {
    const found = codeFrom(code);
    if (!found) return setCodeError("Enter a Paddock code like abcd-efgh, or paste the Paddock link.");
    setCodeError("");
    navigate(`/paddock/${found}`);
  }

  const meetings = useMemo(() => {
    if (load.status !== "ready") return [];
    const seen = new Set<string>();
    return load.meetings.filter((meeting) => {
      const key = meeting.id || meeting.code;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [load]);
  const live = meetings.filter((m) => m.live.count > 0).sort((a, b) => b.live.count - a.live.count);
  // Every date in view (the week strip and the month), repeating meetings on each of their dates.
  const rangeFrom = Math.min(week, weekStart(month), dayStart(day));
  const rangeTo = Math.max(addDays(week, 7), addDays(weekStart(addMonths(month, 1)), 7), addDays(day, 1));
  const occurrences = useMemo(() => {
    const out: Occurrence[] = [];
    for (const m of meetings) {
      if (!m.scheduledFor) continue;
      for (const at of meetingStarts(m, rangeFrom, rangeTo)) {
        // The date that's live right now shows under "Live now" instead.
        if (m.live.count > 0 && at === startOf(m)) continue;
        const iso = new Date(at).toISOString();
        out.push({ key: `${m.id}:${at}`, at, source: m, meeting: at === startOf(m) ? m : { ...m, scheduledFor: iso } });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }, [meetings, rangeFrom, rangeTo]);
  const counts = useMemo(() => {
    const map = new Map<number, number>();
    for (const o of occurrences) map.set(dayStart(o.at), (map.get(dayStart(o.at)) ?? 0) + 1);
    return map;
  }, [occurrences]);
  const liveIds = new Set(live.map((meeting) => meeting.id));
  const onDay = occurrences.filter((o) => sameDay(o.at, day) && !liveIds.has(o.meeting.id));
  const dayUpcoming = onDay.filter((o) => isUpcoming(o.meeting.scheduledFor, o.meeting.durationMinutes, now));
  const dayPast = onDay.filter((o) => !dayUpcoming.includes(o));
  const next = meetings
    .filter((m) => m.scheduledFor && m.live.count === 0 && startOf(m) > now && !sameDay(startOf(m), day) && !liveIds.has(m.id))
    .sort((a, b) => startOf(a) - startOf(b))
    .slice(0, 3);
  const recent = meetings
    .filter((m) => !m.scheduledFor && m.live.count === 0 && !liveIds.has(m.id))
    .sort((a, b) => Date.parse(b.lastJoinedAt ?? b.createdAt) - Date.parse(a.lastJoinedAt ?? a.createdAt))
    .slice(0, 8);
  const today = dayStart(now);

  const row = (m: Meeting, compact = false, source: Meeting = m, key: string = m.id) => (
    <MeetingRow
      key={key}
      meeting={m}
      compact={compact}
      past={!!m.scheduledFor && endOf(m) < now && m.live.count === 0}
      inCall={liveCall?.code === m.code}
      onEdit={() => setSchedule({ meeting: source })}
      onDelete={async () => {
        try {
          await paddockApi.remove(m.code);
          setRefresh((n) => n + 1);
        } catch (error) {
          setActionError(error instanceof Error ? error.message : "The meeting wasn't deleted. Try again.");
        }
      }}
    />
  );
  const pick = (at: number) => {
    setDay(dayStart(at));
    setWeek(weekStart(at));
    setMonth(monthStart(at));
  };

  return (
    <div className="pd-home">
      {liveCall && (
        <p className="pd-callout is-live" role="status">
          <span className="pd-pulse" aria-hidden="true" />
          You're in a call right now.
          <Link to={`/paddock/${liveCall.code}`} className="pd-btn is-primary is-small">
            Return to the call
          </Link>
        </p>
      )}
      <section className="pd-hero gx-glass" aria-labelledby="pd-home-title">
        <div className="pd-hero-brand">
          <span className="pd-crest" aria-hidden="true">
            <Brand />
          </span>
          <div>
            <h1 id="pd-home-title">{PADDOCK_NAME}</h1>
            <p>Video meetings for owners, trainers and their teams. Free, right in your browser.</p>
          </div>
        </div>
        {/* Two plain choices: open a Paddock yourself, or go to one with its code. */}
        <div className="pd-hero-actions pd-starts">
          <div className="pd-start" role="group" aria-labelledby="pd-start-open">
            <span className="pd-start-kicker" id="pd-start-open">
              Open a Paddock
            </span>
            <div className="pd-start-buttons">
              <button type="button" className="pd-btn is-primary pd-new" onClick={() => void create("now")} disabled={!!busy}>
                <PlusIcon /> {busy === "now" ? "Starting..." : "Start now"}
              </button>
              <button type="button" className="pd-btn is-quiet" onClick={() => setSchedule({})} disabled={!!busy}>
                <CalendarIcon /> Schedule
              </button>
              <button type="button" className="pd-btn is-quiet" onClick={() => void create("link")} disabled={!!busy}>
                <LinkIcon size={16} /> {busy === "link" ? "Creating..." : "Get a link"}
              </button>
            </div>
          </div>
          <form
            className={`pd-start pd-joinbox-wrap${codeError ? " is-invalid" : ""}`}
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <label className="pd-start-kicker" htmlFor="pd-code">
              Have a code?
            </label>
            <div className={`pd-joinbox${codeError ? " is-invalid" : ""}`}>
              <KeyboardIcon size={18} />
              <input
                id="pd-code"
                aria-label="Paddock code or link"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setCodeError("");
                }}
                placeholder="abcd-efgh or a Paddock link"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!codeError}
                aria-describedby={codeError ? "pd-code-error" : undefined}
              />
              <button type="submit" className="pd-joinbox-go" disabled={!code.trim()}>
                Go
              </button>
            </div>
          </form>
        </div>
        {codeError && (
          <p className="pd-error-text" id="pd-code-error" role="alert">
            {codeError}
          </p>
        )}
        {actionError && (
          <p className="pd-error-text" role="alert">
            {actionError}
          </p>
        )}
        <ul className="pd-hero-facts" aria-label="About Paddock calls">
          <li>Direct and private: nothing is recorded</li>
          <li>Guests knock, you let them in</li>
          <li>Share a race replay with its sound</li>
          <li>Works on phones and computers</li>
        </ul>
      </section>

      {load.status === "loading" && (
        <div className="pd-list-skeleton" role="status" aria-label="Loading meetings">
          <span />
          <span />
          <span />
        </div>
      )}
      {load.status === "error" && (
        <div className="pd-callout is-warn" role="alert">
          {load.message}
          <button type="button" className="pd-btn is-quiet is-small" onClick={() => setRefresh((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {live.length > 0 && (
        <section className="pd-section-card gx-glass pd-live-now" aria-labelledby="pd-live-title">
          <h2 id="pd-live-title">
            <span className="pd-pulse" aria-hidden="true" /> Live now
          </h2>
          <ul className="pd-cards">{live.map((m) => row(m))}</ul>
        </section>
      )}

      {load.status === "ready" && (
        <div className="pd-home-grid">
          <section className="pd-section-card gx-glass pd-agenda" aria-labelledby="pd-day-title">
            <header className="pd-agenda-head">
              <h2 id="pd-day-title">
                {sameDay(day, today) ? "Today" : longDay(day)}
                <small>{sameDay(day, today) ? longDay(day) : ""}</small>
              </h2>
              <button
                type="button"
                className="pd-btn is-quiet is-small"
                onClick={() => pick(Date.now())}
                disabled={sameDay(day, today) && week === weekStart(today) && month === monthStart(today)}
              >
                Today
              </button>
            </header>
            <div className="pd-week" role="group" aria-label="Choose a day">
              <button type="button" className="pd-icon-btn" aria-label="Previous week" onClick={() => setWeek((w) => addDays(w, -7))}>
                <ChevronLeftIcon />
              </button>
              <ol>
                {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((d) => {
                  const selected = sameDay(d, day);
                  return (
                    <li key={d}>
                      <button
                        type="button"
                        className={`pd-day${selected ? " is-selected" : ""}${sameDay(d, today) ? " is-today" : ""}`}
                        aria-pressed={selected}
                        aria-label={`${fmt(d, { weekday: "long", month: "long", day: "numeric" })}${counts.has(d) ? ", has meetings" : ""}`}
                        onClick={() => pick(d)}
                      >
                        <small>{fmt(d, { weekday: "short" }).toUpperCase()}</small>
                        <strong>{zoneParts(d).day}</strong>
                        {counts.has(d) && <i aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="pd-icon-btn" aria-label="Next week" onClick={() => setWeek((w) => addDays(w, 7))}>
                <ChevronRightIcon />
              </button>
            </div>

            {meetings.length === 0 ? (
              <div className="pd-empty">
                <span className="pd-empty-art" aria-hidden="true">
                  <CalendarIcon size={26} />
                </span>
                <h3>No meetings yet</h3>
                <p>Start one now and share the link, or schedule one for later. Meetings you're invited to show up here too.</p>
              </div>
            ) : onDay.length === 0 ? (
              <div className="pd-empty is-small">
                <p>Nothing scheduled for {sameDay(day, today) ? "today" : longDay(day)}.</p>
                {dayStart(day) >= today && (
                  <button type="button" className="pd-btn is-quiet is-small" onClick={() => setSchedule({ day: dayStart(day) + 9 * 3600_000 })}>
                    <CalendarIcon /> Schedule a meeting
                  </button>
                )}
              </div>
            ) : (
              <>
                {dayUpcoming.length > 0 && <ul className="pd-cards">{dayUpcoming.map((o) => row(o.meeting, false, o.source, o.key))}</ul>}
                {dayPast.length > 0 && (
                  <>
                    <h3 className="pd-subhead">Past</h3>
                    <ul className="pd-cards">{dayPast.map((o) => row(o.meeting, false, o.source, o.key))}</ul>
                  </>
                )}
              </>
            )}
            {next.length > 0 && (
              <div className="pd-coming">
                <h3 className="pd-subhead">Coming up</h3>
                <ul className="pd-cards is-compact">{next.map((m) => row(m, true))}</ul>
              </div>
            )}
          </section>

          <div className="pd-home-side">
            <MiniCalendar
              month={month}
              selected={day}
              today={today}
              counts={counts}
              onMonth={(m) => setMonth(m)}
              onPick={pick}
              onSchedule={(d) => setSchedule({ day: sameDay(d, today) ? undefined : d + 9 * 3600_000 })}
            />
            <section className="pd-section-card gx-glass pd-recent" aria-labelledby="pd-recent">
              <h2 id="pd-recent">Recent</h2>
              {recent.length ? (
                <ul className="pd-cards is-compact">{recent.map((m) => row(m, true))}</ul>
              ) : (
                <p className="pd-small">Meetings you start or join (that aren't scheduled) show here, so you can open them again.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {schedule && (
        <ScheduleDialog
          meeting={schedule.meeting}
          day={schedule.day}
          onClose={() => setSchedule(null)}
          onSaved={(meeting) => {
            setSchedule(null);
            setRefresh((n) => n + 1);
            if (meeting.scheduledFor) pick(Date.parse(meeting.scheduledFor));
            if (!schedule.meeting) setMade(meeting);
          }}
        />
      )}
      {made && (
        <Modal label="Your Paddock is ready" className="modal-sm gx-layer" onClose={() => setMade(null)}>
          <DialogHead kicker={PADDOCK_NAME} title="Your Paddock is ready" onClose={() => setMade(null)} />
          <div className="dlg pd-dlg">
            <p className="pd-small">Send this link to the people you want in. It works until you delete this Paddock.</p>
            <CopyLink code={made.code} />
            <div className="dlg-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setMade(null)}>
                Close
              </button>
              <Link className="btn btn-primary" to={`/paddock/${made.code}`}>
                Go in
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
