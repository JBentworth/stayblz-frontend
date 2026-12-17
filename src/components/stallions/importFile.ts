import type { ImportSummary } from "./types";

/** Client-side read of a stallion roster. The server still checks the same limits. */
export const IMPORT_MAX_BYTES = 8 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 8000;
/** Photo copies are slow. More than this many rows are posted in batches so each call stays inside the 180s limit. */
export const PHOTO_IMPORT_CHUNK = 25;

export const IMPORT_TEMPLATE =
  "name,breed,foaled,registration,farm,location,region,farm_phone,farm_email,farm_website,fee,sire,dam,methods,source,source_url,photo_url,photo_credit,photo_license_url,photo_page_url,photo_source\n" +
  'Easy Jet,quarter_horse,1967,,Lazy E Ranch,"Guthrie, Oklahoma",Oklahoma,405-555-0100,office@lazy.example,https://lazy.example,5000,Jet Deck,Lena\'s Bar,live_cover|cooled,Lazy E roster,https://lazy.example/stallions,https://images.example/easy-jet.webp,Lazy E Ranch,https://creativecommons.org/licenses/by/4.0/,https://lazy.example/easy-jet,Lazy E\n';

export interface RosterFile {
  format: "csv" | "json";
  /** Data rows, not counting a CSV header. */
  rows: number;
  preview: Record<string, string>[];
  csv?: string;
  jsonRows?: unknown[];
  error: string;
}

const empty = (error: string): RosterFile => ({ format: "csv", rows: 0, preview: [], error });

/** Split CSV text. Quoted cells may contain commas and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((part) => part.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((part) => part.trim())) rows.push(row);
  }
  return rows;
}

function previewFromRecords(records: Record<string, unknown>[]): Record<string, string>[] {
  return records.slice(0, 5).map((record) => {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(record)) {
      if (value === null || value === undefined) continue;
      out[key] = typeof value === "string" ? value : String(value);
    }
    return out;
  });
}

function tooBig(bytes: number) {
  return bytes > IMPORT_MAX_BYTES ? "That's larger than 8 MB. Split the file and run it again." : "";
}

function tooMany(rows: number) {
  return rows > IMPORT_MAX_ROWS ? "Import up to 8,000 stallions at a time. Split the file and run it again." : "";
}

/** Read a CSV or JSON file in the browser. Does not upload it. */
export async function readRosterFile(file: File): Promise<RosterFile> {
  const sizeError = tooBig(file.size);
  if (sizeError) return empty(sizeError);
  let text: string;
  try {
    text = await file.text();
  } catch {
    return empty("That file couldn't be read. Try again.");
  }
  const payloadError = tooBig(new Blob([text]).size);
  if (payloadError) return empty(payloadError);
  const name = file.name.toLowerCase();
  const trimmed = text.trim();
  const asJson = name.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{");
  if (asJson) return readJson(text);
  return readCsv(text);
}

function readCsv(text: string): RosterFile {
  const table = parseCsv(text);
  if (table.length < 2) return { format: "csv", rows: 0, preview: [], csv: text, error: "The file has no stallions in it." };
  const header = table[0].map((cell) => cell.trim());
  const data = table.slice(1);
  const countError = tooMany(data.length);
  const preview = data.slice(0, 5).map((cells) => {
    const row: Record<string, string> = {};
    header.forEach((key, i) => {
      if (key) row[key] = cells[i] ?? "";
    });
    return row;
  });
  return { format: "csv", rows: data.length, preview, csv: text, error: countError };
}

function readJson(text: string): RosterFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty("This file isn't a list of stallions. Use a CSV, or a JSON list.");
  }
  const records = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray((parsed as { rows?: unknown }).rows) ? (parsed as { rows: unknown[] }).rows : null;
  if (!records) return empty("This file isn't a list of stallions. Use a CSV, or a JSON list.");
  if (!records.length) return { format: "json", rows: 0, preview: [], jsonRows: [], error: "The file has no stallions in it." };
  const objects = records.filter((row) => row && typeof row === "object" && !Array.isArray(row)) as Record<string, unknown>[];
  if (objects.length !== records.length) return empty("Each JSON row needs to be an object, with a name, breed and farm.");
  return {
    format: "json",
    rows: objects.length,
    preview: previewFromRecords(objects),
    jsonRows: objects,
    error: tooMany(objects.length),
  };
}

/** The JSON body the import route accepts, checked against the 8 MB limit before it is sent. */
export function importPayloadBytes(body: unknown) {
  return new Blob([JSON.stringify(body)]).size;
}

/** Every data row of a CSV, keyed by the header. Quoted line breaks stay in one row. */
export function csvRecords(csv: string): Record<string, string>[] {
  const table = parseCsv(csv);
  if (table.length < 2) return [];
  const header = table[0].map((cell) => cell.trim());
  return table.slice(1).map((cells) => {
    const row: Record<string, string> = {};
    header.forEach((key, i) => {
      if (key) row[key] = (cells[i] ?? "").trim();
    });
    return row;
  });
}

export function chunkList<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Map a chunk's server row numbers onto the original file. A CSV header is row 1. */
export function withFileRows(summary: ImportSummary, chunkStart: number, format: "csv" | "json"): ImportSummary {
  const header = format === "csv" ? 1 : 0;
  return {
    ...summary,
    results: (summary.results ?? []).map((row) => ({ ...row, row: chunkStart + row.row + header })),
  };
}

const SUM_KEYS = [
  "rows",
  "created",
  "createdAssigned",
  "updated",
  "updatedAssigned",
  "assigned",
  "skippedClaimed",
  "duplicates",
  "errors",
  "rehosted",
  "failed",
  "skipped_owner_photo",
  "kept",
] as const;

/** Add the counts from each batch. Row numbers are already the file's. */
export function sumImportSummaries(parts: ImportSummary[]): ImportSummary {
  const totals = Object.fromEntries(SUM_KEYS.map((key) => [key, 0])) as Record<(typeof SUM_KEYS)[number], number>;
  const results: ImportSummary["results"] = [];
  let batches = 0;
  for (const part of parts) {
    for (const key of SUM_KEYS) totals[key] += Number(part[key] ?? 0);
    batches += Number(part.batches ?? 0);
    results.push(...(part.results ?? []));
  }
  return { ...totals, batches, format: parts[0]?.format, results };
}

export function csvCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
