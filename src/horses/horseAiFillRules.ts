import type { HorseInput, HorseSex, HorseStatus } from "../components/community/api";
import { foalingStateCode, sexCode, yearFrom } from "./publicProfile";

const STATUS_LABELS: Record<HorseStatus, string> = {
  racing: "Racing",
  training: "In training",
  resting: "Resting",
  injured: "Injured",
  retired: "Retired",
  for_sale: "For sale",
  breeding: "Breeding",
};

export const AI_FILL_BUTTON = "AI Fill";

export const AI_FILL_FIELD_LABEL: Record<string, string> = {
  name: "Horse name",
  breed: "Breed",
  sex: "Sex",
  foaledYear: "Year foaled",
  color: "Colour",
  sire: "Sire",
  dam: "Dam",
  damSire: "Dam sire",
  status: "Status",
  trainer: "Trainer",
  location: "Location",
  stateBred: "Foaled in",
  inFoalTo: "In foal to",
  coverDate: "Cover date",
  description: "About",
  registrationNumber: "Registration Number",
};

export type HorseAiFillProfile = {
  name: string | null;
  breed: string | null;
  sex: string | null;
  foaledYear: number | null;
  color: string | null;
  sire: string | null;
  dam: string | null;
  damSire: string | null;
  status: string | null;
  trainer: string | null;
  location: string | null;
  stateBred: string | null;
  inFoalTo: string | null;
  coverDate: string | null;
  description: string | null;
  registrationNumber: string | null;
};

export type LiveLookupSource = "stayblz_records" | "public_records" | "none";

export const LIVE_LOOKUP_STAYBLZ_NOTICE = "Live lookup unavailable — filled from Stayblz records";
export const LIVE_LOOKUP_PUBLIC_NOTICE = "Live lookup unavailable — filled from public records";
export const LIVE_LOOKUP_UNAVAILABLE_NOTE =
  "Live lookup is temporarily unavailable. Enter details manually or try again later.";

export type HorseAiFillAnswer = {
  matched: boolean;
  partial: boolean;
  transient: boolean;
  profile: HorseAiFillProfile;
  filledFields: string[];
  missingFields: string[];
  sources: string[];
  note: string | null;
  liveLookupUnavailable: boolean;
  source: LiveLookupSource | null;
  code: string | null;
};

export type HorseAiFillLocks = {
  breed?: boolean;
  raceData?: boolean;
};

export type HorseAiFillWrite = {
  field: keyof HorseInput;
  label: string;
  value: string;
  previous: string;
};

const EMPTY_PROFILE: HorseAiFillProfile = {
  name: null,
  breed: null,
  sex: null,
  foaledYear: null,
  color: null,
  sire: null,
  dam: null,
  damSire: null,
  status: null,
  trainer: null,
  location: null,
  stateBred: null,
  inFoalTo: null,
  coverDate: null,
  description: null,
  registrationNumber: null,
};

const FILL_ORDER: (keyof HorseInput)[] = [
  "name",
  "breed",
  "sex",
  "foaledYear",
  "color",
  "sire",
  "dam",
  "damSire",
  "status",
  "trainer",
  "location",
  "stateBred",
  "inFoalTo",
  "coverDate",
  "description",
  "registrationNumber",
];

const RACE_DATA_LOCKED = new Set<keyof HorseInput>(["breed", "foaledYear", "sex", "sire", "dam", "trainer"]);

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, max = 240): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const next = value.replace(/\s+/g, " ").trim().slice(0, max);
  return next || null;
}

/** Keep paragraph breaks in About so a multi-sentence bio stays readable. */
function bioText(value: unknown, max = 4000): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const next = value.replace(/\r\n/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  return next || null;
}

function year(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1980 && value <= 2100) return value;
  const raw = text(value, 12);
  if (!raw) return null;
  const parsed = Number(yearFrom(raw) || raw);
  return Number.isInteger(parsed) && parsed >= 1980 && parsed <= 2100 ? parsed : null;
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const line = text(item, 200);
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

function statusCode(value: string): HorseStatus | "" {
  const raw = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (raw in STATUS_LABELS) return raw as HorseStatus;
  const named = (Object.keys(STATUS_LABELS) as HorseStatus[]).find((key) => STATUS_LABELS[key].toLowerCase() === value.trim().toLowerCase());
  return named ?? "";
}

function readProfile(body: Record<string, unknown> | null): HorseAiFillProfile {
  if (!body) return { ...EMPTY_PROFILE };
  return {
    name: text(body.name ?? body.horseName, 80),
    breed: text(body.breed, 60),
    sex: text(body.sex, 24),
    foaledYear: year(body.foaledYear ?? body.foalingYear ?? body.foaled_year),
    color: text(body.color ?? body.colour, 40),
    sire: text(body.sire, 80),
    dam: text(body.dam, 80),
    damSire: text(body.damSire ?? body.dam_sire, 80),
    status: text(body.status, 40),
    trainer: text(body.trainer, 80),
    location: text(body.location, 80),
    stateBred: text(body.stateBred ?? body.foalingState ?? body.foaledIn ?? body.state_bred, 40),
    inFoalTo: text(body.inFoalTo ?? body.in_foal_to, 80),
    coverDate: text(body.coverDate ?? body.cover_date, 10),
    description: bioText(body.description ?? body.about ?? body.bio, 4000),
    registrationNumber: text(
      body.registrationNumber ?? body.registration_number ?? body.registration ?? body.aqhaNumber ?? body.aqha_number,
      40,
    ),
  };
}

function profileHasFacts(profile: HorseAiFillProfile): boolean {
  return Boolean(
    profile.breed ||
      profile.sex ||
      profile.foaledYear ||
      profile.color ||
      profile.dam ||
      profile.damSire ||
      profile.trainer ||
      profile.location ||
      profile.stateBred ||
      profile.description ||
      profile.registrationNumber,
  );
}

function profileSource(root: Record<string, unknown>): Record<string, unknown> | null {
  return record(root.profile) ?? record(root.horse) ?? record(record(root.data)?.profile) ?? record(root.data);
}

function transientFlag(root: Record<string, unknown>, note: string | null): boolean {
  if (root.transient === true || root.retryable === true) return true;
  const code = (text(root.code, 80) || "").toLowerCase();
  if (code.includes("transient") || code.includes("timeout") || code.includes("unavailable")) return true;
  const status = (text(root.status ?? root.lookupStatus ?? root.lookup_status, 40) || "").toLowerCase();
  if (status === "transient" || status === "unavailable" || status === "timeout") return true;
  return Boolean(note && /could not finish/i.test(note));
}

function liveLookupSource(value: unknown): LiveLookupSource | null {
  const raw = (text(value, 40) || "").toLowerCase();
  if (raw === "stayblz_records" || raw === "public_records" || raw === "none") return raw;
  return null;
}

/** Notice after a match that used stored or public records because live lookup was down. */
export function liveLookupFallbackNotice(answer: Pick<HorseAiFillAnswer, "matched" | "liveLookupUnavailable" | "source">): string | null {
  if (!answer.matched || !answer.liveLookupUnavailable || answer.source === "none") return null;
  if (answer.source === "public_records") return LIVE_LOOKUP_PUBLIC_NOTICE;
  return LIVE_LOOKUP_STAYBLZ_NOTICE;
}

/** True when live lookup failed and nothing was filled. Old backends omit these fields. */
export function liveLookupUnavailableEmpty(
  answer: Pick<HorseAiFillAnswer, "matched" | "code" | "source" | "liveLookupUnavailable">,
): boolean {
  if (answer.matched) return false;
  if (answer.code === "live_lookup_unavailable" && (answer.source === "none" || answer.source == null)) return true;
  return answer.liveLookupUnavailable && answer.source === "none";
}

/** Read a POST /api/horses/ai-fill payload. An explicit unmatched answer stays unmatched. */
export function parseHorseAiFill(body: unknown): HorseAiFillAnswer {
  const root = record(body) ?? {};
  const nested = profileSource(root);
  const profile = readProfile(nested ?? (root.matched === false ? null : root));
  if (!profile.registrationNumber) {
    const fields = record(root.profileFields) ?? record(root.profile_fields) ?? record(root.identity);
    profile.registrationNumber = text(
      root.registrationNumber ??
        root.registration_number ??
        root.registration ??
        fields?.registrationNumber ??
        fields?.registration_number ??
        fields?.registration,
      40,
    );
  }
  if (!profile.registrationNumber) {
    for (const item of Array.isArray(root.facts) ? root.facts : []) {
      const row = record(item);
      const label = text(row?.label ?? row?.field ?? row?.key, 80)?.toLowerCase() ?? "";
      if (!/registration/.test(label)) continue;
      profile.registrationNumber = text(row?.value ?? row?.suggested ?? row?.text, 40);
      if (profile.registrationNumber) break;
    }
  }
  const matched = root.matched === false ? false : root.matched === true || profileHasFacts(profile);
  const note = text(root.note, 400);
  const code = text(root.code, 80);
  const source = liveLookupSource(root.source);
  const liveLookupUnavailable = root.liveLookupUnavailable === true;
  return {
    matched,
    partial: root.partial === true,
    transient: !matched && (transientFlag(root, note) || code === "live_lookup_unavailable" || liveLookupUnavailable),
    profile,
    filledFields: list(root.filledFields),
    missingFields: list(root.missingFields),
    sources: list(root.sources),
    note,
    liveLookupUnavailable,
    source,
    code,
  };
}

export function aiFillMissingLabels(form: Pick<HorseInput, "name" | "sire" | "dam">, unregistered: boolean): string[] {
  if (unregistered) {
    return [!form.sire.trim() ? "Sire" : "", !form.dam.trim() ? "Dam" : ""].filter(Boolean);
  }
  return !form.name.trim() ? ["Horse name"] : [];
}

export function aiFillReady(form: Pick<HorseInput, "name" | "sire" | "dam">, unregistered: boolean): boolean {
  if (unregistered) return Boolean(form.sire.trim() && form.dam.trim());
  return Boolean(form.name.trim());
}

export function aiFillHint(unregistered: boolean): string {
  if (unregistered) {
    return "Enter sire + dam to AI Fill. For unregistered horses, AI Fill pulls verified pedigree and parent details, such as breed and the dam's sire, and leaves unknown fields blank.";
  }
  return "Enter the registered name to AI Fill. Sire and dam are optional.";
}

function currentValue(form: HorseInput, field: keyof HorseInput): string {
  const value = form[field];
  if (value == null) return "";
  return String(value);
}

function blank(form: HorseInput, field: keyof HorseInput, initialStatus: HorseStatus): boolean {
  if (field === "foaledYear") return form.foaledYear == null;
  if (field === "sex") return !form.sex;
  if (field === "status") return form.status === initialStatus;
  return !currentValue(form, field).trim();
}

function locked(field: keyof HorseInput, locks: HorseAiFillLocks): boolean {
  if (locks.breed && field === "breed") return true;
  if (locks.raceData && RACE_DATA_LOCKED.has(field)) return true;
  return false;
}

function nextValue(profile: HorseAiFillProfile, field: keyof HorseInput): string {
  if (field === "sex") return sexCode(profile.sex || "");
  if (field === "foaledYear") return profile.foaledYear ? String(profile.foaledYear) : "";
  if (field === "stateBred") return foalingStateCode(profile.stateBred || "") || (/^[A-Za-z]{2}$/.test(profile.stateBred || "") ? (profile.stateBred || "").toUpperCase() : "");
  if (field === "status") return statusCode(profile.status || "");
  if (field === "coverDate") {
    const raw = profile.coverDate || "";
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
  }
  const value = profile[field as keyof HorseAiFillProfile];
  return typeof value === "string" ? value : "";
}

function sameText(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function foldName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactName(value: string) {
  return foldName(value).replace(/\s+/g, "");
}

function editDistance(left: string, right: string) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const prev = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const nextDiag = prev[j];
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + cost);
      diag = nextDiag;
    }
  }
  return prev[right.length];
}

function collapseRepeats(value: string) {
  return value.replace(/(.)\1+/g, "$1");
}

/** True when the published sire is the same name, a normalized match, or a close spelling of what was typed. */
export function closeHorseAiFillSpelling(typed: string, canonical: string) {
  const typedFold = foldName(typed);
  const canonicalFold = foldName(canonical);
  if (!typedFold || !canonicalFold) return false;
  if (typedFold === canonicalFold) return true;
  const typedCompact = compactName(typed);
  const canonicalCompact = compactName(canonical);
  if (!typedCompact || !canonicalCompact || typedCompact[0] !== canonicalCompact[0]) return false;
  if (Math.abs(typedCompact.length - canonicalCompact.length) > 2) return false;
  const budget = Math.max(typedCompact.length, canonicalCompact.length) <= 5 ? 1 : 2;
  if (editDistance(typedCompact, canonicalCompact) <= budget) return true;
  return editDistance(collapseRepeats(typedCompact), collapseRepeats(canonicalCompact)) <= budget;
}

export function sireSpellingNote(typed: string, canonical: string) {
  const next = canonical.trim();
  if (!next || typed.trim() === next) return "";
  if (!closeHorseAiFillSpelling(typed, next)) return "";
  return `Updated sire spelling to "${next}"`;
}

/** Fill blank fields from a matched profile. Typed values stay, except a tidy or close sire spelling correction. */
export function planHorseAiFillWrites(
  form: HorseInput,
  profile: HorseAiFillProfile,
  locks: HorseAiFillLocks,
  initialStatus: HorseStatus,
): HorseAiFillWrite[] {
  const writes: HorseAiFillWrite[] = [];
  for (const field of FILL_ORDER) {
    if (locked(field, locks)) continue;
    const next = nextValue(profile, field).trim();
    if (!next) continue;
    const current = currentValue(form, field);
    if (current === next) continue;
    const tidy = (field === "name" || field === "sire" || field === "dam") && current.trim() && sameText(current, next);
    const sireCorrection = field === "sire" && current.trim() && closeHorseAiFillSpelling(current, next);
    if (!blank(form, field, initialStatus) && !tidy && !sireCorrection) continue;
    if ((field === "inFoalTo" || field === "coverDate") && form.sex !== "mare" && nextValue(profile, "sex") !== "mare") continue;
    writes.push({
      field,
      label: AI_FILL_FIELD_LABEL[field] || field,
      value: next,
      previous: current,
    });
  }
  return writes;
}

export function applyHorseAiFillWrites(form: HorseInput, writes: HorseAiFillWrite[]): HorseInput {
  const next = { ...form };
  for (const write of writes) {
    if (write.field === "foaledYear") next.foaledYear = Number(write.value);
    else if (write.field === "sex") next.sex = write.value as HorseSex;
    else if (write.field === "status") next.status = write.value as HorseStatus;
    else (next as Record<string, unknown>)[write.field] = write.value;
  }
  return next;
}

export function undoHorseAiFillWrites(form: HorseInput, writes: HorseAiFillWrite[]): HorseInput {
  const next = { ...form };
  for (const write of writes) {
    if (write.field === "foaledYear") next.foaledYear = write.previous ? Number(write.previous) : null;
    else if (write.field === "sex") next.sex = write.previous as HorseSex;
    else if (write.field === "status") next.status = (write.previous || form.status) as HorseStatus;
    else (next as Record<string, unknown>)[write.field] = write.previous;
  }
  return next;
}

export function remainingBlankLabels(form: HorseInput, missingFields: string[]): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const key of missingFields) {
    const field = key as keyof HorseInput;
    if (field in AI_FILL_FIELD_LABEL && !blank(form, field, form.status)) continue;
    const label = AI_FILL_FIELD_LABEL[key] || key;
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  for (const field of ["breed", "sex", "foaledYear", "color", "dam", "damSire", "trainer", "location", "stateBred"] as (keyof HorseInput)[]) {
    if (!blank(form, field, form.status)) continue;
    const label = AI_FILL_FIELD_LABEL[field] || field;
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
}
