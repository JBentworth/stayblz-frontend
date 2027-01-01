/**
 * Generated sale-book catalog pages from backend PR #524.
 * A page is shown only when the server says catalogPage.ready.
 */
import { api, ApiError } from "../api";

export type CatalogPageKind = "official_recreation" | "stayblz_generated";

export type CatalogPageField = {
  ready: boolean;
  url: string | null;
  kind: CatalogPageKind | null;
};

export type CatalogSpan = { text: string; bold: boolean; italic: boolean };

export type CatalogLine = {
  text: string;
  kind: "lead" | "entry" | "footer" | "header" | "bracket";
  indent: number;
  spans: CatalogSpan[];
  source: { kind: string; label: string; url: string | null };
};

export type GeneratedCatalogPage = {
  kind: CatalogPageKind;
  identity: { name: string; sire: string; dam: string; foalYear: number | null };
  header: {
    name: string;
    sex: string;
    color: string;
    foaled: string;
    consignor: string;
    sale: string;
    hip: string;
    barn: string;
    printed: string[];
  };
  bracket: { role: string; name: string; year: string }[];
  sections: { id: string; label: string; lines: CatalogLine[] }[];
  officialUrl: string | null;
  printedText: string;
  emphasisKnown: boolean;
};

export type GeneratedCatalogAnswer = {
  ready: true;
  kind: CatalogPageKind;
  version: number;
  page: GeneratedCatalogPage;
  example: boolean;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown, max = 4000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function kindOf(value: unknown): CatalogPageKind | null {
  return value === "official_recreation" || value === "stayblz_generated" ? value : null;
}

export function parseCatalogPageField(value: unknown): CatalogPageField | null {
  const row = record(value);
  if (!row) return null;
  const url = text(row.url, 300);
  return {
    ready: row.ready === true,
    url: url.startsWith("/api/") ? url : null,
    kind: kindOf(row.kind),
  };
}

export function catalogPageReady(value: unknown): boolean {
  return parseCatalogPageField(value)?.ready === true;
}

function sectionText(page: GeneratedCatalogPage, id: string): string {
  return page.sections.find((section) => section.id === id)?.lines.map((line) => line.text).join(" ") ?? "";
}

/** A thin page is incomplete: no sire paragraph, a one-line first dam, or no race record. */
export function catalogPageComplete(page: GeneratedCatalogPage): boolean {
  const sire = sectionText(page, "sire");
  const dam = page.sections.find((section) => section.id === "dam-1");
  const race = `${sectionText(page, "race")} ${page.sections.flatMap((section) => section.lines.map((line) => line.text)).join(" ")}`;
  const sireOk = sire.length >= 80 && /\bby\b/i.test(sire);
  const damOk = !!dam && dam.lines.length >= 2 && dam.lines.some((line) => line.kind === "entry" || line.indent > 0);
  const raceOk = /race record|unraced/i.test(race);
  return sireOk && damOk && raceOk;
}

export function generatedCatalogPath(horseId: string, from: string, racing = false): string {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (racing) query.set("racing", "1");
  const suffix = query.toString();
  return `/auction/catalog/horse/${encodeURIComponent(horseId)}${suffix ? `?${suffix}` : ""}`;
}

export function catalogPageApiPath(horseId: string, racing = false, field?: CatalogPageField | null): string {
  if (field?.url) return field.url;
  return racing
    ? `/api/public/racing/horses/${encodeURIComponent(horseId)}/catalog-page`
    : `/api/horses/${encodeURIComponent(horseId)}/catalog-page`;
}

function parseSpan(value: unknown): CatalogSpan | null {
  const row = record(value);
  const spanText = typeof row?.text === "string" ? row.text.slice(0, 2000) : "";
  if (!spanText.trim()) return null;
  return { text: spanText, bold: row?.bold === true, italic: row?.italic === true };
}

function parseLine(value: unknown): CatalogLine | null {
  const row = record(value);
  const lineText = text(row?.text);
  if (!lineText) return null;
  const spans = Array.isArray(row?.spans) ? row.spans.map(parseSpan).filter((span): span is CatalogSpan => !!span) : [];
  const kind = row?.kind === "entry" || row?.kind === "footer" || row?.kind === "header" || row?.kind === "bracket" ? row.kind : "lead";
  const source = record(row?.source);
  const indent = typeof row?.indent === "number" && Number.isFinite(row.indent) ? Math.max(0, Math.round(row.indent)) : kind === "entry" ? 1 : 0;
  return {
    text: lineText,
    kind,
    indent,
    spans: spans.length ? spans : [{ text: lineText, bold: false, italic: false }],
    source: {
      kind: text(source?.kind, 40),
      label: text(source?.label, 200),
      url: /^https:\/\//i.test(text(source?.url, 500)) ? text(source?.url, 500) : null,
    },
  };
}

export function parseGeneratedCatalogPage(value: unknown): GeneratedCatalogPage | null {
  const row = record(value);
  if (!row) return null;
  const kind = kindOf(row.kind);
  const header = record(row.header);
  const identity = record(row.identity);
  if (!kind || !header) return null;
  const sections = (Array.isArray(row.sections) ? row.sections : [])
    .map((item) => {
      const section = record(item);
      if (!section) return null;
      const lines = (Array.isArray(section.lines) ? section.lines : []).map(parseLine).filter((line): line is CatalogLine => !!line);
      if (!lines.length) return null;
      return { id: text(section.id, 40) || "section", label: text(section.label, 80), lines };
    })
    .filter((section): section is { id: string; label: string; lines: CatalogLine[] } => !!section);
  if (!sections.length) return null;
  const official = text(row.officialUrl ?? row.official_url, 500);
  return {
    kind,
    identity: {
      name: text(identity?.name, 80) || text(header.name, 80),
      sire: text(identity?.sire, 80),
      dam: text(identity?.dam, 80),
      foalYear: typeof identity?.foalYear === "number" ? identity.foalYear : null,
    },
    header: {
      name: text(header.name, 80),
      sex: text(header.sex, 40),
      color: text(header.color, 40),
      foaled: text(header.foaled, 20),
      consignor: text(header.consignor, 120),
      sale: text(header.sale, 120),
      hip: text(header.hip, 20),
      barn: text(header.barn, 40),
      printed: Array.isArray(header.printed) ? header.printed.map((line) => text(line, 200)).filter(Boolean) : [],
    },
    bracket: (Array.isArray(row.bracket) ? row.bracket : [])
      .map((item) => {
        const cell = record(item);
        const name = text(cell?.name, 80);
        return name ? { role: text(cell?.role, 20), name, year: text(cell?.year, 8) } : null;
      })
      .filter((cell): cell is { role: string; name: string; year: string } => !!cell),
    sections,
    officialUrl: /^https:\/\//i.test(official) ? official : null,
    printedText: text(row.printedText ?? row.printed_text, 20_000),
    emphasisKnown: row.emphasisKnown !== false,
  };
}

export function parseGeneratedCatalogAnswer(body: unknown): GeneratedCatalogAnswer | null {
  const row = record(body);
  if (!row || row.ready !== true) return null;
  const page = parseGeneratedCatalogPage(row.page);
  const kind = kindOf(row.kind) ?? page?.kind ?? null;
  if (!page || !kind || !catalogPageComplete(page)) return null;
  return {
    ready: true,
    kind,
    version: typeof row.version === "number" ? row.version : 1,
    page: { ...page, kind },
    example: row.example === true,
  };
}

export async function loadGeneratedCatalogPage(path: string, signal?: AbortSignal): Promise<GeneratedCatalogAnswer | null> {
  try {
    const body = await api.get<unknown>(path, { signal });
    return parseGeneratedCatalogAnswer(body);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function catalogPageLabel(kind: CatalogPageKind): string {
  return kind === "official_recreation" ? "Recreated from the official sale catalog" : "Stayblz catalog page";
}
