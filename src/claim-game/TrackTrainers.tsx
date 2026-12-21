import { useEffect, useRef, useState } from "react";
import { useFeatures } from "../features/flags";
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
  const pending = claimApi.trackTrainers(track).then((body) => parsePayload(body, track)).catch(() => null);
  cache.set(key, pending);
  return pending;
}

export default function TrackTrainers({ track }: { track: string }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TrackTrainersPayload | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const name = track.trim();

  useEffect(() => {
    if (!flags.claimGameTrackTrainers || !name) return;
    let live = true;
    loadTrackTrainers(name).then((next) => {
      if (live) setPayload(next);
    });
    return () => {
      live = false;
    };
  }, [flags.claimGameTrackTrainers, name]);

  useEffect(() => {
    const node = listRef.current;
    if (!open || !node) {
      setMoreBelow(false);
      return;
    }
    const update = () => {
      setMoreBelow(node.scrollHeight > node.clientHeight + 2 && node.scrollTop + node.clientHeight < node.scrollHeight - 2);
    };
    update();
    node.addEventListener("scroll", update);
    return () => node.removeEventListener("scroll", update);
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
