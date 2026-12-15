import type { HorseDetail } from "../components/community/api";
import type { RegistryForm } from "./documentCenterApi";

/** Interactive Registration home. Per-form Submit links are not published as stable URLs. */
export const JOCKEY_CLUB_IR = "https://www.registry.jockeyclub.com";

/**
 * Interactive Registration is never embedded. The home page can paint in a frame, but Log In
 * goes to auth.equineline.com, which sends X-Frame-Options: DENY and frame-ancestors 'none'.
 * A framed login is a blank page. Phones open the site in the browser. Desktop opens a window.
 */
export function jcSurface(): "phone" | "window" {
  if (typeof window === "undefined") return "window";
  if (window.matchMedia("(max-width: 800px)").matches) return "phone";
  return "window";
}

export function openJockeyClubWindow() {
  const width = Math.max(480, Math.round(window.screen.availWidth / 2));
  const height = window.screen.availHeight;
  const left = Math.max(0, window.screen.availWidth - width);
  return window.open(JOCKEY_CLUB_IR, "jockey-club", `popup=yes,width=${width},height=${height},left=${left},top=0`);
}

/**
 * AQHA addresses named on aqha.com or an AQHA form. inquiries@jockeyclub.com is questions only and is not listed.
 * Anything else is mail or the Jockey Club site. Do not invent an address.
 */
export const AQHA_FILING_EMAIL: Record<string, string> = {
  aqha_registration_application: "registration@aqha.org",
  aqha_stallion_breeding_report: "sbr@aqha.org",
  aqha_corrected_certificate: "registration@aqha.org",
  aqha_international_registration_application: "internationalreg@aqha.org",
  aqha_dna_identity_form: "registration@aqha.org",
  aqha_brazilian_foal_registration_permit: "international@aqha.org",
};

/** Paper forms whose official PDF has a card block. The number is typed into that copy in the browser only. */
const CARD_FORMS = new Set(["aqha_registration_application", "aqha_transfer_report", "aqha_international_registration_application"]);

export function isJockeyClub(registry: unknown) {
  return typeof registry === "string" && /jockey|^jc$/i.test(registry.trim());
}

export function needsIdentity(doc: RegistryForm) {
  const text = `${doc.key} ${doc.title} ${doc.category ?? ""}`;
  if (/embryo|frozen semen|artificial insemination/i.test(text)) return false;
  return /registration application|live foal|foal registration/i.test(text) || (doc.category === "registration" && /registration/i.test(text));
}

export function hasCardFields(doc: RegistryForm, registry: string) {
  return !isJockeyClub(registry) && CARD_FORMS.has(doc.key);
}

export function filingEmail(doc: RegistryForm, registry: string) {
  if (isJockeyClub(registry)) return null;
  return AQHA_FILING_EMAIL[doc.key] ?? null;
}

export type WizardStep = {
  id: "photos" | "markings" | "details" | "field" | "options" | "payment" | "sign" | "ir" | "workspace" | "submitted" | "done";
  label: string;
  field?: string;
  certificate?: boolean;
};

export function wizardSteps(doc: RegistryForm, registry: string): WizardStep[] {
  const jc = isJockeyClub(registry);
  const identity = needsIdentity(doc) && !(/embryo|frozen semen|artificial insemination/i.test(`${doc.key} ${doc.title}`) && jc);
  const steps: WizardStep[] = [];
  if (identity) {
    steps.push({ id: "photos", label: "Photos" });
    steps.push({ id: "markings", label: "Markings" });
  }
  const missing = doc.prefill?.missing ?? [];
  steps.push({ id: "details", label: missing.length ? "Details" : "Review" });
  for (const label of missing) {
    steps.push({ id: "field", label, field: label, certificate: /breeder/i.test(label) });
  }
  if (!jc || missing.length) steps.push({ id: "options", label: "Options" });
  if (hasCardFields(doc, registry)) steps.push({ id: "payment", label: "Payment" });
  if (jc) {
    steps.push({ id: "workspace", label: "Jockey Club" });
  } else {
    steps.push({ id: "sign", label: "Sign" });
    steps.push({ id: "submitted", label: "Send" });
  }
  steps.push({ id: "done", label: "Done" });
  return steps;
}

export function fieldInput(label: string): "date" | "member" | "text" {
  if (/date|foaled/i.test(label)) return "date";
  if (/member|aqha id|phone|microchip/i.test(label)) return "member";
  return "text";
}

export type WizardDraft = {
  index: number;
  speed: "" | "regular" | "rush";
  payment: "" | "hand";
  answers: Record<string, string>;
  ir: boolean;
};

const draftKey = (horseId: string, formKey: string) => `stayblz.filing.${horseId}.${formKey}`;

/** A draft the wizard wrote on open: still on step 1, with no answers. That is not a filing in progress. */
export function draftHasWork(draft: WizardDraft | null): boolean {
  if (!draft) return false;
  if (draft.index > 0 || draft.speed || draft.payment || draft.ir) return true;
  return Object.values(draft.answers).some((value) => value.trim());
}

export function loadDraft(horseId: string, formKey: string): WizardDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(horseId, formKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardDraft;
    if (!parsed || typeof parsed.index !== "number") return null;
    const draft = { index: parsed.index, speed: parsed.speed || "", payment: parsed.payment === "hand" ? "hand" : "", answers: parsed.answers ?? {}, ir: !!parsed.ir } as WizardDraft;
    if (!draftHasWork(draft)) {
      localStorage.removeItem(draftKey(horseId, formKey));
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

/** Drop blank filing drafts left in this browser. Real progress is kept. */
export function clearEmptyDrafts(horseId: string) {
  const prefix = `stayblz.filing.${horseId}.`;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) keys.push(key.slice(prefix.length));
  }
  for (const formKey of keys) loadDraft(horseId, formKey);
}

export function saveDraft(horseId: string, formKey: string, draft: WizardDraft) {
  localStorage.setItem(draftKey(horseId, formKey), JSON.stringify(draft));
}

export function clearDraft(horseId: string, formKey: string) {
  localStorage.removeItem(draftKey(horseId, formKey));
}

/** Button taps from the horse profile to sent. Typing and chip edits are not counted. */
export function tapCount(input: {
  jc: boolean;
  identity: boolean;
  photosReady: boolean;
  markingsConfirmed: boolean;
  missing: number;
  card: boolean;
}) {
  let taps = 1;
  if (input.identity && !input.photosReady) taps += 1;
  if (input.identity && !input.markingsConfirmed) taps += 1;
  if (input.missing > 0) taps += 1;
  taps += input.missing;
  if (!input.jc && input.missing === 0) taps += 1;
  taps += 1;
  if (input.card) taps += 1;
  taps += 2;
  return taps;
}

export function jcProgressKey(horseId: string, formKey: string) {
  return `stayblz.jc-progress.${horseId}.${formKey}`;
}

function isFoalReport(doc: RegistryForm) {
  return /live foal|foal report/i.test(`${doc.key} ${doc.title}`);
}

function stillOpen(doc: RegistryForm) {
  return doc.filing?.status !== "submitted" && doc.filing?.status !== "accepted";
}

/** A catalog page, a registry number, or papers on file means this horse is already registered. */
function alreadyRegistered(horse: { registrationNumber?: string | null; registryDocumented?: boolean; catalog?: boolean }) {
  return !!String(horse.registrationNumber ?? "").trim() || !!horse.registryDocumented || !!horse.catalog;
}

/** Months from a foaling year. A missing year is unknown, not a newborn. */
function yearMonths(year: number | null | undefined, now = new Date()) {
  if (!year || year < 1980) return null;
  return (now.getFullYear() - year) * 12 + now.getMonth();
}

/**
 * The one form File next should open. A transfer in progress starts the transfer.
 * An unregistered horse starts a registration application. A live foal report opens
 * only in the foaling month. Anything else stays on the form list.
 */
export function nextFiling(
  forms: RegistryForm[],
  horse: { registrationNumber?: string | null; ownershipStatus?: string | null; status?: string; foaledYear?: number | null; registryDocumented?: boolean; catalog?: boolean },
): RegistryForm | null {
  if (!forms.length) return null;
  const transfer = forms.find((doc) => /transfer/i.test(`${doc.key} ${doc.title}`));
  const pendingTransfer = /transfer/i.test(`${horse.ownershipStatus ?? ""} ${horse.status ?? ""}`);
  if (pendingTransfer && transfer && stillOpen(transfer)) return transfer;
  const months = yearMonths(horse.foaledYear);
  const foalingMonth = months !== null && months < 1;
  const foal = forms.find((doc) => isFoalReport(doc) && stillOpen(doc));
  if (alreadyRegistered(horse)) return foalingMonth && foal ? foal : null;
  const registration = forms.find((doc) => needsIdentity(doc) && !isFoalReport(doc) && stillOpen(doc));
  if (registration) return registration;
  return foalingMonth && foal ? foal : null;
}

export function copyRows(horse: HorseDetail, markings: string, answers: Record<string, string>) {
  const rows: { label: string; value: string }[] = [
    { label: "Horse", value: horse.name },
    { label: "Sex", value: horse.sex ?? "" },
    { label: "Color", value: horse.color },
    { label: "Foaled", value: horse.foaledYear ? String(horse.foaledYear) : "" },
    { label: "Sire", value: horse.sire },
    { label: "Dam", value: horse.dam },
    { label: "Location", value: horse.location },
    { label: "Registration number", value: horse.registrationNumber ?? "" },
    { label: "Markings", value: markings },
  ];
  for (const [label, value] of Object.entries(answers)) rows.push({ label, value });
  return rows;
}
