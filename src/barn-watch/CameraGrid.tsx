import { useCallback, useEffect, useMemo, useState } from "react";
import CameraTile from "./CameraTile";
import {
  GRID_LAYOUTS,
  LIVE_TILE_CAP,
  camerasForGrid,
  gridColumns,
  pageCount,
  pageSlice,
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
  const [page, setPage] = useState(0);
  const [thumbnails, setThumbnails] = useState(() => readStoredThumbnails(barnId));
  const [visibleIds, setVisibleIds] = useState<string[]>([]);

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
  const pages = pageCount(ordered.length, layout);
  const safePage = Math.min(page, pages - 1);
  const visible = pageSlice(ordered, safePage, layout);
  const columns = gridColumns(layout, width);

  useEffect(() => {
    setPage(0);
  }, [layout, cameras.length]);

  const onVisibleChange = useCallback((cameraId: string, visible: boolean) => {
    setVisibleIds((current) => {
      const has = current.includes(cameraId);
      if (visible && !has) return [...current, cameraId];
      if (!visible && has) return current.filter((id) => id !== cameraId);
      return current;
    });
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
        {visible.map((camera) => (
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

      {pages > 1 && (
        <div className="bw-pager">
          <button type="button" className="bw-btn-quiet" disabled={safePage === 0} onClick={() => setPage((n) => Math.max(0, n - 1))}>
            Previous cameras
          </button>
          <span>
            {safePage + 1} / {pages}
          </span>
          <button
            type="button"
            className="bw-btn-quiet"
            disabled={safePage >= pages - 1}
            onClick={() => setPage((n) => Math.min(pages - 1, n + 1))}
          >
            More cameras
          </button>
        </div>
      )}
    </section>
  );
}
