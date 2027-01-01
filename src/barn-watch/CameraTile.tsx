import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../api";
import CameraPlayer from "./CameraPlayer";
import { cameraBadge, modeLabel } from "./parse";
import { snapshotPath } from "./playback";
import { SNAPSHOT_REFRESH_MS } from "./grid";
import { Link } from "react-router-dom";
import { foalingBarLabel, foalingListPath } from "./foalingCopy";
import type { BarnCamera, MareWatch, MonitorMode } from "./types";

export default function CameraTile({
  barnId,
  camera,
  thumbnails,
  alarm,
  canStream,
  mode,
  canManage,
  onOpen,
  onSettings,
  onHistory,
  onVisibleChange,
  mare = null,
  foalingListEmpty = false,
  onAssign,
}: {
  barnId: string;
  camera: BarnCamera;
  thumbnails: boolean;
  alarm: boolean;
  canStream: boolean;
  mode: MonitorMode;
  canManage: boolean;
  onOpen: () => void;
  onSettings: () => void;
  onHistory: () => void;
  onVisibleChange: (cameraId: string, visible: boolean) => void;
  mare?: MareWatch | null;
  foalingListEmpty?: boolean;
  onAssign?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const [shot, setShot] = useState(0);
  const badge = cameraBadge(camera);
  const stream = visible && !thumbnails && camera.status !== "offline" && (canStream || forcePlay);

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
            <CameraPlayer barnId={barnId} camera={camera} quality="sub" active compact />
          ) : (
            <div className="bw-preview">Waiting</div>
          )}
        </div>
        <div className="bw-tile-meta">
          <span>{camera.name}</span>
          <span className={`bw-mode is-${mode}`}>{modeLabel(mode)}</span>
          <span className={`bw-badge ${badge === "LIVE" ? "is-live" : badge === "TEST FEED" ? "is-test" : "is-offline"}`}>{badge}</span>
        </div>
        {mode === "foaling" || mare?.mareName ? (
          <div className="bw-tile-mare">{foalingBarLabel(mare ?? null, camera.name, mode, foalingListEmpty)}</div>
        ) : null}
      </button>
      {mode === "foaling" && !mare?.mareName ? (
        <div className="bw-tile-tools">
          <Link className="bw-btn-quiet" to={foalingListEmpty ? "/workspace/reproduction?tab=foaling" : foalingListPath(null)}>
            {foalingListEmpty ? "Add a mare to your foaling list" : "Assign a mare from your foaling list"}
          </Link>
          {canManage && onAssign ? (
            <button type="button" className="bw-btn" onClick={onAssign}>
              Assign mare
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="bw-tile-tools">
        <button type="button" className="bw-btn-quiet" onClick={onHistory}>
          History
        </button>
        {canManage ? (
          <button type="button" className="bw-gear" aria-label={`Settings for ${camera.name}`} onClick={onSettings}>
            Gear
          </button>
        ) : null}
      </div>
    </div>
  );
}
