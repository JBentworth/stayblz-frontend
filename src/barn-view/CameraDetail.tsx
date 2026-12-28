import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CameraPlayer from "./CameraPlayer";
import WatchModeCards from "./WatchModeCards";
import { barnViewError, useBarnViewApi } from "./api";
import { ACCESS_LEVELS, ACCESS_ROLES, accessRoleLabel, barnViewPath, watchModeLabel } from "./copy";
import type { BarnCamera, BarnEvent, BarnHorseOption, CameraAccess, WatchMode } from "./types";

export default function CameraDetail({
  camera,
  horses,
  stableId,
  workspace,
  onChanged,
}: {
  camera: BarnCamera;
  horses: BarnHorseOption[];
  stableId?: string;
  workspace?: boolean;
  onChanged: () => void;
}) {
  const api = useBarnViewApi(stableId);
  const [events, setEvents] = useState<BarnEvent[]>([]);
  const [access, setAccess] = useState<CameraAccess[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("trainer");
  const [level, setLevel] = useState("view");
  const [horseId, setHorseId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [fullscreen, setFullscreen] = useState(false);

  const reloadSide = async () => {
    const [nextEvents, nextAccess] = await Promise.all([
      api.events(camera.id).catch(() => [] as BarnEvent[]),
      api.grants(camera.id).catch(() => [] as CameraAccess[]),
    ]);
    setEvents(nextEvents);
    setAccess(nextAccess);
  };

  useEffect(() => {
    void reloadSide();
  }, [camera.id]);

  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    setError("");
    try {
      await work();
      onChanged();
      await reloadSide();
    } catch (reason) {
      setError(barnViewError(reason));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className={`bv-detail${fullscreen ? " is-full" : ""}`}>
      <header className="bv-detail-head">
        <div>
          <p className="bv-kicker">{camera.stallLabel || "Stall camera"}</p>
          <h1>{camera.name}</h1>
          <p>
            {watchModeLabel(camera.watchMode)}
            {camera.horses.length ? ` · ${camera.horses.map((horse) => horse.name).join(", ")}` : ""}
          </p>
        </div>
        <div className="bv-actions">
          <Link className="bv-btn" to={barnViewPath(workspace)}>
            All cameras
          </Link>
          <button type="button" className="bv-btn" onClick={() => setFullscreen((open) => !open)}>
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
        </div>
      </header>

      <CameraPlayer camera={camera} stableId={stableId} controls className="bv-detail-player" />

      <WatchModeCards
        mode={camera.watchMode}
        customWatchPrompt={camera.customWatchPrompt}
        sampleIntervalSec={camera.sampleIntervalSec}
        busy={busy === "watch"}
        onChange={(next) =>
          void run("watch", async () => {
            await api.patchCamera(camera.id, {
              watchMode: next.watchMode as WatchMode,
              customWatchPrompt: next.customWatchPrompt,
              sampleIntervalSec: next.sampleIntervalSec,
            });
          })
        }
      />

      <section className="bv-panel gx-glass">
        <h2>Horses on this camera</h2>
        {camera.horses.length ? (
          <ul className="bv-horse-list">
            {camera.horses.map((horse) => (
              <li key={horse.id}>
                <span>{horse.name}</span>
                <button type="button" className="bv-btn" disabled={busy === horse.id} onClick={() => void run(horse.id, () => api.unlinkHorse(camera.id, horse.id).then(() => undefined))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>No horse is linked yet.</p>
        )}
        <div className="bv-inline">
          <select value={horseId} onChange={(event) => setHorseId(event.target.value)} aria-label="Horse to link">
            <option value="">Choose a horse</option>
            {horses
              .filter((horse) => !camera.horses.some((linked) => linked.id === horse.id))
              .map((horse) => (
                <option key={horse.id} value={horse.id}>
                  {horse.name}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="bv-btn is-primary"
            disabled={!horseId || busy === "link"}
            onClick={() =>
              void run("link", async () => {
                await api.linkHorse(camera.id, horseId);
                setHorseId("");
              })
            }
          >
            Link horse
          </button>
        </div>
      </section>

      <section className="bv-panel gx-glass">
        <h2>Access & sharing</h2>
        <p>Let a co-owner, trainer, vet, or foaling helper watch this stall.</p>
        <ul className="bv-horse-list">
          {access.map((grant) => (
            <li key={grant.id}>
              <span>
                {grant.name}
                {grant.email ? ` · ${grant.email}` : ""} · {accessRoleLabel(grant.granteeRole)}
              </span>
              <button type="button" className="bv-btn" onClick={() => void run(grant.id, () => api.revokeAccess(camera.id, grant.id).then(() => undefined))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        {!access.length ? <p>Nobody else can watch this camera yet.</p> : null}
        <div className="bv-inline">
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" aria-label="Email" />
          <select value={role} onChange={(event) => setRole(event.target.value)} aria-label="Role">
            {ACCESS_ROLES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <select value={level} onChange={(event) => setLevel(event.target.value)} aria-label="Access">
            {ACCESS_LEVELS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="bv-btn is-primary"
            disabled={!email.trim() || busy === "access"}
            onClick={() =>
              void run("access", async () => {
                await api.grantAccess(camera.id, { email: email.trim(), granteeRole: role, level });
                setEmail("");
              })
            }
          >
            Give access
          </button>
        </div>
      </section>

      <section className="bv-panel gx-glass">
        <h2>AI alert timeline</h2>
        {!events.length ? <p>No stall alerts yet.</p> : null}
        <ul className="bv-events">
          {events.map((event) => (
            <li key={event.id} className={event.acknowledgedAt ? "is-acked" : undefined}>
              {event.snapshotUrl ? <img src={event.snapshotUrl} alt="" /> : <span className="bv-event-photo">Stall photo</span>}
              <div>
                <strong>{event.horseName || camera.name}</strong>
                <p>{event.summary}</p>
                <small>{event.createdAt ? new Date(event.createdAt).toLocaleString() : ""}</small>
              </div>
              {event.acknowledgedAt ? (
                <span>Acknowledged</span>
              ) : (
                <button type="button" className="bv-btn is-primary" disabled={busy === event.id} onClick={() => void run(event.id, () => api.acknowledge(event.id).then(() => undefined))}>
                  Acknowledge
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
