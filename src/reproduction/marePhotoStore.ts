const PHOTO_PREFIX = "stayblz.repro.photo.";
const COLLAR_PREFIX = "stayblz.repro.collar.";

type Listener = () => void;
const listeners = new Set<Listener>();

function photoKey(stableId: string, subjectId: string) {
  return `${PHOTO_PREFIX}${stableId}.${subjectId}`;
}

function collarKey(stableId: string, subjectId: string) {
  return `${COLLAR_PREFIX}${stableId}.${subjectId}`;
}

function read(key: string): string | null {
  try {
    const value = localStorage.getItem(key);
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Storage blocked: the in-memory photo still shows for this visit. */
  }
  for (const listener of listeners) listener();
}

export function subscribeMarePhotos(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readStoredPhoto(stableId: string, subjectId: string): string | null {
  if (!stableId || !subjectId) return null;
  return read(photoKey(stableId, subjectId));
}

export function writeStoredPhoto(stableId: string, subjectId: string, dataUrl: string | null) {
  if (!stableId || !subjectId) return;
  write(photoKey(stableId, subjectId), dataUrl);
}

export function readStoredCollar(stableId: string, subjectId: string): string | null {
  if (!stableId || !subjectId) return null;
  return read(collarKey(stableId, subjectId));
}

export function writeStoredCollar(stableId: string, subjectId: string, collar: string | null) {
  if (!stableId || !subjectId) return;
  write(collarKey(stableId, subjectId), collar?.trim() || null);
}

export function recipSubjectId(horseId: string | null | undefined, label: string | null | undefined): string {
  if (horseId) return horseId;
  const slug = (label ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return slug ? `recip:${slug}` : "";
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("That photo couldn't be read."));
    reader.readAsDataURL(blob);
  });
}
