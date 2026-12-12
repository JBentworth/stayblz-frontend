import { useSyncExternalStore } from "react";

/** One set of registration photos per horse. Forms read this; they do not upload a second set. */
export const REG_ANGLES = ["front", "rear", "left", "right"] as const;
export type RegAngle = (typeof REG_ANGLES)[number];

export type RegSlot = {
  preview: string | null;
  file: File | null;
  ok: boolean;
  issues: string[];
  skipped: boolean;
  checking: boolean;
};

export type RegMarkings = { description: string; status: string };

export type RegistrationPhotoState = {
  slots: Record<RegAngle, RegSlot>;
  markings: RegMarkings | null;
  draft: string;
  confirmed: boolean;
  aiOff: boolean;
  notice: string;
};

function emptySlot(): RegSlot {
  return { preview: null, file: null, ok: false, issues: [], skipped: false, checking: false };
}

function blank(): RegistrationPhotoState {
  return {
    slots: { front: emptySlot(), rear: emptySlot(), left: emptySlot(), right: emptySlot() },
    markings: null,
    draft: "",
    confirmed: false,
    aiOff: false,
    notice: "",
  };
}

const EMPTY: RegistrationPhotoState = blank();
const byHorse = new Map<string, RegistrationPhotoState>();
const listeners = new Map<string, Set<() => void>>();

function current(horseId: string) {
  return byHorse.get(horseId) ?? EMPTY;
}

function emit(horseId: string) {
  listeners.get(horseId)?.forEach((fn) => fn());
}

export function registrationPhotos(horseId: string) {
  return current(horseId);
}

export function patchRegistrationPhotos(
  horseId: string,
  patch: Partial<RegistrationPhotoState> | ((state: RegistrationPhotoState) => RegistrationPhotoState),
) {
  const prev = byHorse.get(horseId) ?? blank();
  const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
  byHorse.set(horseId, next);
  emit(horseId);
}

export function useRegistrationPhotos(horseId: string) {
  return useSyncExternalStore(
    (onStoreChange) => {
      let set = listeners.get(horseId);
      if (!set) {
        set = new Set();
        listeners.set(horseId, set);
      }
      set.add(onStoreChange);
      return () => set!.delete(onStoreChange);
    },
    () => current(horseId),
    () => current(horseId),
  );
}

export function passedPhotos(state: RegistrationPhotoState) {
  return REG_ANGLES.filter((id) => {
    const slot = state.slots[id];
    return !!slot.preview && slot.ok && slot.issues.length === 0 && !slot.checking;
  }).length;
}

/** A drawing is confirmed only when the owner already said so. A fresh AI draft stays unconfirmed. */
export function readMarkingsPayload(body: unknown): { description: string; status: string; aiOff: boolean } | null {
  if (!body || typeof body !== "object") return null;
  const row = body as {
    description?: unknown;
    status?: unknown;
    ai?: unknown;
    skipped?: unknown;
    available?: unknown;
    markings?: { description?: unknown; status?: unknown } | null;
  };
  const drawn = row.markings && typeof row.markings === "object" ? row.markings : row;
  const description = typeof drawn.description === "string" ? drawn.description : "";
  const status = typeof drawn.status === "string" ? drawn.status : "";
  const aiOff = row.ai === false || row.skipped === true || row.available === false;
  if (!description && !aiOff) return null;
  return { description, status, aiOff };
}
