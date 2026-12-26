import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFeatures } from "../features/flags";
import { afterShellBadgeIdle } from "../shellIdle";
import { claimApi } from "./api";

type TrainerRow = {
  name: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  contactOnFile: boolean;
};

type TrackTrainersPayload = {
  track: string;
  website: string | null;
  trainers: TrainerRow[];
};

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

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function httpsUrl(value: unknown) {
  const raw = text(value);
  if (!/^https:\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function parsePayload(value: unknown, track: string): TrackTrainersPayload | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const trainers = Array.isArray(raw.trainers) ? raw.trainers : [];
  return {
    track: text(raw.track) || track,
    website: httpsUrl(raw.website),
    trainers: trainers.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const item = row as Record<string, unknown>;
      const name = text(item.name);
      if (!name) return [];
      const phone = text(item.phone) || null;
      const email = text(item.email) || null;
      const website = httpsUrl(item.website);
      return [{
        name,
        phone,
        email,
        website,
        contactOnFile: Boolean(phone || email || website),
      }];
    }),
  };
}

function loadTrackTrainers(track: string) {
  const key = track.trim().toLowerCase();
  const held = cache.get(key);
  if (held) return held;
  const pending = enqueueTrainers(() => claimApi.trackTrainers(track).then((body) => parsePayload(body, track)).catch(() => null));
  cache.set(key, pending);
  // A failed read is not an answer: ask again the next time this track is shown.
  void pending.then((payload) => {
    if (!payload) cache.delete(key);
  });
  return pending;
}

export default function TrackTrainers({ track }: { track: string }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TrackTrainersPayload | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const [bar, setBar] = useState({ show: false, height: 0, top: 0, track: 0 });
  const listRef = useRef<HTMLUListElement>(null);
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

  useLayoutEffect(() => {
    const node = listRef.current;
    if (!open || !node) {
      setMoreBelow(false);
      setBar({ show: false, height: 0, top: 0, track: 0 });
      return;
    }
    const fit = () => {
      const rows = Array.from(node.children) as HTMLElement[];
      if (rows.length > VISIBLE_ROWS) {
        const top = rows[0].getBoundingClientRect().top;
        const bottom = rows[VISIBLE_ROWS - 1].getBoundingClientRect().bottom;
        node.style.maxHeight = `${Math.ceil(bottom - top)}px`;
      } else {
        node.style.maxHeight = "";
      }
      const overflow = node.scrollHeight > node.clientHeight + 2;
      setMoreBelow(overflow && node.scrollTop + node.clientHeight < node.scrollHeight - 2);
      const track = node.clientHeight;
      const height = overflow ? Math.max(28, Math.round((node.clientHeight / node.scrollHeight) * track)) : 0;
      const travel = Math.max(0, track - height);
      const top = overflow && node.scrollHeight > node.clientHeight
        ? Math.round((node.scrollTop / (node.scrollHeight - node.clientHeight)) * travel)
        : 0;
      setBar({ show: overflow, height, top, track });
    };
    fit();
    node.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    return () => {
      node.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [open, payload]);

  if (!flags.claimGameTrackTrainers || !name || !payload) return null;

  const anyContact = payload.trainers.some((trainer) => trainer.contactOnFile);
  const count = payload.trainers.length;

  return (
    <div className="cg-track-trainers-block">
      <details
        className="cg-track-trainers"
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>
          <span className="cg-track-trainers-chevron" aria-hidden="true" />
          <span>Trainers at {name} ({count})</span>
        </summary>
        {count ? (
          <div className="cg-track-trainers-scroll">
            <ul ref={listRef}>
              {payload.trainers.map((trainer) => (
                <li key={trainer.name}>
                  <span className="cg-track-trainer-name">{trainer.name}</span>
                  {trainer.contactOnFile ? (
                    <span className="cg-track-trainer-contact">
                      {trainer.phone ? <a href={`tel:${trainer.phone}`}>{trainer.phone}</a> : null}
                      {trainer.email ? <a href={`mailto:${trainer.email}`}>{trainer.email}</a> : null}
                      {trainer.website ? <a href={trainer.website} target="_blank" rel="noopener noreferrer">Trainer website</a> : null}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            {bar.show ? (
              <div className="cg-track-trainers-bar" aria-hidden="true" style={{ height: bar.track }}>
                <span style={{ height: bar.height, transform: `translateY(${bar.top}px)` }} />
              </div>
            ) : null}
          </div>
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
