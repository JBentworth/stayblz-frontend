import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import PageLoading from "../components/ui/PageLoading";
import { ApiError, nominationsApi, scheduleHorses, type ExtraReminder, type HubTrack } from "./api";
import { dayLabel } from "./format";
import { displayTrackName, TrackStill } from "./HubPhoto";
import TrackDirectory from "./TrackDirectory";

const LINKS: { key: keyof HubTrack; label: string }[] = [
  { key: "website", label: "Official website" },
  { key: "racingOffice", label: "Racing office" },
  { key: "horsemen", label: "Horsemen's office" },
  { key: "conditionBook", label: "Condition book" },
  { key: "stallApplication", label: "Stall application" },
  { key: "stakes", label: "Stakes schedule" },
  { key: "association", label: "Horsemen's association" },
  { key: "bookkeeper", label: "Bookkeeper" },
];

function surfaceLabel(value: string): string {
  const key = value.toLowerCase();
  if (key === "dirt") return "Dirt";
  if (key === "turf") return "Turf";
  if (key === "all-weather") return "All-weather";
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

type HorseReminder = { id: string; horse: string; reminder: ExtraReminder };

function sameName(trackName: string, track: HubTrack): boolean {
  const hay = trackName.toLowerCase();
  const name = track.name.toLowerCase();
  const id = track.id.replace(/-/g, " ");
  return hay.includes(name) || (id.length >= 4 && hay.includes(id));
}

function phoneHref(phone: string): string {
  return phone.startsWith("+") ? `tel:${phone}` : `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** One track from GET /api/nominations/tracks/:id. Null fields stay off the page. */
export default function TrackPage() {
  const { slug = "" } = useParams();
  const { flags, ready } = useFeatureGate();
  const [track, setTrack] = useState<HubTrack | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [reminders, setReminders] = useState<HorseReminder[] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!ready || !flags.nominationsHub || !slug) return;
    let live = true;
    setError("");
    setMissing(false);
    setTrack(null);
    setReminders(null);
    nominationsApi
      .hubTrack(slug)
      .then((row) => {
        if (live) setTrack(row);
      })
      .catch((reason) => {
        if (!live) return;
        const missingTrack =
          reason instanceof ApiError &&
          (reason.status === 404 || reason.code === "not_found" || reason.code === "route_not_found");
        if (missingTrack) setMissing(true);
        else setError(reason instanceof ApiError ? reason.message : "This track couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [attempt, flags.nominationsHub, ready, slug]);

  useEffect(() => {
    if (!track) return;
    let live = true;
    nominationsApi
      .mySchedule("month")
      .then((items) => {
        const pairs = items
          .filter((item) => sameName(item.trackName, track))
          .flatMap((item) => scheduleHorses(item).map((horse) => ({ horse: horse.name, horseId: horse.id, deadlineId: item.deadlineId })));
        if (!pairs.length) {
          if (live) setReminders([]);
          return;
        }
        return Promise.all(
          pairs.map((pair) =>
            nominationsApi.deadlineReminders(pair.horseId, pair.deadlineId).then((saved) =>
              saved.map((reminder) => ({ id: `${pair.horseId}-${reminder.id}`, horse: pair.horse, reminder })),
            ),
          ),
        ).then((groups) => {
          if (live) setReminders(groups.flat());
        });
      })
      .catch(() => {
        if (live) setReminders([]);
      });
    return () => {
      live = false;
    };
  }, [track]);

  if (!ready) return <PageLoading />;
  if (!flags.nominationsHub) return <Navigate to="/nominations" replace />;
  if (missing) {
    return (
      <div className="nom nom-track-page">
        <h1>That track isn't in this directory</h1>
        <p className="nom-lead">Try a different spelling, or one of these tracks.</p>
        <Link className="nom-btn nom-btn-quiet" to="/nominations?tab=tracks">Back to tracks</Link>
        <TrackDirectory suggest />
      </div>
    );
  }
  if (!track) {
    return (
      <div className="nom nom-track-page">
        {error ? (
          <p className="nom-error" role="alert">
            {error}{" "}
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </p>
        ) : (
          <p role="status">Loading this track…</p>
        )}
      </div>
    );
  }

  const links = LINKS.flatMap((item) => {
    const href = track[item.key];
    return typeof href === "string" && href ? [{ label: item.label, href }] : [];
  });
  const where = [track.city, track.state].filter(Boolean).join(", ");
  const surfaces = (track.surfaces ?? []).map(surfaceLabel);
  const sourceLinks = [...new Set([track.sources?.city, track.sources?.state, track.sources?.surfaces].filter((href): href is string => !!href))];

  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="nom nom-track-page">
      <Link className="nom-back" to="/nominations?tab=tracks">Tracks</Link>
      <TrackStill name={displayTrackName(track.name)} photo={track.photo} large />
      <header className="nom-head">
        {where ? <p className="nom-kicker">{where}</p> : null}
        <h1>{displayTrackName(track.name)}</h1>
        {surfaces.length ? <p className="nom-lead">{surfaces.join(" · ")}</p> : null}
        {track.lastVerified ? <p className="nom-lead">Last verified {dayLabel(track.lastVerified)}</p> : null}
        {sourceLinks.length ? (
          <p className="nom-credit">
            {sourceLinks.map((href, index) => (
              <span key={href}>
                {index ? " · " : null}
                <a href={href} target="_blank" rel="noreferrer">Wikipedia</a>
              </span>
            ))}
          </p>
        ) : null}
      </header>
      {links.length ? (
        <div className="nom-chips">
          {links.map((link) => (
            <a key={link.href} className={`nom-btn ${link.label === "Official website" ? "nom-btn-glass" : "nom-btn-quiet"}`} href={link.href} target="_blank" rel="noreferrer">
              {link.label}
            </a>
          ))}
        </div>
      ) : null}
      {track.phone ? (
        <div className="nom-chips">
          <a className="nom-btn" href={phoneHref(track.phone)}>Call {track.phone}</a>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void copy(track.phone as string)}>
            {copied ? "Copied" : "Copy number"}
          </button>
        </div>
      ) : null}
      <section className="nom-card gx-glass" aria-labelledby="nom-track-days">
        <h2 id="nom-track-days">Upcoming race days</h2>
        {track.nextRaceDays.length ? (
          <ul className="nom-track-days">
            {track.nextRaceDays.map((day) => (
              <li key={`${day.date}-${day.slug ?? day.name ?? "day"}`}>
                <strong>{day.name || track.name}</strong>
                <span>{dayLabel(day.date)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nom-lead">No race days are listed for the next two weeks.</p>
        )}
      </section>
      <section className="nom-card gx-glass" aria-labelledby="nom-track-deadlines">
        <h2 id="nom-track-deadlines">Nomination deadlines</h2>
        {track.upcomingStakes.length ? (
          <ul className="nom-track-days">
            {track.upcomingStakes.map((stake) => (
              <li key={stake.id || stake.name}>
                {stake.id ? <Link to={`/nominations/races/${stake.id}`}>{stake.name}</Link> : <strong>{stake.name}</strong>}
                {stake.deadlines.map((deadline) => (
                  <span key={`${deadline.id ?? deadline.label}-${deadline.dueOn}`}>
                    {[deadline.label, deadline.dueOn ? dayLabel(deadline.dueOn) : ""].filter(Boolean).join(" · ")}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="nom-lead">No upcoming stakes are listed for this track.</p>
        )}
      </section>
      {reminders && reminders.length ? (
        <section className="nom-card gx-glass" aria-labelledby="nom-track-reminders">
          <h2 id="nom-track-reminders">Reminders for my horses</h2>
          <ul className="nom-track-days">
            {reminders.map((row) => (
              <li key={row.id}>
                <strong>{row.horse}</strong>
                <span>{[row.reminder.label, row.reminder.note].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
