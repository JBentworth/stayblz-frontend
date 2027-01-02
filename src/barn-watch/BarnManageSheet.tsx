import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useConfirm } from "../components/ui/Confirm";
import { StayblzLoading } from "../components/StartupLoader";
import {
  addDiscoveredCamera,
  getCameraCapacity,
  listBarnCameras,
  listDiscoveredCameras,
  listWatchDevices,
  removeBarnCamera,
  renameBarnCamera,
  requestPairingCode,
  revokeWatchDevice,
} from "./api";
import ModePicker from "./ModePicker";
import WatchSheet from "./WatchSheet";
import { BATTERY_FOAL_WATCH_MESSAGE, capacityLine, formatBarnTime } from "./parse";
import { formatCountdown } from "./playback";
import type { BarnCamera, CameraCapacity, DiscoveredCamera, MonitorMode, PairingCode, WatchDevice } from "./types";

function secondsLeft(expiresAt: string, now: number) {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return 0;
  return Math.max(0, Math.ceil((expires - now) / 1000));
}

export default function BarnManageSheet({
  barnId,
  barnName,
  onClose,
  onChanged,
}: {
  barnId: string;
  barnName: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const confirm = useConfirm();
  const [capacity, setCapacity] = useState<CameraCapacity | null>(null);
  const [cameras, setCameras] = useState<BarnCamera[] | null>(null);
  const [found, setFound] = useState<DiscoveredCamera[]>([]);
  const [devices, setDevices] = useState<WatchDevice[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { name: string; mode: MonitorMode }>>({});
  const [renames, setRenames] = useState<Record<string, string>>({});
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [loadNonce, setLoadNonce] = useState(0);

  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pairing]);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setCapacity(null);
    setCameras(null);
    void Promise.all([
      getCameraCapacity(barnId, controller.signal),
      listBarnCameras(barnId, controller.signal),
      listDiscoveredCameras(barnId, controller.signal).catch(() => [] as DiscoveredCamera[]),
      listWatchDevices(barnId, controller.signal).catch(() => [] as WatchDevice[]),
    ])
      .then(([nextCapacity, nextCameras, discovered, nextDevices]) => {
        if (controller.signal.aborted) return;
        if (!nextCapacity) {
          setError("Camera management isn't available for this barn.");
          return;
        }
        setCapacity(nextCapacity);
        setCameras(nextCameras);
        const open = discovered.filter((camera) => !camera.added);
        setFound(open);
        setDrafts(Object.fromEntries(open.map((camera) => [camera.id, { name: camera.name, mode: "watch" as MonitorMode }])));
        setRenames(Object.fromEntries(nextCameras.map((camera) => [camera.id, camera.name])));
        setDevices(nextDevices);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "Camera management could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, loadNonce]);

  const refresh = () => {
    setLoadNonce((n) => n + 1);
    onChanged();
  };

  const saveName = async (camera: BarnCamera) => {
    const name = (renames[camera.id] ?? camera.name).trim();
    if (!name) {
      setError("Give this camera a name.");
      return;
    }
    setBusy(`rename-${camera.id}`);
    setError("");
    try {
      const saved = await renameBarnCamera(barnId, camera.id, name);
      setCameras((rows) => (rows ? rows.map((row) => (row.id === camera.id ? { ...row, name: saved.name } : row)) : rows));
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The camera could not be renamed.");
    } finally {
      setBusy("");
    }
  };

  const removeCamera = async (camera: BarnCamera) => {
    const ok = await confirm({
      title: `Remove ${camera.name}?`,
      message: "The camera leaves Barn Watch. Alert history stays.",
      confirmLabel: "Remove camera",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(`remove-${camera.id}`);
    setError("");
    try {
      await removeBarnCamera(barnId, camera.id);
      setCameras((rows) => (rows ? rows.filter((row) => row.id !== camera.id) : rows));
      refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The camera could not be removed.");
    } finally {
      setBusy("");
    }
  };

  const addCamera = async (camera: DiscoveredCamera) => {
    const draft = drafts[camera.id] ?? { name: camera.name, mode: "watch" as MonitorMode };
    if (!draft.name.trim()) {
      setError("Give this camera a name.");
      return;
    }
    if (draft.mode === "foaling" && (!camera.foalWatchSuitable || camera.battery)) {
      setError(BATTERY_FOAL_WATCH_MESSAGE);
      return;
    }
    setBusy(camera.id);
    setError("");
    try {
      const added = await addDiscoveredCamera(barnId, camera.id, { name: draft.name.trim(), mode: draft.mode });
      setFound((rows) => rows.filter((row) => row.id !== camera.id));
      if (added?.status === "pending_capacity") {
        setError(`${added.name} is waiting for capacity. It will not stream until a slot is free.`);
      }
      refresh();
    } catch (caught) {
      const message =
        caught instanceof ApiError && (caught.code === "barn_watch_battery_unsuitable" || /battery/i.test(caught.message))
          ? BATTERY_FOAL_WATCH_MESSAGE
          : caught instanceof ApiError
            ? caught.message
            : "The camera could not be added.";
      setError(message);
    } finally {
      setBusy("");
    }
  };

  const makeCode = async () => {
    setBusy("code");
    setError("");
    try {
      setPairing(await requestPairingCode(barnId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The pairing code could not be created.");
    } finally {
      setBusy("");
    }
  };

  const revoke = async (device: WatchDevice) => {
    const ok = await confirm({
      title: `Revoke ${device.name}?`,
      message: "This barn box will stop sending cameras until it is paired again.",
      confirmLabel: "Revoke device",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(`revoke-${device.id}`);
    setError("");
    try {
      await revokeWatchDevice(barnId, device.id);
      setDevices((rows) => rows.filter((row) => row.id !== device.id));
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The device could not be revoked.");
    } finally {
      setBusy("");
    }
  };

  const left = pairing ? secondsLeft(pairing.expiresAt, now) : 0;
  const loaded = capacity !== null && cameras !== null;

  return (
    <WatchSheet kicker="Barn Watch" title={`Settings · ${barnName}`} onClose={onClose} testId="barn-watch-manage">
      <div className="bw-manage">
        {error ? (
          <p className="bw-error-text" role="alert">
            {error}
          </p>
        ) : null}

        {!loaded && !error ? <StayblzLoading label="Loading settings…" /> : null}

        {!loaded && error ? (
          <button type="button" className="bw-btn-quiet" onClick={() => setLoadNonce((n) => n + 1)}>
            Try again
          </button>
        ) : null}

        {capacity ? (
          <p className="bw-capacity" data-testid="barn-watch-capacity">
            {capacityLine(capacity)}
            {capacity.pending.length
              ? ` ${capacity.pending.length} camera${capacity.pending.length === 1 ? " is" : "s are"} waiting for capacity.`
              : ""}
          </p>
        ) : null}

        {capacity?.notices.map((notice) => (
          <p key={notice.id} className="bw-muted">
            {notice.message}
          </p>
        ))}

        {cameras ? (
          <>
            <h3>Cameras</h3>
            {cameras.length === 0 ? <p className="bw-muted">No cameras are set up for this barn yet.</p> : null}
            {cameras.map((camera) => (
              <article key={camera.id} className="bw-found" data-testid={`barn-watch-manage-camera-${camera.id}`}>
                <label>
                  Camera name
                  <input
                    value={renames[camera.id] ?? camera.name}
                    onChange={(event) => setRenames((current) => ({ ...current, [camera.id]: event.target.value }))}
                  />
                </label>
                {camera.status === "pending_capacity" ? (
                  <p className="bw-pending" data-testid="barn-watch-pending-capacity">
                    Waiting for capacity. This camera is saved and will stream when a slot is free.
                  </p>
                ) : null}
                <div className="bw-actions">
                  <button type="button" className="bw-btn" disabled={busy === `rename-${camera.id}`} onClick={() => void saveName(camera)}>
                    {busy === `rename-${camera.id}` ? "Saving…" : "Rename"}
                  </button>
                  <button
                    type="button"
                    className="bw-btn-quiet bw-danger"
                    disabled={busy === `remove-${camera.id}`}
                    onClick={() => void removeCamera(camera)}
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </>
        ) : null}

        {loaded ? (
          <>
            <h3>Found cameras</h3>
            {found.length === 0 ? <p className="bw-muted">No new cameras found yet.</p> : null}
            {found.map((camera) => {
              const draft = drafts[camera.id] ?? { name: camera.name, mode: "watch" as MonitorMode };
              const batteryBlocked = draft.mode === "foaling" && (!camera.foalWatchSuitable || camera.battery);
              return (
                <article key={camera.id} className="bw-found" data-testid={`barn-watch-discovered-${camera.id}`}>
                  <p className="bw-muted">
                    {[camera.manufacturer, camera.model].filter(Boolean).join(" ") || camera.name}
                    {camera.battery ? " · Battery camera" : ""}
                  </p>
                  <label>
                    Camera name
                    <input
                      value={draft.name}
                      onChange={(event) => setDrafts((current) => ({ ...current, [camera.id]: { ...draft, name: event.target.value } }))}
                    />
                  </label>
                  <ModePicker
                    value={draft.mode}
                    onChange={(mode) => setDrafts((current) => ({ ...current, [camera.id]: { ...draft, mode } }))}
                  />
                  {batteryBlocked ? (
                    <p className="bw-error-text" role="alert">
                      {BATTERY_FOAL_WATCH_MESSAGE}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="bw-btn"
                    disabled={busy === camera.id || batteryBlocked}
                    onClick={() => void addCamera(camera)}
                  >
                    {busy === camera.id ? "Adding…" : "Add"}
                  </button>
                </article>
              );
            })}

            <h3>Barn box</h3>
            <p className="bw-muted">Create a pairing code, then enter it on the barn box.</p>
            {!pairing ? (
              <button type="button" className="bw-btn" disabled={busy === "code"} onClick={() => void makeCode()}>
                {busy === "code" ? "Getting code…" : "Create pairing code"}
              </button>
            ) : (
              <>
                <p className="bw-pair-code" data-testid="barn-watch-manage-pair-code">
                  {pairing.code}
                </p>
                <p className="bw-muted" data-testid="barn-watch-manage-pair-expiry">
                  {left > 0
                    ? `Code expires in ${formatCountdown(left)}${pairing.expiresAt ? ` · ${formatBarnTime(pairing.expiresAt)}` : ""}`
                    : "This code has expired. Create a new one."}
                </p>
                {left === 0 ? (
                  <button type="button" className="bw-btn" onClick={() => void makeCode()}>
                    Create pairing code
                  </button>
                ) : null}
              </>
            )}
            {devices.length === 0 ? <p className="bw-muted">No barn box is paired yet.</p> : null}
            {devices.map((device) => (
              <article key={device.id} className="bw-found" data-testid={`barn-watch-device-${device.id}`}>
                <p>
                  {device.name}
                  <span className="bw-muted"> · {device.online ? "Online" : "Offline"}</span>
                </p>
                <button
                  type="button"
                  className="bw-btn-quiet bw-danger"
                  disabled={busy === `revoke-${device.id}`}
                  onClick={() => void revoke(device)}
                >
                  Revoke
                </button>
              </article>
            ))}
          </>
        ) : null}
      </div>
    </WatchSheet>
  );
}
