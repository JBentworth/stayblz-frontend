import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CameraTile from "./CameraTile";
import {
  GRID_LAYOUTS,
  LIVE_TILE_CAP,
  OFFSCREEN_DETACH_MS,
  camerasForGrid,
  gridColumns,
  readStoredGridLayout,
  readStoredThumbnails,
  writeStoredGridLayout,
  writeStoredThumbnails,
} from "./grid";
import type { BarnCamera, GridLayout, MonitorMode } from "./types";

export default function CameraGrid({
  barnId,
  cameras,
  alarmIds,
  modes,
  canManage,
  onOpen,
  onSettings,
  onHistory,
  paused = false,
}: {
  barnId: string;
  cameras: BarnCamera[];
  alarmIds: Set<string>;
  modes: Record<string, MonitorMode>;
  canManage: boolean;
  onOpen: (cameraId: string) => void;
  onSettings: (cameraId: string) => void;
  onHistory: (cameraId: string) => void;
  paused?: boolean;
}) {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  const [layout, setLayout] = useState<GridLayout>(() =>
    readStoredGridLayout(barnId, typeof window === "undefined" ? 1280 : window.innerWidth),
  );
  const [thumbnails, setThumbnails] = useState(() => readStoredThumbnails(barnId));
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const leaveTimers = useRef<Record<string, number>>({});

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const nextWidth = typeof window === "undefined" ? 1280 : window.innerWidth;
    setLayout(readStoredGridLayout(barnId, nextWidth));
    setThumbnails(readStoredThumbnails(barnId));
  }, [barnId]);

  useEffect(
    () => () => {
      Object.values(leaveTimers.current).forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  const chooseLayout = (choice: GridLayout) => {
    setLayout(choice);
    writeStoredGridLayout(barnId, choice);
  };

  const toggleThumbnails = () => {
    setThumbnails((on) => {
      const next = !on;
      writeStoredThumbnails(barnId, next);
      return next;
    });
  };

  const ordered = useMemo(() => camerasForGrid(cameras, alarmIds), [alarmIds, cameras]);
  const columns = gridColumns(layout, width);

  const onVisibleChange = useCallback((cameraId: string, visible: boolean) => {
    const pending = leaveTimers.current[cameraId];
    if (pending) {
      window.clearTimeout(pending);
      delete leaveTimers.current[cameraId];
    }
    if (visible) {
      setVisibleIds((current) => (current.includes(cameraId) ? current : [...current, cameraId]));
      return;
    }
    leaveTimers.current[cameraId] = window.setTimeout(() => {
      delete leaveTimers.current[cameraId];
      setVisibleIds((current) => current.filter((id) => id !== cameraId));
    }, OFFSCREEN_DETACH_MS);
  }, []);
  const liveIds = paused || thumbnails ? [] : visibleIds.slice(0, LIVE_TILE_CAP);

  return (
    <section className="bw-grid-wrap" aria-label="Barn cameras">
      <div className="bw-grid-tools">
        <div className="bw-layout-picks" role="group" aria-label="Grid layout">
          {GRID_LAYOUTS.map((choice) => (
            <button
              key={choice}
              type="button"
              className={`bw-btn-quiet${layout === choice ? " is-on" : ""}`}
              aria-pressed={layout === choice}
              onClick={() => chooseLayout(choice)}
            >
              {choice}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`bw-btn-quiet${thumbnails ? " is-on" : ""}`}
          aria-pressed={thumbnails}
          onClick={toggleThumbnails}
        >
          Thumbnails
        </button>
      </div>

      <div
        className="bw-live-grid"
        data-testid="barn-watch-grid"
        data-layout={layout}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {ordered.map((camera) => (
          <CameraTile
            key={camera.id}
            barnId={barnId}
            camera={camera}
            thumbnails={thumbnails}
            alarm={alarmIds.has(camera.id)}
            canStream={liveIds.includes(camera.id)}
            mode={modes[camera.id] ?? "watch"}
            canManage={canManage}
            onOpen={() => onOpen(camera.id)}
            onSettings={() => onSettings(camera.id)}
            onHistory={() => onHistory(camera.id)}
            onVisibleChange={onVisibleChange}
          />
        ))}
      </div>
    </section>
  );
}
