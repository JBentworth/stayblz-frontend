import { useEffect, useRef, useState } from "react";
import { API_BASE, ApiError } from "../api";
import CameraPlayer from "./CameraPlayer";
import CameraPauseControl from "./CameraPauseControl";
import SettingsCog from "./SettingsCog";
import { resumeCamera } from "./api";
import { alertControlErrorMessage, isPauseLive, pauseStripCopy } from "./alertCopy";
import { cameraCanStream, modeLabel } from "./parse";
import { snapshotPath } from "./playback";
import { badgeClass, tileIdleLabel, tileStatusBadge, type PlaybackHealth } from "./recover";
import { SNAPSHOT_REFRESH_MS } from "./grid";
import type { BarnCamera, CameraModeState } from "./types";

export default function CameraTile({
  barnId,
  camera,
  thumbnails,
  alarm,
  canStream,
  stacked = false,
  visibilityThreshold = 0.2,
  modeState,
  canManage,
  alertControls,
  onOpen,
  onSettings,
  onHistory,
  onRetryMode,
  onVisibleChange,
  onCameraPause,
}: {
  barnId: string;
  camera: BarnCamera;
  thumbnails: boolean;
  alarm: boolean;
  canStream: boolean;
  stacked?: boolean;
  visibilityThreshold?: number;
  modeState: CameraModeState;
  canManage: boolean;
  alertControls: boolean;
  onOpen: () => void;
  onSettings: () => void;
  onHistory: () => void;
  onRetryMode: () => void;
  onVisibleChange: (cameraId: string, visible: boolean) => void;
  onCameraPause: (cameraId: string, pausedUntil: string | null, pausedBy: string | null) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const [shot, setShot] = useState(0);
  const [health, setHealth] = useState<PlaybackHealth>("idle");
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const foaling = modeState.status === "ready" && modeState.mode === "foaling";
  const playable = cameraCanStream(camera.status);
  const eager = foaling && !thumbnails && playable && (!stacked || visible);
  const stream = (visible || eager) && !thumbnails && playable && (canStream || (!stacked && forcePlay));
  const offscreen = !visible && !stream && playable;
  const waitingToPlay = visible && !thumbnails && playable && !canStream && (stacked || !forcePlay);
  const idleSnapshot = stacked && !thumbnails && !stream && playable && camera.hasSnapshot;
  const snapshotShowing = (thumbnails && visible && camera.hasSnapshot) || idleSnapshot;
  const idleLabel = tileIdleLabel({ offscreen, waitingToPlay, thumbnails, snapshotShowing });
  const badge = tileStatusBadge(camera, { stream, health, idleLabel });
  const alertsPaused = alertControls && isPauseLive(camera.pausedUntil);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = !!entry?.isIntersecting;
        setVisible(next);
        onVisibleChange(camera.id, next);
      },
      { threshold: visibilityThreshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [camera.id, onVisibleChange, visibilityThreshold]);

  useEffect(() => () => onVisibleChange(camera.id, false), [camera.id, onVisibleChange]);

  useEffect(() => {
    if (!visible || (!thumbnails && !idleSnapshot)) return;
    const timer = window.setInterval(() => setShot((n) => n + 1), SNAPSHOT_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [thumbnails, visible, idleSnapshot]);

  const paused = waitingToPlay;

  const resume = async () => {
    setResumeBusy(true);
    setResumeError("");
    try {
      const saved = await resumeCamera(barnId, camera.id);
      onCameraPause(camera.id, saved.pausedUntil, saved.pausedBy);
    } catch (caught) {
      setResumeError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "Alerts could not be resumed.");
    } finally {
      setResumeBusy(false);
    }
  };

  return (
    <div
      ref={root}
      className={`bw-tile${alarm ? " is-alarm" : ""}`}
      data-camera-id={camera.id}
      data-live={stream ? "true" : "false"}
      data-visible={visible ? "true" : "false"}
      data-offscreen={offscreen ? "true" : "false"}
      data-foaling={foaling ? "true" : "false"}
    >
      <button
        type="button"
        className="bw-tile-open"
        onClick={() => {
          if (paused && !stacked) {
            setForcePlay(true);
            return;
          }
          onOpen();
        }}
      >
        <div className="bw-tile-media">
          {thumbnails ? (
            visible ? (
              camera.hasSnapshot ? (
                <img className="bw-tile-shot" alt="" src={`${API_BASE}${snapshotPath(barnId, camera.id, camera.snapshotPath)}?n=${shot}`} />
              ) : (
                <div className="bw-preview">No snapshot</div>
              )
            ) : (
              <div className="bw-preview">Tap to view</div>
            )
          ) : camera.status === "offline" ? (
            <div className="bw-preview">Offline</div>
          ) : camera.status === "pending_capacity" ? (
            <div className="bw-preview">Waiting for capacity</div>
          ) : paused ? (
            idleSnapshot ? (
              <img className="bw-tile-shot" alt="" src={`${API_BASE}${snapshotPath(barnId, camera.id, camera.snapshotPath)}?n=${shot}`} />
            ) : (
              <div className="bw-preview">{stacked ? "Tap to view" : "paused, tap to play"}</div>
            )
          ) : stream ? (
            <CameraPlayer barnId={barnId} camera={camera} quality="sub" active compact onHealth={setHealth} />
          ) : offscreen ? (
            idleSnapshot ? (
              <img className="bw-tile-shot" alt="" src={`${API_BASE}${snapshotPath(barnId, camera.id, camera.snapshotPath)}?n=${shot}`} />
            ) : (
              <div className="bw-preview">{stacked ? "Tap to view" : "Paused (off screen)"}</div>
            )
          ) : (
            <div className="bw-preview">Tap to view</div>
          )}
        </div>
        <div className="bw-tile-meta">
          <span>{camera.name}</span>
          {modeState.status === "ready" ? (
            <span className={`bw-mode is-${modeState.mode}`}>{modeLabel(modeState.mode)}</span>
          ) : modeState.status === "error" ? (
            <span className="bw-mode is-error">Couldn't load</span>
          ) : (
            <span className="bw-mode is-loading" role="status">
              Loading…
            </span>
          )}
          <span className={`bw-badge ${badgeClass(badge)}`}>{badge}</span>
        </div>
      </button>
      {alertsPaused && camera.pausedUntil ? (
        <div className="bw-pause-strip" role="status">
          <span>{pauseStripCopy(camera.pausedUntil)}</span>
          <button type="button" className="bw-btn-quiet" disabled={resumeBusy} onClick={() => void resume()}>
            Resume now
          </button>
        </div>
      ) : null}
      {resumeError ? (
        <p className="bw-error-text" role="alert">
          {resumeError}
        </p>
      ) : null}
      <div className="bw-tile-tools">
        {modeState.status === "error" ? (
          <button type="button" className="bw-btn-quiet" onClick={onRetryMode}>
            Try again
          </button>
        ) : null}
        <button type="button" className="bw-btn-quiet" onClick={onHistory}>
          History
        </button>
        <CameraPauseControl barnId={barnId} camera={camera} enabled={alertControls} onChange={onCameraPause} />
        {canManage ? (
          <button
            type="button"
            className="bw-gear"
            aria-label={`Settings for ${camera.name}`}
            title="Settings"
            onClick={onSettings}
          >
            <SettingsCog />
          </button>
        ) : null}
      </div>
    </div>
  );
}
