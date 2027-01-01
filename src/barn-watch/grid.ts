import type { BarnCamera, GridLayout, WatchEvent } from "./types";

export const GRID_LAYOUTS: GridLayout[] = [1, 4, 9, 16];
export const LIVE_TILE_CAP = 16;
export const SNAPSHOT_REFRESH_MS = 4_000;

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

/** Cameras with an active alarm move to the front, keeping the rest of the barn order. */
export function camerasForGrid(cameras: BarnCamera[], alarmIds: Set<string>): BarnCamera[] {
  if (!alarmIds.size) return cameras;
  const alarmed = cameras.filter((camera) => alarmIds.has(camera.id));
  const rest = cameras.filter((camera) => !alarmIds.has(camera.id));
  return [...alarmed, ...rest];
}

export function pageCount(total: number, layout: GridLayout): number {
  return Math.max(1, Math.ceil(total / layout));
}

export function pageSlice<T>(rows: T[], page: number, layout: GridLayout): T[] {
  const start = Math.max(0, page) * layout;
  return rows.slice(start, start + layout);
}
