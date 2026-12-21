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
};

const FIELD_ALIASES: Record<string, PublicFactField> = {
  breed: "breed",
  sex: "sex",
  foaledyear: "foaledYear",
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
  if (field === "foaledYear") return horse.foaledYear ? String(horse.foaledYear) : "";
  if (field === "sex") return horse.sex ? SEX_LABELS[horse.sex as PublicFactSex] || horse.sex : "";
  if (field === "damSire") return (horse.damSire ?? "").trim();
  return String(horse[field] ?? "").trim();
}

function suggestionFrom(row: unknown, horse: PublicFactHorse, index: number): PublicFactSuggestion | null {
  const item = record(row);
  if (!item) return null;
  const field = fieldKey(item.field ?? item.key ?? item.name ?? item.label);
  if (!field) return null;
  const value = text(item.value ?? item.text ?? item.fact);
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
  const raceName = text(item.raceName ?? item.race_name ?? item.name);
  const recordInput: PublicRaceInput = {
    raceDate,
    track,
    raceName,
    distance: text(item.distance),
    surface: surfaceFrom(text(item.surface)),
    finish: finish && finish > 0 ? finish : null,
    fieldSize: fieldSize && fieldSize > 0 ? fieldSize : null,
    earnings,
    notes: text(item.notes ?? item.note),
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
  const lists = [root.records, root.raceRecords, root.race_records, nested.records, nested.raceRecords];
  for (const list of lists) {
    if (Array.isArray(list)) return list;
  }
  return [];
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

export function parsePublicFacts(body: unknown, horse: PublicFactHorse): PublicFactsAnswer {
  const fields: PublicFactSuggestion[] = [];
  const seen = new Set<string>();
  collectRows(body).forEach((row, index) => {
    const next = suggestionFrom(row, horse, index);
    if (!next || seen.has(next.field)) return;
    seen.add(next.field);
    fields.push(next);
  });
  const records = collectRecords(body).map(raceFrom).filter((row): row is PublicRaceSuggestion => !!row);
  return { fields, records, sources: collectSources(body, fields, records) };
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
