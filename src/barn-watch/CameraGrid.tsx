import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CameraTile from "./CameraTile";
import {
  GRID_LAYOUTS,
  STACK_GRACE_MS,
  STACK_VISIBLE_RATIO,
  camerasForGrid,
  defaultGridLayout,
  gridColumns,
  liveTileCap,
  pageCount,
  pageSlice,
  preferThumbnails,
  readStoredGridLayout,
  writeStoredGridLayout,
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
  const [layoutBarnId, setLayoutBarnId] = useState(barnId);
  const [layout, setLayout] = useState<GridLayout>(() =>
    readStoredGridLayout(barnId, defaultGridLayout(typeof window === "undefined" ? 1280 : window.innerWidth)),
  );
  if (barnId !== layoutBarnId) {
    setLayoutBarnId(barnId);
    setLayout(readStoredGridLayout(barnId, defaultGridLayout(typeof window === "undefined" ? 1280 : window.innerWidth)));
  }
  const [page, setPage] = useState(0);
  const [thumbnails, setThumbnails] = useState(() => preferThumbnails());
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const [heldIds, setHeldIds] = useState<string[]>([]);
  const swipeX = useRef<number | null>(null);
  const mounted = useRef(true);
  const liveRef = useRef<string[]>([]);
  const heldTimers = useRef(new Map<string, number>());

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
  const stacked = layout === 1;
  const pages = stacked ? 1 : pageCount(ordered.length, layout);
  const safePage = Math.min(page, pages - 1);
  const visible = stacked ? ordered : pageSlice(ordered, safePage, layout);
  const columns = gridColumns(layout, width);
  const cap = liveTileCap(layout, width);

  useEffect(() => {
    setPage(0);
  }, [layout, cameras.length]);

  useEffect(() => {
    if (!barnId || barnId !== layoutBarnId) return;
    writeStoredGridLayout(barnId, layout);
  }, [barnId, layout, layoutBarnId]);

  useEffect(() => {
    const timers = heldTimers.current;
    if (!stacked) {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      setHeldIds([]);
      return;
    }
    const onScreen = new Set(visibleIds);
    for (const id of liveRef.current) {
      if (onScreen.has(id) || timers.has(id)) continue;
      setHeldIds((current) => (current.includes(id) ? current : [...current, id]));
      const timer = window.setTimeout(() => {
        timers.delete(id);
        if (mounted.current) setHeldIds((current) => current.filter((held) => held !== id));
      }, STACK_GRACE_MS);
      timers.set(id, timer);
    }
    for (const id of visibleIds) {
      const timer = timers.get(id);
      if (timer == null) continue;
      window.clearTimeout(timer);
      timers.delete(id);
      setHeldIds((current) => current.filter((held) => held !== id));
    }
  }, [stacked, visibleIds]);

  useEffect(() => {
    const timers = heldTimers.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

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
      if (mode?.status !== "ready" || mode.mode !== "foaling") return false;
      return stacked ? visibleIds.includes(camera.id) : true;
    })
    .map((camera) => camera.id);
  const onScreenIds = stacked ? visibleIds.filter((id) => visible.some((camera) => camera.id === id)) : visibleIds;
  const heldLiveIds = stacked ? heldIds.filter((id) => !onScreenIds.includes(id)) : [];
  const liveIds =
    paused || thumbnails
      ? []
      : [...new Set([...foalingIds, ...onScreenIds, ...heldLiveIds])].slice(0, cap);

  useEffect(() => {
    liveRef.current = liveIds;
  }, [liveIds]);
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
              onClick={() => {
                setLayout(choice);
                writeStoredGridLayout(barnId, choice);
              }}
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
            stacked={stacked}
            visibilityThreshold={stacked ? STACK_VISIBLE_RATIO : 0.2}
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

      {!stacked && pages > 1 && (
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
