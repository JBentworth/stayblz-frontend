import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../api";
import CameraPlayer from "./CameraPlayer";
import SettingsCog from "./SettingsCog";
import { modeLabel } from "./parse";
import { snapshotPath } from "./playback";
import { badgeClass, playbackBadge, type PlaybackHealth } from "./recover";
import { SNAPSHOT_REFRESH_MS } from "./grid";
import type { BarnCamera, CameraModeState } from "./types";

export default function CameraTile({
  barnId,
  camera,
  thumbnails,
  alarm,
  canStream,
  modeState,
  canManage,
  onOpen,
  onSettings,
  onHistory,
  onRetryMode,
  onVisibleChange,
}: {
  barnId: string;
  camera: BarnCamera;
  thumbnails: boolean;
  alarm: boolean;
  canStream: boolean;
  modeState: CameraModeState;
  canManage: boolean;
  onOpen: () => void;
  onSettings: () => void;
  onHistory: () => void;
  onRetryMode: () => void;
  onVisibleChange: (cameraId: string, visible: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const [shot, setShot] = useState(0);
  const [health, setHealth] = useState<PlaybackHealth>("idle");
  const stream = visible && !thumbnails && camera.status !== "offline" && (canStream || forcePlay);
  const badge = playbackBadge(camera, stream ? health : camera.status === "live" ? "reconnecting" : "idle");

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = !!entry?.isIntersecting;
        setVisible(next);
        onVisibleChange(camera.id, next);
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [camera.id, onVisibleChange]);

  useEffect(() => () => onVisibleChange(camera.id, false), [camera.id, onVisibleChange]);

  useEffect(() => {
    if (!thumbnails || !visible) return;
    const timer = window.setInterval(() => setShot((n) => n + 1), SNAPSHOT_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [thumbnails, visible]);

  const paused = visible && !thumbnails && camera.status !== "offline" && !canStream && !forcePlay;

  return (
    <div
      ref={root}
      className={`bw-tile${alarm ? " is-alarm" : ""}`}
      data-camera-id={camera.id}
      data-live={stream ? "true" : "false"}
      data-visible={visible ? "true" : "false"}
    >
      <button
        type="button"
        className="bw-tile-open"
        onClick={() => {
          if (paused) {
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
              <div className="bw-preview">Waiting</div>
            )
          ) : camera.status === "offline" ? (
            <div className="bw-preview">Offline</div>
          ) : paused ? (
            <div className="bw-preview">paused, tap to play</div>
          ) : stream ? (
            <CameraPlayer barnId={barnId} camera={camera} quality="sub" active compact onHealth={setHealth} />
          ) : (
            <div className="bw-preview">Waiting</div>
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
      <div className="bw-tile-tools">
        {modeState.status === "error" ? (
          <button type="button" className="bw-btn-quiet" onClick={onRetryMode}>
            Try again
          </button>
        ) : null}
        <button type="button" className="bw-btn-quiet" onClick={onHistory}>
          History
        </button>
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
