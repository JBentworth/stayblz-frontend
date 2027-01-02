import type { BarnCamera, GridLayout, WatchEvent } from "./types";

export const GRID_LAYOUTS: GridLayout[] = [1, 4, 9, 16];
export const LIVE_TILE_CAP = 16;
/** Phones keep at most two live players so a stacked 1-up list cannot stampede HLS. */
export const PHONE_LIVE_CAP = 2;
export const PHONE_LIVE_TILE_CAP = 2;
export const PHONE_STACK_WIDTH = 720;
export const STACK_VISIBLE_RATIO = 0.25;
export const STACK_GRACE_MS = 5_000;
export const SNAPSHOT_REFRESH_MS = 4_000;

export function layoutStorageKey(barnId: string): string {
  return `bw-layout:${barnId}`;
}

export function parseGridLayout(value: string | null): GridLayout | null {
  const layout = Number(value);
  return GRID_LAYOUTS.includes(layout as GridLayout) ? (layout as GridLayout) : null;
}

function layoutStore(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStoredGridLayout(barnId: string, fallback: GridLayout): GridLayout {
  if (!barnId) return fallback;
  try {
    const store = layoutStore();
    if (!store) return fallback;
    return parseGridLayout(store.getItem(layoutStorageKey(barnId))) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredGridLayout(barnId: string, layout: GridLayout): void {
  if (!barnId) return;
  try {
    layoutStore()?.setItem(layoutStorageKey(barnId), String(layout));
  } catch {
    // Private mode can refuse storage. The in-memory choice still applies.
  }
}

export function liveTileCap(layout: GridLayout, width: number): number {
  if (layout === 1 && width < PHONE_STACK_WIDTH) return PHONE_LIVE_CAP;
  return LIVE_TILE_CAP;
}

/** All barns keeps at most 2 live players on a phone. Wider screens keep the existing live-tile cap. */
export function allBarnsLiveTileCap(width: number): number {
  return width < PHONE_STACK_WIDTH ? PHONE_LIVE_TILE_CAP : LIVE_TILE_CAP;
}

type ConnectionInfo = { saveData?: boolean; type?: string; effectiveType?: string };

export function connectionInfo(): ConnectionInfo {
  if (typeof navigator === "undefined") return {};
  return (navigator as Navigator & { connection?: ConnectionInfo }).connection ?? {};
}

/** Thumbnails are the default on cellular or when the browser asks to save data. */
export function preferThumbnails(connection: ConnectionInfo = connectionInfo()): boolean {
  if (connection.saveData) return true;
  if ((connection.type ?? "").toLowerCase() === "cellular") return true;
  return /(^|-)(2g|3g)$/.test(connection.effectiveType ?? "");
}

export function defaultGridLayout(width: number): GridLayout {
  if (width < 720) return 4;
  if (width < 1200) return 9;
  return 16;
}

export function gridColumns(layout: GridLayout, width: number): number {
  if (layout === 1) return 1;
  if (layout === 4) return 2;
  if (width < 720) return 2;
  if (layout === 9) return 3;
  return width < 1100 ? 3 : 4;
}

export function alarmCameraIds(events: WatchEvent[], cameras: BarnCamera[]): Set<string> {
  const ids = new Set<string>();
  const byName = new Map(cameras.map((camera) => [camera.name.toLowerCase(), camera.id]));
  for (const event of events) {
    if (event.acknowledged) continue;
    if (event.cameraId) ids.add(event.cameraId);
    const named = byName.get(event.cameraName.toLowerCase());
    if (named) ids.add(named);
  }
  return ids;
}

/** Stall 1 before Stall 2 before Stall 10, same order on every device. */
export function compareStallNames(left: string, right: string): number {
  return left.localeCompare(right, "en", { numeric: true, sensitivity: "base" });
}

/** Stable stall-name order. Alarm state does not reshuffle tiles. */
export function camerasForGrid(cameras: BarnCamera[], _alarmIds?: Set<string>): BarnCamera[] {
  return [...cameras].sort((left, right) => compareStallNames(left.name, right.name) || left.id.localeCompare(right.id));
}

export function pageCount(total: number, layout: GridLayout): number {
  return Math.max(1, Math.ceil(total / layout));
}

export function pageSlice<T>(rows: T[], page: number, layout: GridLayout): T[] {
  const start = Math.max(0, page) * layout;
  return rows.slice(start, start + layout);
}
