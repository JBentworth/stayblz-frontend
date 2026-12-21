import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { fmtDay, fmtTime } from "../appTime";
import { enteredRaces, finishField, openUpcoming, pastRaces, raceHasResult, type HorseHistory, type HorseHistoryRace, type HorsePhoto } from "../share/horseHistory";
import { displayDistance } from "../share/horseDisplay";

export function HorseHeaderPhoto({
  name,
  initials,
  photo,
}: {
  name: string;
  initials: string;
  photo: HorsePhoto | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = photo?.url && failed !== photo.url ? photo.url : "";
  return (
    <span className={`ph-photo${src ? " has-photo" : ""}`}>
      {src ? (
        <img src={src} alt={name} onError={() => setFailed(src)} />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
      {src && photo && (photo.credit || photo.sourceUrl) ? <PhotoCredit photo={photo} /> : null}
    </span>
  );
}

function PhotoCredit({ photo }: { photo: HorsePhoto }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const label = photo.credit || "Photo credit";

  useLayoutEffect(() => {
    if (!open) return;
    const button = root.current?.querySelector("button");
    if (!button) return;
    const placePopover = () => {
      const rect = button.getBoundingClientRect();
      const width = Math.min(260, window.innerWidth - 16);
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const height = 72;
      let top = rect.top - height - 6;
      if (top < 8) top = Math.min(rect.bottom + 6, window.innerHeight - height - 8);
      setPlace({ top, left, width });
    };
    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    return () => {
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className="ph-credit" ref={root}>
      <button
        type="button"
        className="ph-credit-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">ⓘ</span>
      </button>
      {open && place ? (
        <div className="ph-credit-pop" role="dialog" aria-label="Photo credit" style={{ top: place.top, left: place.left, width: place.width }}>
          <p>
            {photo.credit || "Photo credit"}
            {photo.sourceUrl ? (
              <>
                {" · "}
                <a href={photo.sourceUrl} target="_blank" rel="noreferrer">Source</a>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export default function PublicHorseHistory({
  history,
  loading,
  card,
}: {
  history: HorseHistory | null;
  loading: boolean;
  card?: { distance: string; track: string; raceDate: string; raceNumber: number | null; jockey: string; trainer: string; post: string } | null;
}) {
  const titleId = useId();
  const [playing, setPlaying] = useState<string | null>(null);
  const races = pastRaces(history);
  const entered = enteredRaces(history);
  const upcoming = openUpcoming(history);
  const cardOpen = Boolean(card?.raceNumber) && !raceHasResult(history, card?.raceDate, card?.track, card?.raceNumber ?? null);

  return (
    <section className="ph-card gx-glass ph-history" aria-labelledby={titleId}>
      <header className="ph-history-head">
        <p className="ph-kicker">Race record</p>
        <h2 id={titleId}>Past races & replays</h2>
      </header>
      {loading ? <p className="ph-quiet-note" role="status">Checking stored races…</p> : null}
      {upcoming ? <UpcomingEntry entry={upcoming} /> : null}
      {!upcoming && entered[0] ? (
        <UpcomingEntry
          entry={{
            status: "Entered",
            date: entered[0].date,
            track: entered[0].track,
            raceNumber: entered[0].raceNumber,
            distance: entered[0].distance,
            surface: entered[0].surface,
            post: "",
            jockey: entered[0].jockey,
            trainer: entered[0].trainer,
          }}
        />
      ) : null}
      {!upcoming && !entered[0] && cardOpen && card ? (
        <UpcomingEntry
          entry={{
            status: "Entered",
            date: card.raceDate,
            track: card.track,
            raceNumber: card.raceNumber,
            distance: card.distance,
            surface: "",
            post: card.post,
            jockey: card.jockey,
            trainer: card.trainer,
          }}
        />
      ) : null}
      {!loading && races.length === 0 && !upcoming && !entered[0] && !cardOpen ? (
        <p className="ph-quiet-note">No past races on file yet.</p>
      ) : null}
      {races.length ? (
        <ol className="ph-races">
          {races.map((race) => (
            <RaceRow
              key={race.id}
              race={race}
              playing={playing === race.id}
              onToggle={() => setPlaying((current) => (current === race.id ? null : race.id))}
            />
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function UpcomingEntry({ entry }: { entry: NonNullable<HorseHistory["upcoming"]> }) {
  const bits = [
    entry.date ? dayLabel(entry.date) : "",
    entry.track,
    entry.raceNumber != null ? `Race ${entry.raceNumber}` : "",
    entry.distance ? `Distance ${displayDistance(entry.distance)}` : "",
    surfaceLabel(entry.surface),
    postLabel(entry.post),
    entry.jockey ? `Jockey ${entry.jockey}` : "",
    entry.trainer ? `Trainer ${entry.trainer}` : "",
  ].filter(Boolean);
  return (
    <article className="ph-entry-now">
      <span className={`ph-pill${entry.status === "Scratched" ? " is-scratch" : ""}`}>{entry.status}</span>
      <p>
        {bits.map((bit, index) => (
          <span key={bit}>
            {index ? " · " : ""}
            <span className={/^Race |^Distance /.test(bit) ? "ph-nowrap" : undefined}>{bit}</span>
          </span>
        ))}
      </p>
    </article>
  );
}

function RaceRow({
  race,
  playing,
  onToggle,
}: {
  race: HorseHistoryRace;
  playing: boolean;
  onToggle: () => void;
}) {
  const finish = race.status === "unplaced" ? "Result not on file" : finishField(race);
  const trip = [displayDistance(race.distance), surfaceLabel(race.surface)].filter(Boolean).join(" ");
  const people = [race.jockey && `Jockey ${race.jockey}`, race.trainer && `Trainer ${race.trainer}`].filter(Boolean);
  const money = [race.purse && `Purse ${race.purse}`, race.claimingPrice && `Claim ${race.claimingPrice}`].filter(Boolean).join(" · ");
  return (
    <li className="ph-race">
      <div className="ph-race-main">
        <p className="ph-race-when">
          <span className="ph-num">{race.date ? dayLabel(race.date) : "Date not on file"}</span>
          {race.track ? <span>{race.track}</span> : null}
          {race.raceNumber != null ? <span className="ph-num ph-nowrap">Race {race.raceNumber}</span> : null}
        </p>
        <p className="ph-race-meta">
          {finish ? <span className="ph-num">{finish}</span> : null}
          {trip ? <span>{trip}</span> : null}
          {race.raceClass ? <span>{race.raceClass}</span> : null}
        </p>
        {people.length ? (
          <p className="ph-race-people">
            {people.map((bit, index) => (
              <span key={bit}>
                {index ? " · " : ""}
                <span className="ph-nowrap">{bit}</span>
              </span>
            ))}
          </p>
        ) : null}
        {money ? <p className="ph-race-money ph-num">{money}</p> : null}
      </div>
      {race.video ? (
        <div className="ph-video">
          {playing ? (
            <div className="ph-player">
              <iframe
                src={race.video.embedUrl}
                title={race.video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
              <button type="button" className="ph-quiet ph-video-close" onClick={onToggle}>
                Close video
              </button>
            </div>
          ) : (
            <button type="button" className="ph-thumb" onClick={onToggle} aria-label={`Play ${race.video.badge}`}>
              <img src={race.video.thumbnailUrl} alt="" />
              <span className="ph-play" aria-hidden="true">▶</span>
              <span className="ph-video-badge">{race.video.badge}</span>
            </button>
          )}
        </div>
      ) : (
        <p className="ph-quiet-note">No replay available</p>
      )}
    </li>
  );
}

function dayLabel(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return fmtDay(value, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return value;
}

function surfaceLabel(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function postLabel(value: string): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const time = fmtTime(value);
    return time ? `Post ${time}` : "";
  }
  return value.toLowerCase().startsWith("post") ? value : `Post ${value}`;
}
