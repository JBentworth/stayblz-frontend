import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { afterShellBadgeIdle } from "../shellIdle";
import { claimApi } from "./api";
import {
  claimRequestText,
  filterTrainers,
  parseTrackTrainers,
  shareOrCopyClaimRequest,
  trainerIsStayblz,
  trainerStatLine,
  type ClaimRequestHorse,
  type TrackTrainerRow,
  type TrackTrainersPayload,
} from "./trainerCardRules";
import { startTrainerChat } from "./trainerChat";

const cache = new Map<string, Promise<TrackTrainersPayload | null>>();
const VISIBLE_ROWS = 8;
const TRAINER_CONCURRENCY = 1;
let trainerActive = 0;
const trainerWait: Array<() => void> = [];

function enqueueTrainers<T>(run: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      trainerActive += 1;
      run().then(resolve, reject).finally(() => {
        trainerActive -= 1;
        trainerWait.shift()?.();
      });
    };
    if (trainerActive < TRAINER_CONCURRENCY) start();
    else trainerWait.push(start);
  });
}

function loadTrackTrainers(track: string) {
  const key = track.trim().toLowerCase();
  const held = cache.get(key);
  if (held) return held;
  const pending = enqueueTrainers(() => claimApi.trackTrainers(track).then((body) => parseTrackTrainers(body, track)).catch(() => null));
  cache.set(key, pending);
  // A failed read is not an answer: ask again the next time this track is shown.
  void pending.then((payload) => {
    if (!payload) cache.delete(key);
  });
  return pending;
}

function TrainerActions({
  trainer,
  horse,
}: {
  trainer: TrackTrainerRow;
  horse: ClaimRequestHorse | null;
}) {
  const navigate = useNavigate();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const request = horse ? claimRequestText(horse, trainer.name) : "";
  const canMessage = Boolean(horse && trainer.messageable && trainer.stayblz?.canMessage);

  async function share() {
    if (!request) return;
    const result = await shareOrCopyClaimRequest(request);
    if (result === "copied") setNote("Copied");
    else if (result === "shared") setNote("Shared");
    else setNote("Couldn't copy");
  }

  async function message() {
    if (!trainer.stayblz || !request || busy) return;
    setBusy(true);
    setNote("");
    try {
      const chatId = await startTrainerChat(trainer.stayblz, request);
      navigate(`/messages/${encodeURIComponent(chatId)}`);
    } catch {
      setNote("Chat unavailable");
    } finally {
      setBusy(false);
    }
  }

  if (!horse) return null;
  return (
    <span className="cg-track-trainer-actions">
      {canMessage ? (
        <button type="button" className="cg-trainer-message" disabled={busy} onClick={() => void message()}>
          {busy ? "Opening…" : "Message on Stayblz"}
        </button>
      ) : (
        <button type="button" className="cg-trainer-share" onClick={() => void share()}>
          Share / Copy Claim Request
        </button>
      )}
      {canMessage ? (
        <button type="button" className="cg-trainer-share" onClick={() => void share()}>
          Share / Copy Claim Request
        </button>
      ) : null}
      {note ? <span className="cg-trainer-copied" role="status">{note}</span> : null}
    </span>
  );
}

function TrainerItem({ trainer, horse }: { trainer: TrackTrainerRow; horse: ClaimRequestHorse | null }) {
  const stats = trainerStatLine(trainer.trackStats);
  return (
    <li>
      <span className="cg-track-trainer-name">{trainer.name}</span>
      {trainerIsStayblz(trainer) ? <span className="cg-trainer-stayblz">On Stayblz</span> : null}
      {stats ? <span className="cg-track-trainer-stats">{stats}</span> : null}
      {trainer.contactOnFile ? (
        <span className="cg-track-trainer-contact">
          {trainer.phone ? <a href={`tel:${trainer.phone}`}>{trainer.phone}</a> : null}
          {trainer.email ? <a href={`mailto:${trainer.email}`}>{trainer.email}</a> : null}
          {trainer.website ? <a href={trainer.website} target="_blank" rel="noopener noreferrer">Trainer website</a> : null}
        </span>
      ) : null}
      <TrainerActions trainer={trainer} horse={horse} />
    </li>
  );
}

export default function TrackTrainers({
  track,
  horse = null,
  openTick = 0,
}: {
  track: string;
  horse?: ClaimRequestHorse | null;
  openTick?: number;
}) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TrackTrainersPayload | null>(null);
  const [query, setQuery] = useState("");
  const [moreBelow, setMoreBelow] = useState(false);
  const [bar, setBar] = useState({ show: false, height: 0, top: 0, track: 0 });
  const listRef = useRef<HTMLUListElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const name = track.trim();

  useEffect(() => {
    if (!flags.claimGameTrackTrainers || !name) return;
    let live = true;
    const start = () => {
      loadTrackTrainers(name).then((next) => {
        if (live) setPayload(next);
      });
    };
    const stopIdle = open ? (start(), () => undefined) : afterShellBadgeIdle(start);
    return () => {
      live = false;
      stopIdle();
    };
  }, [flags.claimGameTrackTrainers, name, open]);

  useEffect(() => {
    if (!openTick) return;
    setOpen(true);
    if (detailsRef.current) detailsRef.current.open = true;
  }, [openTick]);

  const visible = useMemo(() => filterTrainers(payload?.trainers ?? [], query), [payload, query]);
  const stayblzRows = visible.filter((row) => trainerIsStayblz(row));
  const otherRows = visible.filter((row) => !trainerIsStayblz(row));
  const grouped = stayblzRows.length > 0 && (payload?.stayblzActiveCount ?? 0) > 0;

  useLayoutEffect(() => {
    const node = listRef.current;
    if (!open || !node) {
      setMoreBelow(false);
      setBar({ show: false, height: 0, top: 0, track: 0 });
      return;
    }
    const fit = () => {
      const rows = Array.from(node.querySelectorAll(":scope > li:not(.cg-track-trainers-section)")) as HTMLElement[];
      if (rows.length > VISIBLE_ROWS) {
        const top = rows[0].getBoundingClientRect().top;
        const bottom = rows[VISIBLE_ROWS - 1].getBoundingClientRect().bottom;
        node.style.maxHeight = `${Math.ceil(bottom - top)}px`;
      } else {
        node.style.maxHeight = "";
      }
      const overflow = node.scrollHeight > node.clientHeight + 2;
      setMoreBelow(overflow && node.scrollTop + node.clientHeight < node.scrollHeight - 2);
      const trackPx = node.clientHeight;
      const height = overflow ? Math.max(28, Math.round((node.clientHeight / node.scrollHeight) * trackPx)) : 0;
      const travel = Math.max(0, trackPx - height);
      const top = overflow && node.scrollHeight > node.clientHeight
        ? Math.round((node.scrollTop / (node.scrollHeight - node.clientHeight)) * travel)
        : 0;
      setBar({ show: overflow, height, top, track: trackPx });
    };
    fit();
    node.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    return () => {
      node.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [open, payload, query, grouped, visible.length]);

  if (!flags.claimGameTrackTrainers || !name || !payload) return null;

  const anyContact = payload.trainers.some((trainer) => trainer.contactOnFile);
  const count = payload.trainers.length;

  return (
    <div className="cg-track-trainers-block">
      <details
        ref={detailsRef}
        className="cg-track-trainers"
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>
          <span className="cg-track-trainers-chevron" aria-hidden="true" />
          <span>Trainers at {name} ({count})</span>
        </summary>
        {count ? (
          <>
            <label className="cg-track-trainers-search">
              <span className="cg-micro">Search trainers</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search trainer names"
                autoComplete="off"
              />
            </label>
            <div className="cg-track-trainers-scroll">
              <ul ref={listRef}>
                {grouped ? (
                  <>
                    <li className="cg-track-trainers-section">On Stayblz</li>
                    {stayblzRows.map((trainer) => <TrainerItem key={`s-${trainer.name}`} trainer={trainer} horse={horse} />)}
                    {otherRows.length ? <li className="cg-track-trainers-section">Other trainers</li> : null}
                    {otherRows.map((trainer) => <TrainerItem key={trainer.name} trainer={trainer} horse={horse} />)}
                  </>
                ) : (
                  visible.map((trainer) => <TrainerItem key={trainer.name} trainer={trainer} horse={horse} />)
                )}
              </ul>
              {bar.show ? (
                <div className="cg-track-trainers-bar" aria-hidden="true" style={{ height: bar.track }}>
                  <span style={{ height: bar.height, transform: `translateY(${bar.top}px)` }} />
                </div>
              ) : null}
            </div>
            {query.trim() && !visible.length ? <p className="cg-track-trainer-missing">No trainers match that search.</p> : null}
          </>
        ) : (
          <p className="cg-track-trainer-missing">No trainers for this track are on file.</p>
        )}
        {moreBelow ? <p className="cg-track-trainers-more">Scroll for more trainers</p> : null}
        {count && !anyContact ? <p className="cg-track-trainer-missing">Contact info is not on file.</p> : null}
      </details>
      {payload.website ? (
        <p className="cg-track-trainers-site">
          <a href={payload.website} target="_blank" rel="noopener noreferrer">{name} website</a>
        </p>
      ) : null}
    </div>
  );
}
