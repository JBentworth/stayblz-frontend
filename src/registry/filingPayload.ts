import { localFormDate } from "./formStamp";

export type PaymentMethod = "card" | "general_account" | "aqha_account";

export type PrefillCard = {
  number: string;
  exp: string;
  name: string;
  zip: string;
  brand: string;
};

export type PrefillOwner = { name: string };

export type PrefillPayload = {
  proposedNames: string[];
  choices: { rush: boolean; overnight: null; membership: null };
  speed: "rush" | "standard";
  answers: Record<string, string>;
  confirmDate: boolean;
  owners: PrefillOwner[];
  paymentMethod: PaymentMethod | null;
  card: PrefillCard;
  applySignature: boolean;
};

export const EMPTY_CARD: PrefillCard = { number: "", exp: "", name: "", zip: "", brand: "visa" };

const ANSWER_KEYS: Record<string, string> = {
  "owner phone": "owner.phone",
  "daytime telephone number": "owner.phone",
  "owner email": "owner.email",
  "email address": "owner.email",
  "owner address": "owner.address",
  address: "owner.address",
  "owner zip": "owner.zip",
  "zip code": "owner.zip",
  "owner city and state": "owner.city_state",
  "city, state": "owner.city_state",
  "owner aqha id": "owner.member_id",
  "aqha id number": "owner.member_id",
  "aqha id": "owner.member_id",
  "aqha id #": "owner.member_id",
  "aqha id # if known": "owner.member_id",
  "owner's aqha id number": "owner.member_id",
  "owner aqha id number": "owner.member_id",
  "registration number": "horse.registration_number",
  "horse registration number": "horse.registration_number",
  "owner name": "owner.full_name",
  name: "owner.full_name",
};

/** Trim each choice, keep order, and drop empty trailing names. */
export function proposedNameList(choices: string[]) {
  const names = choices.map((name) => name.replace(/\s+/g, " ").trim().slice(0, 20));
  while (names.length && !names[names.length - 1]) names.pop();
  return names;
}

export function cardBrand(number: string) {
  const digits = number.replace(/\D/g, "");
  if (/^3[47]/.test(digits)) return "amex";
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return "mastercard";
  if (/^6(?:011|5)/.test(digits)) return "discover";
  return "visa";
}

export function answerKey(label: string) {
  const key = label.replace(/\s+/g, " ").trim().toLowerCase();
  return ANSWER_KEYS[key] ?? label;
}

export function answersForApi(answers: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [label, value] of Object.entries(answers)) {
    const clean = value.trim();
    if (!clean) continue;
    out[answerKey(label)] = clean;
    if (answerKey(label) !== label) out[label] = clean;
  }
  const leaseStart = (answers["Lease start date"] ?? "").trim();
  const leaseEnd = (answers["Lease end date"] ?? "").trim();
  if (leaseStart || leaseEnd) {
    const range = [leaseStart, leaseEnd].filter(Boolean).join(" - ");
    out["Lease dates (from - to)"] = range;
    out["lease.dates"] = range;
  }
  const secondaryName = (answers["Secondary party name"] ?? "").trim();
  const secondaryAddress = (answers["Secondary party address"] ?? "").trim();
  if (secondaryName || secondaryAddress) {
    const combined = [secondaryName, secondaryAddress].filter(Boolean).join(", ");
    out["Part 1: name and address of secondary party (if given to someone)"] = combined;
    out["duplicate.secondary"] = combined;
    if (secondaryName) out["duplicate.secondary_name"] = secondaryName;
    if (secondaryAddress) out["duplicate.secondary_address"] = secondaryAddress;
  }
  return out;
}

export function ownersForApi(owners: PrefillOwner[]) {
  return owners.map((owner) => ({ name: owner.name.trim() })).filter((owner) => owner.name);
}

export function cardForApi(card: { number: string; expiry: string; name: string; zip?: string }): PrefillCard {
  const expiryDigits = card.expiry.replace(/\D/g, "");
  const exp = expiryDigits.length >= 6 ? `${expiryDigits.slice(0, 2)}${expiryDigits.slice(4, 6)}` : expiryDigits.slice(0, 4);
  return {
    number: card.number.replace(/\D/g, ""),
    exp,
    name: card.name.trim(),
    zip: (card.zip ?? "").trim(),
    brand: cardBrand(card.number),
  };
}

export function filingPayload(input: {
  proposedNames: string[];
  speed: "" | "regular" | "rush";
  answers: Record<string, string>;
  owners: PrefillOwner[];
  paymentMethod: PaymentMethod | "" | "hand";
  card: { number: string; expiry: string; name: string; zip?: string };
  applySignature: boolean;
  confirmDate?: boolean;
  formDate?: string;
  registrationNumber?: string;
}): PrefillPayload {
  const paymentMethod = input.paymentMethod === "card" || input.paymentMethod === "general_account" || input.paymentMethod === "aqha_account"
    ? input.paymentMethod
    : null;
  const answers = answersForApi(input.answers);
  const registration = (input.registrationNumber ?? "").trim();
  if (registration && !answers["horse.registration_number"]) answers["horse.registration_number"] = registration;
  if (input.confirmDate !== false) answers["form.date"] = (input.formDate ?? localFormDate()).trim() || localFormDate();
  return {
    proposedNames: proposedNameList(input.proposedNames),
    choices: { rush: input.speed === "rush", overnight: null, membership: null },
    speed: input.speed === "rush" ? "rush" : "standard",
    answers,
    confirmDate: input.confirmDate !== false,
    owners: ownersForApi(input.owners),
    paymentMethod,
    card: paymentMethod === "card" ? cardForApi(input.card) : { ...EMPTY_CARD },
    applySignature: input.applySignature,
  };
}

export function needsProposedNames(doc: { key: string; title?: string; prefill?: { missing?: string[] } | null }) {
  if (/name_change|name_reservation|registration_application/i.test(doc.key)) return true;
  const missing = doc.prefill?.missing ?? [];
  return missing.some((label) => /name choice/i.test(label)) || /name change|name reservation/i.test(doc.title ?? "");
}

export function isNameChoiceField(label: string) {
  return /name choice/i.test(label);
}

export function isManualSignField(label: string) {
  const clean = label.replace(/\s+/g, " ").trim();
  if (/date of birth|birthdate|date of sale|lease dates|lease start|lease end|foaled/i.test(clean)) return false;
  return /signature/i.test(clean) || /^(date|date signed)$/i.test(clean);
}
