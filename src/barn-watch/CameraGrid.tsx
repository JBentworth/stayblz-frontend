import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CameraTile from "./CameraTile";
import {
  GRID_LAYOUTS,
  LIVE_TILE_CAP,
  camerasForGrid,
  defaultGridLayout,
  gridColumns,
  pageCount,
  pageSlice,
  preferThumbnails,
} from "./grid";
import type { BarnCamera, CameraModeState, GridLayout } from "./types";

export default function CameraGrid({
  barnId,
  cameras,
  alarmIds,
  modeStates,
  canManage,
  alertControls,
  onOpen,
  onSettings,
  onHistory,
  onRetryMode,
  onCameraPause,
  paused = false,
}: {
  barnId: string;
  cameras: BarnCamera[];
  alarmIds: Set<string>;
  modeStates: Record<string, CameraModeState>;
  canManage: boolean;
  alertControls: boolean;
  onOpen: (cameraId: string) => void;
  onSettings: (cameraId: string) => void;
  onHistory: (cameraId: string) => void;
  onRetryMode: (cameraId: string) => void;
  onCameraPause: (cameraId: string, pausedUntil: string | null, pausedBy: string | null) => void;
  paused?: boolean;
}) {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  const [layout, setLayout] = useState<GridLayout>(() => defaultGridLayout(typeof window === "undefined" ? 1280 : window.innerWidth));
  const [page, setPage] = useState(0);
  const [thumbnails, setThumbnails] = useState(() => preferThumbnails());
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const swipeX = useRef<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const ordered = useMemo(() => camerasForGrid(cameras, alarmIds), [alarmIds, cameras]);
  const pages = pageCount(ordered.length, layout);
  const safePage = Math.min(page, pages - 1);
  const visible = pageSlice(ordered, safePage, layout);
  const columns = gridColumns(layout, width);

  useEffect(() => {
    setPage(0);
  }, [layout, cameras.length]);

  const onVisibleChange = useCallback((cameraId: string, visible: boolean) => {
    if (!mounted.current) return;
    setVisibleIds((current) => {
      const has = current.includes(cameraId);
      if (visible && !has) return [...current, cameraId];
      if (!visible && has) return current.filter((id) => id !== cameraId);
      return current;
    });
  }, []);
  const foalingIds = visible
    .filter((camera) => {
      const mode = modeStates[camera.id];
      return mode?.status === "ready" && mode.mode === "foaling";
    })
    .map((camera) => camera.id);
  const liveIds = paused || thumbnails ? [] : [...new Set([...foalingIds, ...visibleIds])].slice(0, LIVE_TILE_CAP);
  const pagerName =
    visible.length === 1
      ? visible[0]!.name
      : visible.length
        ? `${visible[0]!.name} – ${visible[visible.length - 1]!.name}`
        : "Cameras";

  const goPage = (next: number) => setPage(Math.min(pages - 1, Math.max(0, next)));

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
              onClick={() => setLayout(choice)}
            >
              {choice}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`bw-btn-quiet${thumbnails ? " is-on" : ""}`}
          aria-pressed={thumbnails}
          onClick={() => setThumbnails((on) => !on)}
        >
          Thumbnails
        </button>
      </div>

      <div
        className="bw-live-grid"
        data-testid="barn-watch-grid"
        data-layout={layout}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        onTouchStart={(event) => {
          swipeX.current = event.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const start = swipeX.current;
          swipeX.current = null;
          if (start == null || pages < 2) return;
          const delta = (event.changedTouches[0]?.clientX ?? start) - start;
          if (delta <= -48) goPage(safePage + 1);
          if (delta >= 48) goPage(safePage - 1);
        }}
      >
        {visible.map((camera) => (
          <CameraTile
            key={camera.id}
            barnId={barnId}
            camera={camera}
            thumbnails={thumbnails}
            alarm={alarmIds.has(camera.id)}
            canStream={liveIds.includes(camera.id)}
            modeState={modeStates[camera.id] ?? { status: "loading" }}
            canManage={canManage}
            alertControls={alertControls}
            onOpen={() => onOpen(camera.id)}
            onSettings={() => onSettings(camera.id)}
            onHistory={() => onHistory(camera.id)}
            onRetryMode={() => onRetryMode(camera.id)}
            onVisibleChange={onVisibleChange}
            onCameraPause={onCameraPause}
          />
        ))}
      </div>

      {pages > 1 && (
        <div className="bw-pager">
          <button
            type="button"
            className="bw-pager-btn"
            aria-label="Previous cameras"
            disabled={safePage === 0}
            onClick={() => goPage(safePage - 1)}
          >
            ‹
          </button>
          <span className="bw-pager-label">
            <strong>{pagerName}</strong>
            <span>
              {safePage + 1} / {pages}
            </span>
          </span>
          <button
            type="button"
            className="bw-pager-btn"
            aria-label="More cameras"
            disabled={safePage >= pages - 1}
            onClick={() => goPage(safePage + 1)}
          >
            ›
          </button>
        </div>
      )}
    </section>
  );
}
