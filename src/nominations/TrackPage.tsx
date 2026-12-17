import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import { useFeatureGate } from "../features/flags";
import PageLoading from "../components/ui/PageLoading";
import { ApiError, nominationsApi, scheduleHorses, type ExtraReminder, type HubTrack } from "./api";
import { dayLabel, sourceLinkLabel } from "./format";
import { displayTrackName, TrackBanner, TrackSocial } from "./HubPhoto";
import { stateLabel } from "./TrackDirectory";
import TrackContacts from "./TrackContacts";
import TrackPhotoSheet from "./TrackPhotoSheet";
import { useReveal } from "./useReveal";
import TrackDirectory from "./TrackDirectory";
import SeasonBoard from "./SeasonBoard";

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
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  if (digits.length === 10) return `tel:+1${digits}`;
  return phone.startsWith("+") ? `tel:${phone}` : `tel:${digits}`;
}

/** US numbers read as (502) 636-4400. An extension stays on the end. */
export function formatUsPhone(phone: string): string {
  const ext = phone.match(/(?:ext\.?|x)\s*[\d, ]+$/i);
  const digits = phone.replace(/\D/g, "");
  const core = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (core.length !== 10) return phone.trim();
  const formatted = `(${core.slice(0, 3)}) ${core.slice(3, 6)}-${core.slice(6)}`;
  return ext ? `${formatted} ${ext[0].replace(/\s+/g, " ").trim()}` : formatted;
}

/** One track from GET /api/nominations/tracks/:id. Null fields stay off the page. */
export default function TrackPage() {
  const { slug = "" } = useParams();
  const { flags, ready } = useFeatureGate();
  const { user } = useAuth();
  const [track, setTrack] = useState<HubTrack | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [reminders, setReminders] = useState<HorseReminder[] | null>(null);
  const [copied, setCopied] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  useReveal(pageRef, !!track);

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
  const state = track.state ? stateLabel(track.state) : "";
  const phone = track.phone ?? "";
  const where = [track.city, state].filter(Boolean).join(", ");
  const links = LINKS.flatMap((item) => {
    const href = track[item.key];
    return typeof href === "string" && href ? [{ ...item, href }] : [];
  });
  const sources = [...new Set([track.sources?.city, track.sources?.state, track.sources?.surfaces].filter((href): href is string => !!href))];
  const canChangePhoto = flags.trackPhotoUpload && canUse(user, "admin");

  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="nom nom-track-page" ref={pageRef}>
      <Link className="nom-back" to="/nominations?tab=tracks">Tracks</Link>
      <TrackBanner name={name} place={where} state={state} photo={track.photo} />
      {canChangePhoto ? (
        <button type="button" className="nom-btn nom-photo-change" onClick={() => setPhotoOpen(true)}>
          Change photo
        </button>
      ) : null}
      {photoOpen ? (
        <TrackPhotoSheet
          trackId={track.id}
          name={name}
          hasOverride={track.photoOverride === true}
          onClose={() => setPhotoOpen(false)}
          onSaved={() => {
            setPhotoOpen(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {links.length || phone ? (
        <div className="nom-quick" aria-label="Quick links">
          {links.map((link) => (
            <a key={link.href} className="nom-tile" href={link.href} target="_blank" rel="noreferrer">
              <TileIcon name={link.icon} />
              <span>{link.label}</span>
            </a>
          ))}
          {phone ? (
            <div className="nom-tile nom-tile-call">
              <a href={phoneHref(phone)} aria-label={`Call ${formatUsPhone(phone)}`}>
                <TileIcon name="phone" />
                <span className="nom-tile-call-text">
                  <strong>Call</strong>
                  <small>{formatUsPhone(phone)}</small>
                </span>
              </a>
              <button type="button" className="nom-icon-btn" aria-label={copied ? "Number copied" : "Copy number"} onClick={() => void copy(formatUsPhone(phone))}>
                <CopyIcon />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <TrackContacts contacts={track.contacts} />
      <TrackSocial photo={track.photo} />
      {track.nextRaceDays.length ? (
        <section data-reveal="">
          <h2>Upcoming race days</h2>
          <ul className="nom-quiet-list">
            {track.nextRaceDays.map((day) => (
              <li key={`${day.date}-${day.slug ?? day.name ?? "day"}`}>
                <strong>{day.name ? displayTrackName(day.name) : name}</strong>
                <span>{dayLabel(day.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <EmptyGuide track={track} kind="days" />
      )}
      {track.seasons.length ? (
        <SeasonBoard seasons={track.seasons} defaultYear={track.defaultSeason} userId={user?.id ?? ""} />
      ) : track.upcomingStakes.length ? (
        <section data-reveal="">
          <h2>Stakes & deadlines</h2>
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
          <Link className="nom-text-link" to="/nominations?tab=reminders">Set a reminder</Link>
        </section>
      ) : (
        <EmptyGuide track={track} kind="stakes" />
      )}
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
              <a href={href} target="_blank" rel="noreferrer">{sourceLinkLabel(href)}</a>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function EmptyGuide({ track, kind }: { track: HubTrack; kind: "days" | "stakes" }) {
  const book = typeof track.conditionBook === "string" ? track.conditionBook : "";
  const stakes = typeof track.stakes === "string" ? track.stakes : "";
  const href = kind === "stakes" ? stakes || book : book || stakes;
  if (!href) return null;
  const label = href === book ? "condition book" : "stakes page";
  const lead = kind === "stakes" ? "No upcoming stakes are listed yet." : "No race days are listed for the next two weeks.";
  return (
    <section data-reveal="">
      <h2>{kind === "stakes" ? "Stakes & deadlines" : "Upcoming race days"}</h2>
      <p className="nom-fine">
        {lead}{" "}
        <a href={href} target="_blank" rel="noreferrer">Open the {label}</a>
      </p>
    </section>
  );
}

function CopyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M4 16V6a2 2 0 0 1 2-2h10" strokeLinecap="round" />
    </svg>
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
