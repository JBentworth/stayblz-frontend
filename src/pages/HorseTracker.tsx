import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem, TrackedHorse } from "../types";
import HorseEditor from "../components/HorseEditor";
import { withBarnStatus } from "../barnStatus";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { raceWatch, type WatchHorse } from "../components/overview/raceWatch";
import { dateLabel } from "../components/racing/format";
import { clock } from "../components/stayblz-data/formfavUi";
import { horseNameKey, trackerFactLine } from "../trackerDisplay";

function statusChip(status: string): string {
  switch (status) {
    case "Race ready":
      return "chip green";
    case "Entered":
      return "chip green";
    case "In training":
      return "chip amber";
    case "Recovering":
      return "chip red";
    default:
      return "chip grey";
  }
}

export default function HorseTracker() {
  const api = useStableApi();
  const { active: stable } = useWorkspace();
  const [editing, setEditing] = useState<TrackedHorse | null>(null);
  const [version, setVersion] = useState(0);
  const [horses, setHorses] = useState<TrackedHorse[]>([]);
  const [entries, setEntries] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      api.get<{ horses: TrackedHorse[] }>("/api/horses", { signal: controller.signal }),
      api.get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal }).catch(() => ({ items: [] as InventoryItem[] })),
      raceWatch(controller.signal).catch(() => null),
    ])
      .then(([d, barn, watch]) => {
        if (!Array.isArray(d.horses)) throw Error("Horse tracking response was invalid.");
        if (!controller.signal.aborted) {
          setHorses(withBarnStatus(d.horses, Array.isArray(barn.items) ? barn.items : []));
          setEntries(entryLabels(watch?.horses ?? []));
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Could not load horses.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, version]);

  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Horse tracking</div>
        <h1>Horse Tracker</h1>
        <p className="sub">
          Training progress, recent results, and upcoming races
        </p>
      </header>

      {loading && <div className="loading">Loading horses…</div>}
      {error && !loading && <div className="empty" role="alert">{error} <button className="ws-button" onClick={() => setVersion(v => v + 1)}>Retry tracking</button></div>}
      {!loading && !error && !horses.length && (
        <div className="empty">
          No horses registered yet.{" "}
          <Link to="/inventory?new=1">Add a horse in Inventory</Link> to start tracking.
        </div>
      )}
      {editing && (
        <HorseEditor
          tracking={editing}
          onClose={() => setEditing(null)}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}

      <div className="tracker-grid">
        {horses.map((h) => (
          <article key={h.id} className="panel horse-card">
            <div className="top">
              <span
                className="saddlecloth"
                style={{ background: h.silksColor }}
              >
                {h.saddlecloth}
              </span>
              <div className="horse-card-copy">
                <div className="n">{h.name}</div>
                <HorsePedigreeLine horse={h} />
                <div className="d">{trackerFactLine(h)}</div>
              </div>
              <span className={statusChip(h.status)}>{h.status}</span>
            </div>

            <div className="cond">
              <span>Condition</span>
              <span className="bar">
                <span style={{ width: `${h.condition}%` }} />
              </span>
              <span className="v">{h.condition}</span>
            </div>

            <dl className="facts">
              <dt>Trainer</dt>
              <dd>{h.trainer}</dd>
              <dt>Jockey</dt>
              <dd>{h.jockey}</dd>
              <dt>Form</dt>
              <dd className="form-string">{h.form}</dd>
              <dt>Last work</dt>
              <dd>{h.lastWorkout}</dd>
            </dl>

            <div className="next-race">
              <div className="l">Next race</div>
              {entries.get(horseNameKey(h.name)) || h.nextRace ? (
                <div className="r">{entries.get(horseNameKey(h.name)) || h.nextRace}</div>
              ) : (
                <div className="none">Not yet entered</div>
              )}
            </div>
            {(stable?.role === "owner" || stable?.role === "manager") && (
              <button
                className="ws-button tracker-card-edit"
                onClick={() => setEditing(h)}
              >
                Update {h.name}
              </button>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function entryLabels(horses: WatchHorse[]) {
  const labels = new Map<string, string>();
  for (const horse of horses) {
    const next = horse.race?.nextEntry;
    if (!next) continue;
    const time = clock(next.startTime);
    const day = dateLabel((next.date ?? "").slice(0, 10) || next.date, "short").replace(/,? \d{4}$/, "");
    const label = [day, time, [next.track, next.raceNumber ? `Race ${next.raceNumber}` : null].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
    if (label) labels.set(horseNameKey(horse.name), label);
  }
  return labels;
}
