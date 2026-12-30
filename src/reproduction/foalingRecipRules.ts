import { ApiError } from "../api";
import { addCalendarDays, expectedFoalingFrom } from "./dates";

export type RecipDateKind = "due" | "bred" | "transfer";

export type FoalingCarrying = {
  pregnancyId: string | null;
  sireName: string;
  stallionId: string | null;
  donorMareName: string;
  donorHorseId: string | null;
  conceptionDate: string | null;
  transferDate: string | null;
  expectedFoalingDate: string | null;
};

export type DonorMareChoice = {
  memberHorseId: string;
  horseName: string;
};

export type RecipCrossDraft = {
  sireName: string;
  stallionId: string;
  donorMareName: string;
  donorHorseId: string;
  dateKind: RecipDateKind;
  dateValue: string;
  providerName: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asTextOrNull(value: unknown): string | null {
  const text = asText(value);
  return text ? text : null;
}

function asDayOrNull(value: unknown): string | null {
  const text = asText(value);
  return DAY.test(text) ? text.slice(0, 10) : null;
}

export function carryingLabel(sireName: string | null | undefined, donorMareName: string | null | undefined): string | null {
  const sire = asText(sireName);
  const donor = asText(donorMareName);
  if (sire && donor) return `Carrying: ${sire} x ${donor}`;
  if (sire) return `Carrying: ${sire}`;
  if (donor) return `Carrying: ${donor}`;
  return null;
}

export function parseCarrying(row: unknown): FoalingCarrying | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const sireName = asText(bag.sireName ?? bag.sire_name);
  const donorMareName = asText(bag.donorMareName ?? bag.donor_mare_name);
  const pregnancyId = asTextOrNull(bag.pregnancyId ?? bag.pregnancy_id);
  if (!sireName && !donorMareName && !pregnancyId) return null;
  return {
    pregnancyId,
    sireName,
    stallionId: asTextOrNull(bag.stallionId ?? bag.stallion_id),
    donorMareName,
    donorHorseId: asTextOrNull(bag.donorHorseId ?? bag.donor_horse_id),
    conceptionDate: asDayOrNull(bag.conceptionDate ?? bag.conception_date),
    transferDate: asDayOrNull(bag.transferDate ?? bag.transfer_date),
    expectedFoalingDate: asDayOrNull(bag.expectedFoalingDate ?? bag.expected_foaling_date),
  };
}

export function pregnancyDonorName(
  pregnancy: { donorMareName?: string | null; donorHorseId?: string | null } | null | undefined,
  names?: Map<string, string>,
): string {
  const typed = asText(pregnancy?.donorMareName);
  if (typed) return typed;
  const id = asText(pregnancy?.donorHorseId);
  return id && names ? asText(names.get(id)) : "";
}

export function showPregnancyDonor(
  pregnancy: { donorMareName?: string | null; donorHorseId?: string | null; carryingHorseId?: string | null } | null | undefined,
  names?: Map<string, string>,
): string {
  const donor = pregnancyDonorName(pregnancy, names);
  if (!donor) return "";
  const donorId = asText(pregnancy?.donorHorseId);
  const carryingId = asText(pregnancy?.carryingHorseId);
  if (donorId && carryingId && donorId === carryingId) return "";
  return donor;
}

export function conceptionFromTransfer(transferDate: string): string {
  return DAY.test(transferDate) ? addCalendarDays(transferDate, -7) : "";
}

export function dueFromRecipDate(kind: RecipDateKind, dateValue: string): string {
  if (!DAY.test(dateValue)) return "";
  if (kind === "due") return dateValue;
  if (kind === "bred") return expectedFoalingFrom(dateValue);
  return expectedFoalingFrom(conceptionFromTransfer(dateValue));
}

export function recipDateKindFromCarrying(carrying: FoalingCarrying | null | undefined): RecipDateKind {
  if (carrying?.expectedFoalingDate) return "due";
  if (carrying?.conceptionDate) return "bred";
  if (carrying?.transferDate) return "transfer";
  return "due";
}

export function recipDateValueFromCarrying(carrying: FoalingCarrying | null | undefined, kind = recipDateKindFromCarrying(carrying)): string {
  if (!carrying) return "";
  if (kind === "due") return carrying.expectedFoalingDate ?? "";
  if (kind === "bred") return carrying.conceptionDate ?? "";
  return carrying.transferDate ?? "";
}

export function emptyRecipCross(carrying?: FoalingCarrying | null): RecipCrossDraft {
  const dateKind = recipDateKindFromCarrying(carrying);
  return {
    sireName: carrying?.sireName ?? "",
    stallionId: carrying?.stallionId ?? "",
    donorMareName: carrying?.donorMareName ?? "",
    donorHorseId: carrying?.donorHorseId ?? "",
    dateKind,
    dateValue: recipDateValueFromCarrying(carrying, dateKind),
    providerName: "",
  };
}

export function recipCrossError(draft: RecipCrossDraft, recipHorseId?: string | null): string {
  if (!draft.sireName.trim()) return "Type the sire of the foal she is carrying.";
  if (!draft.donorMareName.trim()) return "Type the donor mare, or pick her from the barn list.";
  if (draft.donorHorseId && recipHorseId && draft.donorHorseId === recipHorseId) {
    return "The donor mare cannot be the recip herself.";
  }
  if (!DAY.test(draft.dateValue)) {
    if (draft.dateKind === "due") return "Pick the due date, or switch to the breeding date or transfer date.";
    if (draft.dateKind === "bred") return "Pick the breeding date, or switch to the due date or transfer date.";
    return "Pick the transfer date, or switch to the due date or breeding date.";
  }
  return "";
}

export function recipDatePayload(kind: RecipDateKind, dateValue: string): Record<string, string> {
  if (!DAY.test(dateValue)) return {};
  if (kind === "due") return { expectedFoalingDate: dateValue };
  if (kind === "bred") return { conceptionDate: dateValue };
  return { transferDate: dateValue };
}

export function recipCrossPayload(draft: RecipCrossDraft): Record<string, unknown> {
  const body: Record<string, unknown> = {
    sireName: draft.sireName.trim(),
    donorMareName: draft.donorMareName.trim(),
    donorHorseId: draft.donorHorseId.trim() || null,
    stallionId: draft.stallionId.trim() || null,
    ...recipDatePayload(draft.dateKind, draft.dateValue),
  };
  if (draft.providerName.trim()) body.providerName = draft.providerName.trim();
  return body;
}

export function recipPatchPayload(
  draft: RecipCrossDraft,
  original: FoalingCarrying | null | undefined,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    sireName: draft.sireName.trim(),
    donorMareName: draft.donorMareName.trim(),
    donorHorseId: draft.donorHorseId.trim() || null,
    stallionId: draft.stallionId.trim() || null,
  };
  if (draft.providerName.trim()) body.providerName = draft.providerName.trim();
  const next = recipDatePayload(draft.dateKind, draft.dateValue);
  if (next.expectedFoalingDate && next.expectedFoalingDate !== (original?.expectedFoalingDate ?? "")) {
    body.expectedFoalingDate = next.expectedFoalingDate;
  }
  if (next.conceptionDate && next.conceptionDate !== (original?.conceptionDate ?? "")) {
    body.conceptionDate = next.conceptionDate;
  }
  if (next.transferDate && next.transferDate !== (original?.transferDate ?? "")) {
    body.transferDate = next.transferDate;
  }
  return body;
}

export function newRecipIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `recip-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function recipConflictHelp(error: unknown): { message: string; reuse: boolean } | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (error.code === "recip_reuse_required") {
    return {
      reuse: true,
      message: error.message || "That recip was checked out earlier. Choose her from the barn list to use her again.",
    };
  }
  if (error.code === "recip_conflict") {
    return {
      reuse: false,
      message: error.message || "A recip with that name or tag is already checked in for another client or cross.",
    };
  }
  return null;
}

export function looksLikeTag(value: string): boolean {
  const text = value.trim();
  return /^#?\d+[A-Za-z]?$/.test(text) || /^[A-Za-z]?\d{1,6}$/.test(text);
}

export function recipHorseFields(nameOrTag: string): { horseName?: string; tagNumber?: string } {
  const text = nameOrTag.trim();
  if (!text) return {};
  if (looksLikeTag(text)) return { tagNumber: text.replace(/^#/, ""), horseName: text.replace(/^#/, "") };
  return { horseName: text };
}

export function filterDonorMares(mares: DonorMareChoice[], query: string, excludeHorseId?: string | null): DonorMareChoice[] {
  const needle = query.trim().toLowerCase();
  return mares
    .filter((mare) => mare.memberHorseId !== excludeHorseId)
    .filter((mare) => !needle || mare.horseName.toLowerCase().includes(needle))
    .slice(0, 8);
}

export function donorMaresFrom(input: {
  barn: Array<{ id: string; horseName: string; sex?: string }>;
  mares: Array<{ memberHorseId: string; horseName: string }>;
  isMare: (sex: string) => boolean;
}): DonorMareChoice[] {
  const byId = new Map<string, DonorMareChoice>();
  for (const horse of input.barn) {
    if (horse.sex && !input.isMare(horse.sex) && horse.sex.trim().toLowerCase() !== "not recorded") continue;
    byId.set(horse.id, { memberHorseId: horse.id, horseName: horse.horseName || "Mare" });
  }
  for (const mare of input.mares) {
    if (!byId.has(mare.memberHorseId)) {
      byId.set(mare.memberHorseId, { memberHorseId: mare.memberHorseId, horseName: mare.horseName || "Mare" });
    }
  }
  return [...byId.values()].sort((a, b) => a.horseName.localeCompare(b.horseName));
}
