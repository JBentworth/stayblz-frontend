import type { HorseDetail } from "../components/community/api";
import type { RegistryForm } from "./documentCenterApi";
import { isManualSignField, isNameChoiceField, needsProposedNames } from "./filingPayload";
import type { PaymentMethod } from "./filingPayload";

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
  aqha_horse_name_change: "registration@aqha.org",
  aqha_brazilian_foal_registration_permit: "international@aqha.org",
};

/** Paper forms whose official PDF has a card block. Card numbers are sent for that request only and never stored. */
const CARD_FORMS = new Set([
  "aqha_registration_application",
  "aqha_transfer_report",
  "aqha_international_registration_application",
  "aqha_horse_name_change",
  "aqha_registration_lease_form",
  "aqha_embryo_transfer_enrollment",
  "aqha_frozen_embryo_permit_application",
  "aqha_frozen_embryo_permit_with_transfer",
  "aqha_retained_semen_rights_permit",
  "aqha_retained_semen_rights_permit_with_transfer",
  "aqha_duplicate_certificate",
  "aqha_corrected_certificate",
  "aqha_genetic_testing_order",
  "aqha_color_testing_order",
  "aqha_unknown_horse_research",
  "aqha_stallion_breeding_report",
]);

export function isJockeyClub(registry: unknown) {
  return typeof registry === "string" && /jockey|^jc$/i.test(registry.trim());
}

export function needsIdentity(doc: RegistryForm) {
  const text = `${doc.key} ${doc.title} ${doc.category ?? ""}`;
  if (/embryo|frozen semen|artificial insemination/i.test(text)) return false;
  return /registration application|live foal|foal registration/i.test(text) || (doc.category === "registration" && /registration/i.test(text));
}

export function hasCardFields(doc: RegistryForm, registry: string) {
  if (isJockeyClub(registry)) return false;
  return CARD_FORMS.has(doc.key) || !!doc.cardSurcharge || doc.paymentRequired === true;
}

export function filingEmail(doc: RegistryForm, registry: string) {
  if (isJockeyClub(registry)) return null;
  if (doc.mailOnly) return null;
  return doc.submission?.email || AQHA_FILING_EMAIL[doc.key] || null;
}

export function mailUsps(doc: RegistryForm) {
  return doc.submission?.mailUsps || doc.submission?.mailAddress || "AQHA, P.O. Box 200, Amarillo, TX 79168";
}

export function mailOvernight(doc: RegistryForm) {
  return doc.submission?.mailOvernight || "American Quarter Horse Association, 1600 Quarter Horse Dr., Amarillo, TX 79104";
}

export type WizardStep = {
  id: "photos" | "markings" | "details" | "owners" | "names" | "field" | "options" | "payment" | "sign" | "ir" | "workspace" | "submitted" | "done";
  label: string;
  field?: string;
  certificate?: boolean;
  optional?: boolean;
};

export const DATE_OF_BIRTH = "Date of birth (MM/DD/YYYY)";
export const DATE_OF_SALE = "Date of sale / date possession of horse actually changed (MM/DD/YYYY)";
export const LEASE_START = "Lease start date";
export const LEASE_END = "Lease end date";
export const COLOR_CORRECTION = "COLOR - correct horse color";
export const GENDER_CORRECTION = "GENDER - correct horse gender";
export const SECONDARY_NAME = "Secondary party name";
export const SECONDARY_ADDRESS = "Secondary party address";
export const REGISTRATION_NUMBER = "Registration number";
export const AQHA_FORMS_PAGE = "https://www.aqha.com/forms-and-resources";

export function officialFormUrl(doc: RegistryForm, extra?: string | null) {
  const candidates = [extra, doc.officialFormUrl, doc.pdfUrl, doc.officialPageUrl, doc.onlineUrl, AQHA_FORMS_PAGE];
  return candidates.find((url) => typeof url === "string" && /^https:\/\//i.test(url)) || AQHA_FORMS_PAGE;
}

export function wizardMissing(doc: RegistryForm, horse?: { registrationNumber?: string | null }) {
  const raw = (doc.prefill?.missing ?? []).filter((label) => !isManualSignField(label) && !isNameChoiceField(label));
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (label: string) => {
    const key = label.replace(/\s+/g, " ").trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(label);
  };
  for (const label of raw) {
    if (/lease dates/i.test(label)) {
      add(LEASE_START);
      add(LEASE_END);
      continue;
    }
    if (/secondary party/i.test(label) && /name and address/i.test(label)) {
      add(SECONDARY_NAME);
      add(SECONDARY_ADDRESS);
      continue;
    }
    add(label);
  }
  const fieldLabels = (doc.fields ?? []).map((field) => field.label ?? "");
  const listed = (pattern: RegExp) => fieldLabels.some((label) => pattern.test(label)) || raw.some((label) => pattern.test(label));
  if (/registration_application/i.test(doc.key) && !/international/i.test(doc.key) && listed(/date of birth|birthdate/i)) add(DATE_OF_BIRTH);
  if (/corrected_certificate/i.test(doc.key)) {
    add(COLOR_CORRECTION);
    add(GENDER_CORRECTION);
  }
  if (/transfer_report/i.test(doc.key)) add(DATE_OF_SALE);
  if (/lease/i.test(doc.key)) {
    add(LEASE_START);
    add(LEASE_END);
  }
  if (/duplicate_certificate/i.test(doc.key)) {
    add(SECONDARY_NAME);
    add(SECONDARY_ADDRESS);
  }
  if (/name_change/i.test(doc.key) && horse && !String(horse.registrationNumber ?? "").trim()) add(REGISTRATION_NUMBER);
  for (const field of doc.fields ?? []) {
    const input = `${field.input ?? ""}`.toLowerCase();
    const label = (field.label ?? "").trim();
    if (!label || /signature|photo/i.test(label) || input === "signature" || input === "photo") continue;
    if ((input === "choice" || input === "checkbox" || input === "date") && raw.some((item) => item.toLowerCase() === label.toLowerCase())) add(label);
  }
  return out;
}

export function pdfIsFinal(headers: Headers | { get(name: string): string | null }) {
  return headers.get("X-Stayblz-Pdf-Final") === "1" || headers.get("x-stayblz-pdf-final") === "1";
}

export function wizardSteps(doc: RegistryForm, registry: string, horse?: { registrationNumber?: string | null }): WizardStep[] {
  const jc = isJockeyClub(registry);
  const identity = needsIdentity(doc) && !(/embryo|frozen semen|artificial insemination/i.test(`${doc.key} ${doc.title}`) && jc);
  const steps: WizardStep[] = [];
  if (identity) {
    steps.push({ id: "photos", label: "Photos" });
    steps.push({ id: "markings", label: "Markings" });
  }
  const missing = wizardMissing(doc, horse);
  steps.push({ id: "details", label: missing.length ? "Details" : "Review" });
  if (!jc) steps.push({ id: "owners", label: "Owners" });
  if (!jc && needsProposedNames(doc)) steps.push({ id: "names", label: "New name choices" });
  for (const label of missing) {
    steps.push({
      id: "field",
      label,
      field: label,
      certificate: /breeder/i.test(label),
      optional: label === SECONDARY_NAME || label === SECONDARY_ADDRESS,
    });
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
  payment: "" | "hand" | PaymentMethod;
  answers: Record<string, string>;
  proposedNames: string[];
  owners: { name: string }[];
  ir: boolean;
};

const draftKey = (horseId: string, formKey: string) => `stayblz.filing.${horseId}.${formKey}`;

/** A draft the wizard wrote on open: still on step 1, with no answers. That is not a filing in progress. */
export function draftHasWork(draft: WizardDraft | null): boolean {
  if (!draft) return false;
  if (draft.index > 0 || draft.speed || draft.payment || draft.ir) return true;
  if ((draft.proposedNames ?? []).some((value) => value.trim())) return true;
  if ((draft.owners ?? []).some((owner) => owner.name.trim())) return true;
  return Object.values(draft.answers).some((value) => value.trim());
}

export function loadDraft(horseId: string, formKey: string): WizardDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(horseId, formKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardDraft;
    if (!parsed || typeof parsed.index !== "number") return null;
    const payment = parsed.payment === "card" || parsed.payment === "general_account" || parsed.payment === "aqha_account" || parsed.payment === "hand" ? parsed.payment : "";
    const draft = {
      index: parsed.index,
      speed: parsed.speed || "",
      payment,
      answers: parsed.answers ?? {},
      proposedNames: Array.isArray(parsed.proposedNames) ? parsed.proposedNames.map((name) => String(name ?? "")) : ["", "", ""],
      owners: Array.isArray(parsed.owners) ? parsed.owners.map((owner) => ({ name: String(owner?.name ?? "") })) : [],
      ir: !!parsed.ir,
    } as WizardDraft;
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
  const safe = { ...draft, payment: draft.payment === "card" ? "card" : draft.payment };
  localStorage.setItem(draftKey(horseId, formKey), JSON.stringify(safe));
}

export function clearDraft(horseId: string, formKey: string) {
  localStorage.removeItem(draftKey(horseId, formKey));
}

export function jcProgressKey(horseId: string, formKey: string) {
  return `stayblz.jc-progress.${horseId}.${formKey}`;
}

export function clearJcProgress(horseId: string, formKey: string) {
  localStorage.removeItem(jcProgressKey(horseId, formKey));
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

/** The one form File next should open. Unregistered horses start registration. A transfer in progress starts the transfer. */
export function nextFiling(
  forms: RegistryForm[],
  horse: { registrationNumber?: string | null; ownershipStatus?: string | null; status?: string },
): RegistryForm | null {
  if (!forms.length) return null;
  const transfer = forms.find((doc) => /transfer/i.test(`${doc.key} ${doc.title}`));
  const registration = forms.find((doc) => needsIdentity(doc));
  const pendingTransfer = /transfer/i.test(`${horse.ownershipStatus ?? ""} ${horse.status ?? ""}`);
  if (pendingTransfer && transfer && transfer.filing?.status !== "submitted" && transfer.filing?.status !== "accepted") return transfer;
  if (!String(horse.registrationNumber ?? "").trim() && registration) return registration;
  return forms.find((doc) => !doc.filing || doc.filing.status === "draft" || doc.filing.status === "downloaded") ?? registration ?? forms[0];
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
