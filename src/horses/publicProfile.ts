import { FOALING_STATES } from "../components/community/foalingStates";
import { racingAgeFromFoaled } from "../share/racingAge";

/** Fields a public horse lookup can return. */
export const PROFILE_KEYS = [
  "breed",
  "sex",
  "color",
  "foalingYear",
  "foalingDate",
  "foaledIn",
  "breeder",
  "sire",
  "dam",
  "damSire",
  "owner",
  "trainer",
  "jockey",
  "careerRecord",
  "careerEarnings",
  "peakSpeedFigure",
  "location",
  "registrationNumber",
] as const;

export type ProfileKey = (typeof PROFILE_KEYS)[number];

export type PublicRaceRow = {
  date: string;
  track: string;
  race: string;
  finish: string;
  speedFigure: string;
  chartUrl: string;
};

export type PublicReferenceLink = { label: string; url: string };

export type PublicProfile = {
  horseName: string;
  matched: boolean;
  fields: Partial<Record<ProfileKey, string>>;
  fieldSources: Partial<Record<ProfileKey, string>>;
  facts: { label: string; value: string; source: string }[];
  raceHistory: PublicRaceRow[];
  suggestedBio: string;
  referenceLinks: PublicReferenceLink[];
  sources: string[];
};

export type PublicLookupQuery = {
  name: string;
  breed?: string;
  sire?: string;
  dam?: string;
  foalingYear?: number | null;
  sex?: string;
  color?: string;
};

const SEX_CODE: Record<string, string> = {
  colt: "colt",
  c: "colt",
  filly: "filly",
  f: "filly",
  mare: "mare",
  m: "mare",
  stallion: "stallion",
  horse: "stallion",
  h: "stallion",
  gelding: "gelding",
  g: "gelding",
  ridgling: "ridgling",
  rig: "ridgling",
};

const KEY_ALIASES: Record<string, ProfileKey> = {
  breed: "breed",
  sex: "sex",
  gender: "sex",
  color: "color",
  colour: "color",
  foalingyear: "foalingYear",
  foaledyear: "foalingYear",
  foalyear: "foalingYear",
  yearfoaled: "foalingYear",
  year: "foalingYear",
  foalingdate: "foalingDate",
  foaleddate: "foalingDate",
  foaled: "foalingDate",
  datefoaled: "foalingDate",
  foaledin: "foaledIn",
  foalingstate: "foaledIn",
  statebred: "foaledIn",
  state: "foaledIn",
  breeder: "breeder",
  sire: "sire",
  dam: "dam",
  damsire: "damSire",
  broodmaresire: "damSire",
  owner: "owner",
  trainer: "trainer",
  jockey: "jockey",
  careerrecord: "careerRecord",
  racerecord: "careerRecord",
  record: "careerRecord",
  careerearnings: "careerEarnings",
  earnings: "careerEarnings",
  careerprize: "careerEarnings",
  peakspeedfigure: "peakSpeedFigure",
  speedfigure: "peakSpeedFigure",
  peakspeed: "peakSpeedFigure",
  location: "location",
  registrationnumber: "registrationNumber",
  registration: "registrationNumber",
  registrationno: "registrationNumber",
  regnumber: "registrationNumber",
};

export const PROFILE_LABEL: Record<ProfileKey, string> = {
  breed: "Breed",
  sex: "Sex",
  color: "Color",
  foalingYear: "Foaling year",
  foalingDate: "Foaling date",
  foaledIn: "Foaled in",
  breeder: "Breeder",
  sire: "Sire",
  dam: "Dam",
  damSire: "Dam sire",
  owner: "Owner",
  trainer: "Trainer",
  jockey: "Jockey",
  careerRecord: "Career record",
  careerEarnings: "Career earnings",
  peakSpeedFigure: "Peak speed figure",
  location: "Location",
  registrationNumber: "Registration Number",
};

const EMPTY: PublicProfile = {
  horseName: "",
  matched: false,
  fields: {},
  fieldSources: {},
  facts: [],
  raceHistory: [],
  suggestedBio: "",
  referenceLinks: [],
  sources: [],
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, max = 240): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function bioText(value: unknown, max = 4000): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

function keyOf(value: unknown): ProfileKey | null {
  const raw = text(value).toLowerCase().replace(/[^a-z0-9]/g, "");
  return KEY_ALIASES[raw] ?? null;
}

function readValue(value: unknown): { text: string; source: string } {
  if (typeof value === "string" || typeof value === "number") return { text: text(value), source: "" };
  const row = record(value);
  if (!row) return { text: "", source: "" };
  return {
    text: text(row.value ?? row.suggested ?? row.text ?? row.fact),
    source: text(row.source ?? row.from ?? row.origin),
  };
}

function putField(profile: PublicProfile, key: ProfileKey | null, value: unknown, source = "") {
  if (!key) return;
  const read = readValue(value);
  const shown = read.text;
  if (!shown) return;
  if (!profile.fields[key]) profile.fields[key] = shown;
  const from = source || read.source;
  if (from && !profile.fieldSources[key]) profile.fieldSources[key] = from;
}

function pushSource(list: string[], source: string) {
  const line = source.trim();
  if (line && !list.includes(line)) list.push(line);
}

function safeUrl(value: unknown): string {
  const raw = text(value, 500);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    return "";
  }
  return "";
}

function finishText(value: unknown): string {
  const raw = text(value, 12).replace(/(st|nd|rd|th)$/i, "");
  if (!raw || raw === "0") return "";
  return /^\d+$/.test(raw) ? raw : text(value, 12);
}

function raceRow(value: unknown): PublicRaceRow | null {
  const row = record(value);
  if (!row) return null;
  const date = text(row.date ?? row.raceDate ?? row.race_date, 10).slice(0, 10);
  const track = text(row.track ?? row.trackName ?? row.track_name, 80);
  if (!date && !track) return null;
  const chart = safeUrl(row.chartUrl ?? row.chart_url ?? row.chart);
  return {
    date,
    track,
    race: text(row.race ?? row.raceName ?? row.race_name ?? row.name, 120),
    finish: finishText(row.finish ?? row.finishPosition ?? row.position),
    speedFigure: text(row.speedFigure ?? row.speed_figure ?? row.speed, 12),
    chartUrl: chart,
  };
}

function linkRow(value: unknown): PublicReferenceLink | null {
  if (typeof value === "string") {
    const url = safeUrl(value);
    if (!url) return null;
    return { label: new URL(url).hostname.replace(/^www\./, ""), url };
  }
  const row = record(value);
  if (!row) return null;
  const url = safeUrl(row.url ?? row.href ?? row.link);
  if (!url) return null;
  return { label: text(row.label ?? row.title ?? row.name, 80) || new URL(url).hostname.replace(/^www\./, ""), url };
}

function collectList(root: Record<string, unknown>, keys: string[]): unknown[] {
  const rows: unknown[] = [];
  for (const key of keys) {
    const list = root[key];
    if (Array.isArray(list)) rows.push(...list);
  }
  return rows;
}

/** Read a lookup or public-facts payload. An explicit `matched: false` stays unmatched. */
export function parsePublicProfile(body: unknown): PublicProfile {
  const root = record(body);
  if (!root) return EMPTY;
  const profile: PublicProfile = {
    horseName: text(root.horseName ?? root.horse_name ?? root.name, 80),
    matched: false,
    fields: {},
    fieldSources: {},
    facts: [],
    raceHistory: [],
    suggestedBio: "",
    referenceLinks: [],
    sources: [],
  };

  const bags = [record(root.profileFields), record(root.profile_fields), record(root.profile), record(root.identity)];
  for (const bag of bags) {
    if (!bag) continue;
    for (const [key, value] of Object.entries(bag)) putField(profile, keyOf(key), value);
  }
  putField(profile, "registrationNumber", root.registrationNumber ?? root.registration_number ?? root.registration);

  const suggestionRows = collectList(root, ["suggestions", "facts", "fields", "publicFacts"]);
  for (const item of suggestionRows) {
    const row = record(item);
    if (!row) continue;
    const key = keyOf(row.field ?? row.key ?? row.name ?? row.label);
    const source = text(row.source ?? row.from ?? row.origin);
    putField(profile, key, row.suggested ?? row.value ?? row.text ?? row.fact, source);
    const label = text(row.label, 80) || (key ? PROFILE_LABEL[key] : "");
    const shown = readValue(row.suggested ?? row.value ?? row.text ?? row.fact).text;
    if (label && shown && !profile.facts.some((fact) => fact.label === label && fact.value === shown)) {
      profile.facts.push({ label, value: shown, source: source || "Public record" });
    }
  }

  const bio = root.suggestedBio ?? root.suggested_bio ?? root.bio;
  profile.suggestedBio = bioText(typeof bio === "string" || typeof bio === "number" ? bio : record(bio)?.text ?? record(bio)?.value, 4000);

  const races = collectList(root, ["raceHistory", "race_history", "records", "raceRecords", "race_records"]);
  const seenRace = new Set<string>();
  for (const item of races) {
    const race = raceRow(item);
    if (!race) continue;
    const id = `${race.date}|${race.track}|${race.race}|${race.finish}`;
    if (seenRace.has(id)) continue;
    seenRace.add(id);
    profile.raceHistory.push(race);
  }

  const links = collectList(root, ["referenceLinks", "reference_links", "links", "references"]);
  const seenLink = new Set<string>();
  for (const item of links) {
    const link = linkRow(item);
    if (!link || seenLink.has(link.url)) continue;
    seenLink.add(link.url);
    profile.referenceLinks.push(link);
  }

  for (const item of Array.isArray(root.sources) ? root.sources : []) {
    const line = text(item) || text(record(item)?.name ?? record(item)?.label ?? record(item)?.source);
    pushSource(profile.sources, line);
  }
  for (const source of Object.values(profile.fieldSources)) pushSource(profile.sources, source || "");
  for (const fact of profile.facts) pushSource(profile.sources, fact.source);

  const explicit = typeof root.matched === "boolean" ? root.matched : null;
  const hasContent = Boolean(
    Object.keys(profile.fields).length ||
      profile.raceHistory.length ||
      profile.suggestedBio ||
      profile.referenceLinks.length ||
      profile.facts.length,
  );
  if (explicit === false || !hasContent) return { ...EMPTY, horseName: profile.horseName };
  profile.matched = true;
  return profile;
}

export function lookupBody(query: PublicLookupQuery): Record<string, string | number> {
  const body: Record<string, string | number> = { name: query.name.trim() };
  if (query.breed?.trim()) body.breed = query.breed.trim();
  if (query.sire?.trim()) body.sire = query.sire.trim();
  if (query.dam?.trim()) body.dam = query.dam.trim();
  if (query.foalingYear && query.foalingYear >= 1980 && query.foalingYear <= 2100) body.foalingYear = query.foalingYear;
  if (query.sex?.trim()) body.sex = query.sex.trim();
  if (query.color?.trim()) body.color = query.color.trim();
  return body;
}

export function sexCode(value: string): string {
  const raw = value.trim().toLowerCase();
  return SEX_CODE[raw] ?? "";
}

export function yearFrom(value: string): string {
  const match = value.match(/\b(?:19|20)\d{2}\b/);
  return match ? match[0] : "";
}

export function ageFromYear(value: string, nowYear?: number): string {
  const age = nowYear == null ? racingAgeFromFoaled(value) : racingAgeFromFoaled(value, nowYear);
  return age == null ? "" : String(age);
}

export function foalingStateCode(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  const upper = raw.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper) && FOALING_STATES.some((state) => state.code === upper)) return upper;
  const named = FOALING_STATES.find((state) => state.name.toLowerCase() === raw.toLowerCase());
  if (named) return named.code;
  const inside = FOALING_STATES.find((state) => raw.toLowerCase().includes(state.name.toLowerCase()));
  return inside?.code ?? "";
}

export function matchChoice(value: string, options: { value: string; label: string }[]): string {
  const raw = value.trim().toLowerCase();
  if (!raw) return "";
  const exact = options.find((option) => option.value.toLowerCase() === raw || option.label.toLowerCase() === raw);
  if (exact) return exact.value;
  const loose = options.find((option) => option.label.toLowerCase().includes(raw) || raw.includes(option.label.toLowerCase()));
  return loose?.value ?? "";
}

export function showRaceDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

export type SlotSnapshot = {
  id: string;
  label: string;
  current: string;
  blank: boolean;
  next: string;
  owned: string | null;
};

/** Which blank or previously auto-filled slots a lookup may write. */
export function planLookupWrites(slots: SlotSnapshot[]): { id: string; label: string; value: string; previous: string }[] {
  const writes: { id: string; label: string; value: string; previous: string }[] = [];
  for (const slot of slots) {
    const next = slot.next.trim();
    if (!next) continue;
    const stillOwned = slot.owned != null && slot.current === slot.owned;
    if (!slot.blank && !stillOwned) continue;
    if (slot.current === next) continue;
    writes.push({ id: slot.id, label: slot.label, value: next, previous: slot.current });
  }
  return writes;
}
