import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../api";
import CameraPlayer from "./CameraPlayer";
import { cameraBadge, modeLabel } from "./parse";
import { snapshotPath } from "./playback";
import { OFFSCREEN_DETACH_MS, SNAPSHOT_REFRESH_MS } from "./grid";
import type { BarnCamera, MonitorMode } from "./types";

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
}) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [held, setHeld] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const [shot, setShot] = useState(0);
  const badge = cameraBadge(camera);
  const onScreen = visible || held;
  const stream = onScreen && !thumbnails && camera.status !== "offline" && (canStream || forcePlay);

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
    if (visible) {
      setHeld(true);
      return;
    }
    const timer = window.setTimeout(() => setHeld(false), OFFSCREEN_DETACH_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (stream || !visible) return;
    const timer = window.setInterval(() => setShot((n) => n + 1), SNAPSHOT_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [stream, visible]);

  const paused = visible && !thumbnails && camera.status !== "offline" && !canStream && !forcePlay;
  const poster = camera.hasSnapshot ? (
    <img className="bw-tile-shot" alt="" src={`${API_BASE}${snapshotPath(barnId, camera.id, camera.snapshotPath)}?n=${shot}`} />
  ) : (
    <div className="bw-preview">{visible ? "No snapshot" : "Waiting"}</div>
  );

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
            poster
          ) : camera.status === "offline" ? (
            <div className="bw-preview">Offline</div>
          ) : paused ? (
            <div className="bw-preview">paused, tap to play</div>
          ) : stream ? (
            <CameraPlayer barnId={barnId} camera={camera} quality="sub" active compact />
          ) : (
            poster
          )}
        </div>
        <div className="bw-tile-meta">
          <span>{camera.name}</span>
          <span className={`bw-mode is-${mode}`}>{modeLabel(mode)}</span>
          <span className={`bw-badge ${badge === "LIVE" ? "is-live" : badge === "TEST FEED" ? "is-test" : "is-offline"}`}>{badge}</span>
        </div>
      </button>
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
