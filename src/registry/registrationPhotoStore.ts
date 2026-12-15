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

export const FACE_MARKS = ["star", "strip", "blaze", "snip"] as const;
export const LEG_MARKS = ["none", "coronet", "pastern", "sock", "stocking"] as const;
export const LEGS = ["leftFore", "rightFore", "leftHind", "rightHind"] as const;

export type FaceMark = (typeof FACE_MARKS)[number];
export type LegMark = (typeof LEG_MARKS)[number];
export type LegName = (typeof LEGS)[number];

export type HorseMarkings = {
  face: FaceMark[];
  legs: Record<LegName, LegMark>;
  description: string;
};

export const FACE_LABEL: Record<FaceMark, string> = { star: "Star", strip: "Strip", blaze: "Blaze", snip: "Snip" };
export const LEG_LABEL: Record<LegMark, string> = { none: "None", coronet: "Coronet", pastern: "Pastern", sock: "Sock", stocking: "Stocking" };
export const LEG_NAME: Record<LegName, string> = {
  leftFore: "Left fore",
  rightFore: "Right fore",
  leftHind: "Left hind",
  rightHind: "Right hind",
};

export function emptyMarkings(): HorseMarkings {
  return {
    face: [],
    legs: { leftFore: "none", rightFore: "none", leftHind: "none", rightHind: "none" },
    description: "",
  };
}

export function describeMarkings(markings: HorseMarkings) {
  const face = markings.face.map((mark) => FACE_LABEL[mark]).join(", ");
  const legs = LEGS.filter((leg) => markings.legs[leg] !== "none").map((leg) => `${LEG_NAME[leg]} ${LEG_LABEL[markings.legs[leg]].toLowerCase()}`);
  return [face, ...legs].filter(Boolean).join(". ").slice(0, 500);
}

function asFace(value: unknown): FaceMark[] {
  const raw = Array.isArray(value) ? value : [];
  const out: FaceMark[] = [];
  for (const item of raw) {
    if (typeof item === "string" && (FACE_MARKS as readonly string[]).includes(item) && !out.includes(item as FaceMark)) out.push(item as FaceMark);
  }
  return out;
}

function asLeg(value: unknown): LegMark {
  return typeof value === "string" && (LEG_MARKS as readonly string[]).includes(value) ? (value as LegMark) : "none";
}

export function parseMarkings(value: unknown): HorseMarkings | null {
  if (!value || typeof value !== "object") return null;
  const body = value as { face?: unknown; legs?: unknown; description?: unknown };
  const legs = body.legs && typeof body.legs === "object" ? (body.legs as Record<string, unknown>) : {};
  const markings = emptyMarkings();
  markings.face = asFace(body.face);
  for (const leg of LEGS) markings.legs[leg] = asLeg(legs[leg]);
  markings.description = typeof body.description === "string" ? body.description : describeMarkings(markings);
  return markings;
}

export type RegistrationPhotoState = {
  slots: Record<RegAngle, RegSlot>;
  chart: HorseMarkings;
  svg: string;
  draft: string;
  confirmed: boolean;
  aiOff: boolean;
  /** idle until the four photos pass, then one draw. done means we already asked, or a saved drawing was loaded. */
  draw: "idle" | "pending" | "done";
  drawToken: number;
  notice: string;
};

function emptySlot(): RegSlot {
  return { preview: null, file: null, ok: false, issues: [], skipped: false, checking: false };
}

function blank(): RegistrationPhotoState {
  return {
    slots: { front: emptySlot(), rear: emptySlot(), left: emptySlot(), right: emptySlot() },
    chart: emptyMarkings(),
    svg: "",
    draft: "",
    confirmed: false,
    aiOff: false,
    draw: "idle",
    drawToken: 0,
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

export function resetRegistrationPhotos(horseId: string) {
  byHorse.set(horseId, blank());
  emit(horseId);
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

/** Saved markings from GET, draw, or confirm. Nulls mean nothing is stored yet. */
export function readMarkingsRecord(body: unknown): { status: string; chart: HorseMarkings; svg: string } | null {
  if (!body || typeof body !== "object") return null;
  const row = body as { status?: unknown; markings?: unknown; svg?: unknown };
  if (row.status == null && row.markings == null && (row.svg == null || row.svg === "")) return null;
  const chart = parseMarkings(row.markings) ?? emptyMarkings();
  return {
    status: typeof row.status === "string" ? row.status : "",
    chart,
    svg: typeof row.svg === "string" ? row.svg : "",
  };
}
