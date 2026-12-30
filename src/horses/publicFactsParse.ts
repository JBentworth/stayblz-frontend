import type { PublicRaceRow, PublicReferenceLink } from "./publicProfile";
import { parsePublicProfile, yearFrom } from "./publicProfile";

export const PUBLIC_FACT_FIELDS = [
  "breed",
  "sex",
  "foaledYear",
  "color",
  "sire",
  "dam",
  "damSire",
  "trainer",
  "location",
  "stateBred",
  "description",
  "foalingDate",
  "breeder",
  "owner",
  "jockey",
  "careerRecord",
  "careerEarnings",
  "peakSpeedFigure",
] as const;

export type PublicFactField = (typeof PUBLIC_FACT_FIELDS)[number];
export type PublicFactSex = "" | "colt" | "filly" | "mare" | "stallion" | "gelding" | "ridgling";
export type PublicFactSurface = "" | "dirt" | "turf" | "synthetic";

export type PublicFactHorse = {
  breed: string;
  sex: string;
  foaledYear: number | null;
  color: string;
  sire: string;
  dam: string;
  damSire?: string | null;
  trainer: string;
  location: string;
  description?: string;
  stateBred?: string | null;
  foalingState?: string | null;
  records?: { raceDate: string; track: string; raceName: string }[];
};

export type PublicFactSuggestion = {
  id: string;
  field: PublicFactField;
  label: string;
  value: string;
  source: string;
  current: string;
  blank: boolean;
};

export type PublicRaceInput = {
  raceDate: string;
  track: string;
  raceName: string;
  distance: string;
  surface: PublicFactSurface;
  finish: number | null;
  fieldSize: number | null;
  earnings: string;
  notes: string;
};

export type PublicRaceSuggestion = {
  id: string;
  label: string;
  value: string;
  source: string;
  record: PublicRaceInput;
};

export type PublicFactsAnswer = {
  fields: PublicFactSuggestion[];
  records: PublicRaceSuggestion[];
  sources: string[];
  raceHistory: PublicRaceRow[];
  referenceLinks: PublicReferenceLink[];
  suggestedBio: string;
  status: string;
  reason: string;
  liveWebSkipped: boolean;
  liveWebNote: string;
  seasonSummary: string;
  fillSummary: string;
  report?: unknown;
  filled?: unknown;
  skipped?: unknown;
  kept?: unknown;
};

const SEX_LABELS: Record<PublicFactSex, string> = {
  "": "",
  colt: "Colt",
  filly: "Filly",
  mare: "Mare",
  stallion: "Stallion",
  gelding: "Gelding",
  ridgling: "Ridgling",
};

const FIELD_LABEL: Record<PublicFactField, string> = {
  breed: "Breed",
  sex: "Sex",
  foaledYear: "Foal year",
  color: "Color",
  sire: "Sire",
  dam: "Dam",
  damSire: "Dam sire",
  trainer: "Trainer",
  location: "Location",
  stateBred: "Foaled in",
  description: "About",
  foalingDate: "Foaling date",
  breeder: "Breeder",
  owner: "Owner",
  jockey: "Jockey",
  careerRecord: "Career record",
  careerEarnings: "Career earnings",
  peakSpeedFigure: "Peak speed figure",
};

const FIELD_ALIASES: Record<string, PublicFactField> = {
  breed: "breed",
  sex: "sex",
  foaledyear: "foaledYear",
  foalingyear: "foaledYear",
  foalyear: "foaledYear",
  foaled_year: "foaledYear",
  foal_year: "foaledYear",
  year: "foaledYear",
  color: "color",
  colour: "color",
  sire: "sire",
  dam: "dam",
  damsire: "damSire",
  dam_sire: "damSire",
  broodmaresire: "damSire",
  trainer: "trainer",
  location: "location",
  statebred: "stateBred",
  foaledin: "stateBred",
  foalingstate: "stateBred",
  description: "description",
  about: "description",
  bio: "description",
  suggestedbio: "description",
  foalingdate: "foalingDate",
  foaleddate: "foalingDate",
  breeder: "breeder",
  owner: "owner",
  jockey: "jockey",
  careerrecord: "careerRecord",
  racerecord: "careerRecord",
  careerearnings: "careerEarnings",
  earnings: "careerEarnings",
  careerprize: "careerEarnings",
  peakspeedfigure: "peakSpeedFigure",
  speedfigure: "peakSpeedFigure",
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function fieldKey(value: unknown): PublicFactField | null {
  const raw = text(value).toLowerCase().replace(/[\s-]+/g, "");
  return FIELD_ALIASES[raw] ?? FIELD_ALIASES[text(value).toLowerCase().replace(/[\s-]+/g, "_")] ?? null;
}

export function sexFromPublic(value: string): PublicFactSex | "" {
  const raw = value.trim().toLowerCase();
  if (!raw) return "";
  if (raw in SEX_LABELS) return raw as PublicFactSex;
  const found = (Object.keys(SEX_LABELS) as PublicFactSex[]).find((key) => SEX_LABELS[key].toLowerCase() === raw);
  if (found) return found;
  if (raw === "horse" || raw === "h") return "stallion";
  if (raw === "f") return "filly";
  if (raw === "m") return "mare";
  if (raw === "c") return "colt";
  if (raw === "g") return "gelding";
  if (raw === "rig" || raw === "ridgling") return "ridgling";
  return "";
}

function surfaceFrom(value: string): PublicFactSurface {
  const raw = value.trim().toLowerCase();
  if (raw === "dirt" || raw === "turf" || raw === "synthetic") return raw;
  if (raw === "tapeta" || raw === "polytrack" || raw === "all weather" || raw === "all-weather") return "synthetic";
  return "";
}

function currentValue(horse: PublicFactHorse, field: PublicFactField): string {
  if (field === "foaledYear" || field === "foalingDate") return horse.foaledYear ? String(horse.foaledYear) : "";
  if (field === "sex") return horse.sex ? SEX_LABELS[horse.sex as PublicFactSex] || horse.sex : "";
  if (field === "damSire") return (horse.damSire ?? "").trim();
  if (field === "stateBred") return (horse.stateBred || horse.foalingState || "").trim();
  if (field === "description") return (horse.description || "").trim();
  if (field === "breed" || field === "color" || field === "sire" || field === "dam" || field === "trainer" || field === "location") {
    return String(horse[field] ?? "").trim();
  }
  return "";
}

function suggestionFrom(row: unknown, horse: PublicFactHorse, index: number): PublicFactSuggestion | null {
  const item = record(row);
  if (!item) return null;
  const field = fieldKey(item.field ?? item.key ?? item.name ?? item.label);
  if (!field) return null;
  const value = text(item.value ?? item.suggested ?? item.text ?? item.fact);
  if (!value) return null;
  const current = currentValue(horse, field);
  return {
    id: `${field}-${index}`,
    field,
    label: FIELD_LABEL[field],
    value,
    source: text(item.source ?? item.from ?? item.origin) || "Public record",
    current,
    blank: !current,
  };
}

function raceFrom(row: unknown, index: number): PublicRaceSuggestion | null {
  const item = record(row);
  if (!item) return null;
  const raceDate = text(item.raceDate ?? item.race_date ?? item.date).slice(0, 10);
  const track = text(item.track ?? item.trackName ?? item.track_name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate) || !track) return null;
  const finishRaw = item.finish ?? item.finishPosition ?? item.position;
  const fieldRaw = item.fieldSize ?? item.field_size ?? item.runners;
  const cents = item.earningsCents ?? item.earnings_cents;
  const earningsRaw = item.earnings ?? item.earningsUsd ?? item.purse;
  const finish = typeof finishRaw === "number" && Number.isFinite(finishRaw) ? finishRaw : Number(text(finishRaw)) || null;
  const fieldSize = typeof fieldRaw === "number" && Number.isFinite(fieldRaw) ? fieldRaw : Number(text(fieldRaw)) || null;
  const earnings = typeof cents === "number" && Number.isFinite(cents)
    ? String(cents / 100)
    : typeof earningsRaw === "number" && Number.isFinite(earningsRaw)
      ? String(earningsRaw)
      : text(earningsRaw).replace(/[$,]/g, "");
  const raceName = text(item.raceName ?? item.race_name ?? item.race ?? item.name);
  const speed = text(item.speedFigure ?? item.speed_figure ?? item.speed);
  const notes = [text(item.notes ?? item.note), speed ? `Speed figure ${speed}` : ""].filter(Boolean).join(" · ");
  const recordInput: PublicRaceInput = {
    raceDate,
    track,
    raceName,
    distance: text(item.distance),
    surface: surfaceFrom(text(item.surface)),
    finish: finish && finish > 0 ? finish : null,
    fieldSize: fieldSize && fieldSize > 0 ? fieldSize : null,
    earnings,
    notes,
  };
  const value = [raceDate, track, raceName, finish ? `finished ${finish}` : ""].filter(Boolean).join(" · ");
  return {
    id: `record-${index}-${raceDate}-${track}`,
    label: "Race record",
    value,
    source: text(item.source ?? item.from ?? item.origin) || "Public record",
    record: recordInput,
  };
}

function collectRows(body: unknown): unknown[] {
  const root = record(body);
  if (!root) return Array.isArray(body) ? body : [];
  const nested = record(root.result) ?? record(root.facts) ?? root;
  const lists = [root.facts, root.suggestions, root.fields, root.publicFacts, nested.facts, nested.suggestions, nested.fields];
  for (const list of lists) {
    if (Array.isArray(list)) return list;
  }
  const bag = record(root.fields) ?? record(root.horse) ?? nested;
  if (!bag) return [];
  return PUBLIC_FACT_FIELDS.flatMap((field) => {
    const value = bag[field] ?? bag[field === "foaledYear" ? "foalYear" : field];
    if (value == null || value === "") return [];
    if (record(value)) return [{ field, ...(record(value) as Record<string, unknown>) }];
    return [{ field, value, source: text(bag.source) }];
  });
}

function collectRecords(body: unknown): unknown[] {
  const root = record(body);
  if (!root) return [];
  const nested = record(root.result) ?? root;
  const lists = [root.raceHistory, root.race_history, root.records, root.raceRecords, root.race_records, nested.records, nested.raceRecords, nested.raceHistory];
  const rows: unknown[] = [];
  for (const list of lists) {
    if (Array.isArray(list)) rows.push(...list);
  }
  return rows;
}

function collectSources(body: unknown, fields: PublicFactSuggestion[], records: PublicRaceSuggestion[]): string[] {
  const root = record(body);
  const listed = Array.isArray(root?.sources) ? root.sources : [];
  const sources: string[] = [];
  for (const row of listed) {
    const line = text(row) || text(record(row)?.name ?? record(row)?.label ?? record(row)?.source);
    if (line && !sources.includes(line)) sources.push(line);
  }
  for (const row of [...fields, ...records]) {
    if (row.source && !sources.includes(row.source)) sources.push(row.source);
  }
  return sources;
}

const PROFILE_TO_FIELD: Partial<Record<string, PublicFactField>> = {
  breed: "breed",
  sex: "sex",
  color: "color",
  foalingYear: "foaledYear",
  foalingDate: "foalingDate",
  foaledIn: "stateBred",
  breeder: "breeder",
  sire: "sire",
  dam: "dam",
  damSire: "damSire",
  owner: "owner",
  trainer: "trainer",
  jockey: "jockey",
  careerRecord: "careerRecord",
  careerEarnings: "careerEarnings",
  peakSpeedFigure: "peakSpeedFigure",
  location: "location",
};

export function parsePublicFacts(body: unknown, horse: PublicFactHorse): PublicFactsAnswer {
  const profile = parsePublicProfile(body);
  const fields: PublicFactSuggestion[] = [];
  const seen = new Set<string>();
  collectRows(body).forEach((row, index) => {
    const next = suggestionFrom(row, horse, index);
    if (!next || seen.has(next.field)) return;
    seen.add(next.field);
    fields.push(next);
  });
  for (const [key, field] of Object.entries(PROFILE_TO_FIELD) as [string, PublicFactField][]) {
    if (!field || seen.has(field)) continue;
    const value = field === "foaledYear" ? yearFrom(profile.fields.foalingYear || "") || profile.fields.foalingYear || "" : profile.fields[key as keyof typeof profile.fields] || "";
    if (!value) continue;
    const current = currentValue(horse, field);
    fields.push({
      id: `${field}-profile`,
      field,
      label: FIELD_LABEL[field],
      value,
      source: profile.fieldSources[key as keyof typeof profile.fieldSources] || "Public record",
      current,
      blank: !current,
    });
    seen.add(field);
  }
  if (profile.suggestedBio && !seen.has("description")) {
    const current = currentValue(horse, "description");
    fields.push({
      id: "description-profile",
      field: "description",
      label: FIELD_LABEL.description,
      value: profile.suggestedBio,
      source: profile.sources[0] || "Public record",
      current,
      blank: !current,
    });
  }
  const records: PublicRaceSuggestion[] = [];
  const seenRace = new Set<string>();
  collectRecords(body).forEach((row, index) => {
    const next = raceFrom(row, index);
    if (!next) return;
    const id = `${next.record.raceDate}|${next.record.track}|${next.record.raceName}`;
    if (seenRace.has(id)) return;
    seenRace.add(id);
    records.push(next);
  });
  const sources = collectSources(body, fields, records);
  for (const source of profile.sources) {
    if (!sources.includes(source)) sources.push(source);
  }
  const root = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const nested = root.result && typeof root.result === "object" && !Array.isArray(root.result) ? (root.result as Record<string, unknown>) : root;
  const status = String(nested.status ?? root.status ?? "").trim();
  const reason = String(nested.reason ?? nested.statusReason ?? root.reason ?? root.statusReason ?? "").trim();
  const liveWebSkipped = nested.liveWebSkipped === true || root.liveWebSkipped === true;
  const liveWebNote = String(nested.liveWebNote ?? root.liveWebNote ?? "").trim();
  const seasonRaw = nested.seasonSummary ?? root.seasonSummary;
  const seasonSummary = typeof seasonRaw === "string" ? seasonRaw.trim() : "";
  if (seasonSummary && !seen.has("careerRecord")) {
    fields.push({
      id: "season-summary",
      field: "careerRecord",
      label: "Season summary",
      value: seasonSummary,
      source: "Public record",
      current: "",
      blank: true,
    });
  }
  return {
    fields,
    records,
    sources,
    raceHistory: profile.raceHistory,
    referenceLinks: profile.referenceLinks,
    suggestedBio: profile.suggestedBio,
    status,
    reason,
    liveWebSkipped,
    liveWebNote,
    seasonSummary,
    fillSummary: String(nested.summary ?? root.summary ?? "").trim(),
    report: nested.report ?? root.report ?? nested.fieldsReport ?? root.fieldsReport,
    filled: nested.filled ?? root.filled,
    skipped: nested.skipped ?? root.skipped,
    kept: nested.kept ?? root.kept,
  };
}

export function defaultPublicFactPicks(answer: PublicFactsAnswer, horse?: PublicFactHorse): Record<string, boolean> {
  const picks: Record<string, boolean> = {};
  for (const field of answer.fields) picks[field.id] = field.blank;
  for (const race of answer.records) {
    const already = Boolean(
      horse?.records?.some(
        (row) => row.raceDate === race.record.raceDate && row.track === race.record.track && (row.raceName || "") === (race.record.raceName || ""),
      ),
    );
    picks[race.id] = !already;
  }
  return picks;
}
