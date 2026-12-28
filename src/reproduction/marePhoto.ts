import { horseImageUrl } from "../components/community/api";
import { stablePhotoUrl } from "../components/stablePhoto";

export type MarePhotoSource = {
  reproPhotoUrl?: string | null;
  memberHorseId?: string | null;
  photoVersion?: string | null;
  coverImageId?: string | null;
};

/**
 * Reproduction mare photos:
 * 1. A Reproduction-specific upload, when one is on file.
 * 2. The barn Inventory photo (`photoVersion` → `stablePhotoUrl`).
 * 3. The My Horse profile cover (`coverImageId` → `horseImageUrl`).
 */
export function marePhotoUrl(source: MarePhotoSource): string | null {
  const repro = source.reproPhotoUrl?.trim();
  if (repro) return repro;
  if (source.memberHorseId && source.photoVersion) {
    return stablePhotoUrl(source.memberHorseId, source.photoVersion);
  }
  if (source.coverImageId) return horseImageUrl(source.coverImageId);
  return null;
}

export function myHorseProfilePath(ownerHorseId: string | null | undefined): string | null {
  const id = ownerHorseId?.trim();
  return id ? `/community/horses/${encodeURIComponent(id)}` : null;
}
