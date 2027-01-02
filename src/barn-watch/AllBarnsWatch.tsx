import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE } from "../api";
import CameraPlayer from "./CameraPlayer";
import SettingsCog from "./SettingsCog";
import { allBarnsLiveTileCap } from "./grid";
import { cameraCanStream, modeLabel } from "./parse";
import { snapshotPath } from "./playback";
import type { BarnCamera, WatchableBarn, WatchableBarnCamera } from "./types";

function asBarnCamera(barnId: string, camera: WatchableBarnCamera): BarnCamera {
  return {
    id: camera.id,
    name: camera.name,
    hasMain: true,
    hasSnapshot: Boolean(camera.thumbnailPath),
    status: camera.status,
    isTest: camera.status === "test",
    playbackPath: `/api/barns/${barnId}/cameras/${camera.id}/hls/index.m3u8`,
    mainPlaybackPath: `/api/barns/${barnId}/cameras/${camera.id}/hls/main/index.m3u8`,
    snapshotPath: camera.thumbnailPath,
    pausedUntil: null,
    pausedBy: null,
  };
}

function statusLabel(camera: WatchableBarnCamera, live: boolean, offscreen: boolean, waiting: boolean): string {
  if (camera.status === "pending_capacity") return "Waiting";
  if (camera.status === "offline") return "Offline";
  if (offscreen || waiting) return "Tap to view";
  if (live) return camera.status === "test" ? "TEST FEED" : "LIVE";
  if (camera.status === "test") return "TEST FEED";
  return "LIVE";
}

function AllBarnsTile({
  barnId,
  camera,
  live,
  onOpen,
  onVisibleChange,
}: {
  barnId: string;
  camera: WatchableBarnCamera;
  live: boolean;
  onOpen: () => void;
  onVisibleChange: (key: string, visible: boolean) => void;
}) {
  const key = `${barnId}:${camera.id}`;
  const root = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [forcePlay, setForcePlay] = useState(false);
  const playable = cameraCanStream(camera.status);
  const stream = playable && (live || forcePlay);
  const offscreen = playable && !visible && !stream;
  const waiting = playable && visible && !live && !forcePlay;
  const label = statusLabel(camera, stream, offscreen, waiting);
  const shot = camera.thumbnailPath ? `${API_BASE}${snapshotPath(barnId, camera.id, camera.thumbnailPath)}` : "";

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = !!entry?.isIntersecting;
        setVisible(next);
        onVisibleChange(key, next);
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [key, onVisibleChange]);

  useEffect(() => () => onVisibleChange(key, false), [key, onVisibleChange]);

  return (
    <button
      ref={root}
      type="button"
      className="bw-all-tile"
      data-all-barns-tile={key}
      data-camera-id={camera.id}
      data-barn-id={barnId}
      data-live={stream ? "true" : "false"}
      data-visible={visible ? "true" : "false"}
      data-offscreen={offscreen ? "true" : "false"}
      onClick={() => {
        if (waiting) {
          setForcePlay(true);
          return;
        }
        onOpen();
      }}
    >
      <div className="bw-tile-media">
        {camera.status === "pending_capacity" ? (
          <div className="bw-preview">Waiting for capacity</div>
        ) : camera.status === "offline" ? (
          shot ? (
            <img className="bw-tile-shot" alt="" src={shot} />
          ) : (
            <div className="bw-preview">Offline</div>
          )
        ) : stream ? (
          <CameraPlayer barnId={barnId} camera={asBarnCamera(barnId, camera)} quality="sub" active compact />
        ) : offscreen ? (
          <div className="bw-preview">Paused (off screen)</div>
        ) : waiting ? (
          <div className="bw-preview">Tap to view</div>
        ) : shot ? (
          <img className="bw-tile-shot" alt="" src={shot} />
        ) : (
          <div className="bw-preview">Tap to view</div>
        )}
      </div>
      <div className="bw-tile-meta">
        <span>{camera.name}</span>
        <span className={`bw-mode is-${camera.mode}`}>{modeLabel(camera.mode)}</span>
        <span className={`bw-badge ${label === "LIVE" ? "is-live" : label === "Offline" ? "is-offline" : label === "Waiting" ? "is-reconnect" : "is-idle"}`}>
          {label}
        </span>
      </div>
    </button>
  );
}

export default function AllBarnsWatch({
  barns,
  ownedBarnIds,
  onOpenBarn,
  onOpenCamera,
  onManage,
}: {
  barns: WatchableBarn[];
  ownedBarnIds: Set<string>;
  onOpenBarn: (barnId: string) => void;
  onOpenCamera: (barnId: string, cameraId: string) => void;
  onManage: (barnId: string) => void;
}) {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  const [visibleKeys, setVisibleKeys] = useState<string[]>([]);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const onVisibleChange = useCallback((key: string, visible: boolean) => {
    setVisibleKeys((current) => {
      const has = current.includes(key);
      if (visible && !has) return [...current, key];
      if (!visible && has) return current.filter((id) => id !== key);
      return current;
    });
  }, []);

  const foalingKeys = useMemo(() => {
    const keys: string[] = [];
    for (const barn of barns) {
      for (const camera of barn.cameras) {
        if (camera.mode === "foaling" && cameraCanStream(camera.status)) keys.push(`${barn.id}:${camera.id}`);
      }
    }
    return keys;
  }, [barns]);

  const liveKeys = useMemo(() => {
    return [...new Set([...foalingKeys, ...visibleKeys])].slice(0, allBarnsLiveTileCap(width));
  }, [foalingKeys, visibleKeys, width]);

  return (
    <div className="bw-all-barns" data-testid="barn-watch-all-barns">
      {barns.map((barn) => (
        <section key={barn.id} className="gx-glass bw-all-barn" data-testid={`barn-watch-barn-${barn.id}`} aria-labelledby={`bw-barn-${barn.id}`}>
          <header className="bw-all-barn-head">
            <div>
              <p className="bw-kicker">Barn</p>
              <h2 id={`bw-barn-${barn.id}`}>{barn.name}</h2>
              <p className="bw-muted">
                {barn.alerts.active === 1 ? "1 active alert" : `${barn.alerts.active} active alerts`}
                {barn.alerts.recent ? ` · ${barn.alerts.recent} in the last day` : ""}
              </p>
            </div>
            <div className="bw-all-barn-actions">
              {ownedBarnIds.has(barn.id) ? (
                <button
                  type="button"
                  className="bw-settings-icon"
                  aria-label={`Settings for ${barn.name}`}
                  title="Settings"
                  onClick={() => onManage(barn.id)}
                >
                  <SettingsCog />
                </button>
              ) : null}
              <button type="button" className="bw-btn" onClick={() => onOpenBarn(barn.id)}>
                Watch live
              </button>
            </div>
          </header>
          {barn.cameras.length === 0 ? (
            <p className="bw-muted">No cameras are set up for this barn yet.</p>
          ) : (
            <div className="bw-all-grid">
              {barn.cameras.map((camera) => (
                <AllBarnsTile
                  key={camera.id}
                  barnId={barn.id}
                  camera={camera}
                  live={liveKeys.includes(`${barn.id}:${camera.id}`)}
                  onOpen={() => onOpenCamera(barn.id, camera.id)}
                  onVisibleChange={onVisibleChange}
                />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
