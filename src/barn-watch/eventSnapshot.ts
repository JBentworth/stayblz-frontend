import { apiRaw } from "../api";
import type { WatchEvent } from "./types";

export type EventSnapshotView = "image" | "offline" | "none";

const blobs = new Map<string, Promise<Blob>>();

/**
 * Thumbnail, Camera offline, or No snapshot.
 * Backend #648 sends snapshotStatus available | offline | none. When that field is
 * missing, keep the old path-or-placeholder behavior.
 */
export function eventSnapshotView(
  event: Pick<WatchEvent, "hasSnapshot" | "snapshotStatus" | "snapshotPath" | "snapshotUrl">,
): EventSnapshotView {
  if (event.snapshotStatus === "available") return "image";
  if (event.snapshotStatus === "offline") return "offline";
  if (event.snapshotStatus === "none") return "none";
  if (event.hasSnapshot || event.snapshotPath || event.snapshotUrl) return "image";
  return "none";
}

/** Use the authorized path from the list payload, else the #648 snapshot route. */
export function eventSnapshotPath(
  barnId: string,
  event: Pick<WatchEvent, "id" | "snapshotPath" | "snapshotUrl">,
): string {
  const given = (event.snapshotPath || event.snapshotUrl).trim();
  if (given.startsWith("/")) return given.split("?")[0] ?? given;
  return `/api/barns/${encodeURIComponent(barnId)}/watch-events/${encodeURIComponent(event.id)}/snapshot.jpg`;
}

export function resetWatchSnapshotCache() {
  blobs.clear();
}

/** One authenticated JPEG fetch per event id. Later polls reuse the same blob. */
export function watchSnapshotBlob(barnId: string, eventId: string, path: string): Promise<Blob> {
  const cached = blobs.get(eventId);
  if (cached) return cached;
  const pending = apiRaw(path, {
    headers: { "X-Stayblz-Stable": barnId },
    cache: "no-store",
  })
    .then((response) => response.blob())
    .catch((error) => {
      blobs.delete(eventId);
      throw error;
    });
  blobs.set(eventId, pending);
  return pending;
}
