import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import PageLoading from "../components/ui/PageLoading";
import { ApiError, nominationsApi, scheduleHorses, type ExtraReminder, type HubTrack } from "./api";
import { dayLabel } from "./format";
import { displayTrackName, TrackBanner } from "./HubPhoto";
import TrackContacts from "./TrackContacts";
import TrackDirectory from "./TrackDirectory";

const LINKS: { key: keyof HubTrack; label: string; icon: IconName }[] = [
  { key: "conditionBook", label: "Condition book", icon: "book" },
  { key: "stallApplication", label: "Stall application", icon: "stall" },
  { key: "stakes", label: "Stakes & nominations", icon: "flag" },
  { key: "racingOffice", label: "Racing office", icon: "office" },
  { key: "website", label: "Official website", icon: "site" },
  { key: "horsemen", label: "Horsemen's office", icon: "people" },
  { key: "association", label: "Horsemen's association", icon: "badge" },
  { key: "bookkeeper", label: "Bookkeeper", icon: "book" },
];

type IconName = "site" | "book" | "stall" | "flag" | "office" | "people" | "badge" | "phone";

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

  const name = displayTrackName(track.name);
  const where = [track.city, track.state].filter(Boolean).join(", ");
  const links = LINKS.flatMap((item) => {
    const href = track[item.key];
    return typeof href === "string" && href ? [{ ...item, href }] : [];
  });
  const sources = [...new Set([track.sources?.city, track.sources?.state, track.sources?.surfaces].filter((href): href is string => !!href))];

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
      <TrackBanner name={name} place={where} photo={track.photo} />
      {links.length || track.phone ? (
        <div className="nom-quick" aria-label="Quick links">
          {links.map((link) => (
            <a key={link.href} className="nom-tile" href={link.href} target="_blank" rel="noreferrer">
              <TileIcon name={link.icon} />
              <span>{link.label}</span>
            </a>
          ))}
          {track.phone ? (
            <a className="nom-tile" href={phoneHref(track.phone)}>
              <TileIcon name="phone" />
              <span>Call {track.phone}</span>
            </a>
          ) : null}
          {track.phone ? (
            <button type="button" className="nom-tile" onClick={() => void copy(track.phone as string)}>
              <TileIcon name="phone" />
              <span>{copied ? "Copied" : "Copy number"}</span>
            </button>
          ) : null}
        </div>
      ) : null}
      <TrackContacts contacts={track.contacts} />
      <section>
        <h2>Upcoming race days</h2>
        {track.nextRaceDays.length ? (
          <ul className="nom-quiet-list">
            {track.nextRaceDays.map((day) => (
              <li key={`${day.date}-${day.slug ?? day.name ?? "day"}`}>
                <strong>{day.name ? displayTrackName(day.name) : name}</strong>
                <span>{dayLabel(day.date)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nom-fine">No race days in the next two weeks.</p>
        )}
      </section>
      <section>
        <h2>Stakes & deadlines</h2>
        {track.upcomingStakes.length ? (
          <ul className="nom-quiet-list">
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
          <p className="nom-fine">No upcoming stakes are listed.</p>
        )}
        {track.upcomingStakes.length ? <Link className="nom-text-link" to="/nominations?tab=reminders">Set a reminder</Link> : null}
      </section>
      {reminders && reminders.length ? (
        <section>
          <h2>Reminders</h2>
          <ul className="nom-quiet-list">
            {reminders.map((row) => (
              <li key={row.id}>
                <strong>{row.horse}</strong>
                <span>{[row.reminder.label, row.reminder.note].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {track.lastVerified || sources.length ? (
        <p className="nom-fine">
          {track.lastVerified ? `Last verified ${dayLabel(track.lastVerified)}` : null}
          {track.lastVerified && sources.length ? " · " : null}
          {sources.map((href, index) => (
            <span key={href}>
              {index ? " · " : null}
              <a href={href} target="_blank" rel="noreferrer">Wikipedia</a>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function TileIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    site: "M4 6h16v12H4zM4 10h16",
    book: "M6 4h11a2 2 0 0 1 2 2v14H8a2 2 0 0 0-2 2V4z",
    stall: "M4 20V9l8-5 8 5v11M9 20v-6h6v6",
    flag: "M6 20V4m0 0h11l-2 4 2 4H6",
    office: "M5 20V6h10v14M15 10h4v10M8 9h4M8 13h4",
    people: "M8 20v-2a4 4 0 0 1 8 0v2M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    badge: "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 16l-4.9 2.2.9-5.5-4-3.9 5.5-.8z",
    phone: "M7 3h4l1 4-2 1a12 12 0 0 0 6 6l1-2 4 1v4a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2z",
  };
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d={paths[name]} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
