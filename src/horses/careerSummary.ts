/**
 * Career figures for a community horse. Every backend field is optional.
 * Unknown stays unknown: a missing number is never treated as zero.
 */
import { money } from "../components/community/api";

export type CareerSource = "owner" | "public_web" | "catalog" | "licensed";
export type CareerStatus = "found" | "partial" | "not_found" | "error" | "pending";

export type CareerCitation = { url: string; title: string };

export type CareerSummary = {
  starts: number | null;
  wins: number | null;
  seconds: number | null;
  thirds: number | null;
  earningsCents: number | null;
  peakFigure: number | null;
  peakFigureLabel: string;
  source: CareerSource | null;
  citations: CareerCitation[];
  status: CareerStatus | null;
  statusReason: string;
  firstYear: number | null;
  lastYear: number | null;
};

export type CareerSeason = {
  year: number | null;
  age: number | null;
  starts: number | null;
  wins: number | null;
  seconds: number | null;
  thirds: number | null;
  stakesWins: number | null;
  stakesSeconds: number | null;
  stakesThirds: number | null;
  peakFigure: number | null;
  earningsCents: number | null;
  source: string;
};

export type CareerStake = {
  race: string;
  grade: string;
  track: string;
  date: string;
  finish: number | null;
};

export type CareerSale = {
  sale: string;
  year: number | null;
  hip: string;
  priceCents: number | null;
  consignor: string;
  buyer: string;
  url: string;
};

export type CareerCatalog = {
  url: string;
  sale: string;
  hip: string;
  book: string;
  session: string;
};

export type CareerHorseInput = {
  careerSummary?: unknown;
  seasons?: unknown;
  stakes?: unknown;
  highlights?: unknown;
  sales?: unknown;
  catalog?: unknown;
  lookupStatus?: unknown;
  stats?: {
    starts?: number | null;
    wins?: number | null;
    places?: number | null;
    shows?: number | null;
    earningsCents?: number | null;
  } | null;
  records?: Array<{
    finish?: number | null;
    earningsSummary?: boolean;
    raceName?: string;
    raceDate?: string;
    track?: string;
  }> | null;
};

export type CareerViewKind =
  | "legacy"
  | "found"
  | "partial"
  | "pending"
  | "not_found"
  | "error"
  | "unknown"
  | "unraced";

export type CareerFigures = {
  starts: number | null;
  wins: number | null;
  seconds: number | null;
  thirds: number | null;
  earningsCents: number | null;
  peakFigure: number | null;
  peakFigureLabel: string;
};

export type CareerView = {
  kind: CareerViewKind;
  figures: CareerFigures;
  source: CareerSource | null;
  citations: CareerCitation[];
  statusReason: string;
  firstYear: number | null;
  lastYear: number | null;
  stakesWinner: boolean;
  stakesPlaced: boolean;
  seasons: CareerSeason[];
  stakes: CareerStake[];
  highlights: string[];
  sales: CareerSale[];
  catalog: CareerCatalog | null;
  catalogLinked: boolean;
};

const SOURCES = new Set<CareerSource>(["owner", "public_web", "catalog", "licensed"]);
const STATUSES = new Set<CareerStatus>(["found", "partial", "not_found", "error", "pending"]);

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function asText(value: unknown, max = 240): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Finite number, including 0. Missing, blank, or non-numeric stays null. */
export function knownNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.replace(/[$,]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function knownInt(value: unknown): number | null {
  const n = knownNumber(value);
  return n == null ? null : Math.trunc(n);
}

export function formatCount(value: number | null | undefined): string {
  return value == null ? "—" : String(value);
}

export function formatRecord(
  wins: number | null | undefined,
  seconds: number | null | undefined,
  thirds: number | null | undefined,
): string {
  if (wins == null || seconds == null || thirds == null) return "—";
  return `${wins}-${seconds}-${thirds}`;
}

export function formatEarnings(cents: number | null | undefined, compact = false): string {
  if (cents == null) return "—";
  return money(cents, compact);
}

/** Stakes notation such as `4 (1)` when some of the wins or placings are stakes. */
export function formatStakesCount(total: number | null | undefined, stakes: number | null | undefined): string {
  if (total == null) return "—";
  if (stakes != null && stakes > 0) return `${total} (${stakes})`;
  return String(total);
}

export function sourceChipLabel(source: CareerSource | null): string {
  if (source === "owner") return "Owner-provided";
  if (source === "catalog") return "Catalog";
  if (source === "public_web" || source === "licensed") return "From public sources";
  return "";
}

export function yearsRacedLabel(firstYear: number | null, lastYear: number | null): string {
  if (firstYear && lastYear && firstYear !== lastYear) return `${firstYear}–${lastYear}`;
  if (firstYear) return String(firstYear);
  if (lastYear) return String(lastYear);
  return "";
}

function parseSource(value: unknown): CareerSource | null {
  const raw = asText(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (raw === "public" || raw === "web" || raw === "publicweb" || raw === "public_web" || raw.includes("public")) return "public_web";
  if (raw.includes("owner")) return "owner";
  if (raw.includes("catalog") || raw.includes("sale")) return "catalog";
  if (raw.includes("licensed")) return "licensed";
  return SOURCES.has(raw as CareerSource) ? (raw as CareerSource) : null;
}

function parseStatus(value: unknown): CareerStatus | null {
  const raw = asText(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (raw === "notfound") return "not_found";
  if (raw === "unknown") return null;
  return STATUSES.has(raw as CareerStatus) ? (raw as CareerStatus) : null;
}

function parseCitations(value: unknown): CareerCitation[] {
  if (!Array.isArray(value)) return [];
  const out: CareerCitation[] = [];
  for (const row of value) {
    const item = asRecord(row);
    const url = asText(item?.url ?? item?.href, 500);
    const title = asText(item?.title ?? item?.label ?? item?.name ?? (typeof row === "string" ? row : ""), 120);
    if (!title && !/^https?:\/\//i.test(url)) continue;
    const key = url || title;
    if (!out.some((cite) => (cite.url || cite.title) === key)) out.push({ url: /^https?:\/\//i.test(url) ? url : "", title: title || url });
  }
  return out;
}

export function parseCareerSummary(value: unknown): CareerSummary | null {
  const row = asRecord(value);
  if (!row) return null;
  return {
    starts: knownInt(row.starts),
    wins: knownInt(row.wins),
    seconds: knownInt(row.seconds ?? row.places),
    thirds: knownInt(row.thirds ?? row.shows),
    earningsCents: knownInt(row.earningsCents ?? row.earnings_cents),
    peakFigure: knownNumber(row.peakFigure ?? row.peak_figure),
    peakFigureLabel: asText(row.peakFigureLabel ?? row.peakFigureSource ?? row.peak_figure_label ?? row.peak_figure_source, 80),
    source: parseSource(row.source),
    citations: parseCitations(row.citations),
    status: parseStatus(row.status),
    statusReason: asText(row.statusReason ?? row.status_reason ?? row.reason, 280),
    firstYear: knownInt(row.firstYear ?? row.firstRaceYear ?? row.first_year ?? row.first_race_year),
    lastYear: knownInt(row.lastYear ?? row.lastRaceYear ?? row.last_year ?? row.last_race_year),
  };
}

export function parseSeasons(value: unknown): CareerSeason[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = asRecord(row);
      if (!item) return null;
      return {
        year: knownInt(item.year),
        age: knownInt(item.age),
        starts: knownInt(item.starts),
        wins: knownInt(item.wins),
        seconds: knownInt(item.seconds ?? item.places),
        thirds: knownInt(item.thirds ?? item.shows),
        stakesWins: knownInt(item.stakesWins ?? item.stakes_wins),
        stakesSeconds: knownInt(item.stakesSeconds ?? item.stakes_seconds),
        stakesThirds: knownInt(item.stakesThirds ?? item.stakes_thirds),
        peakFigure: knownNumber(item.peakFigure ?? item.peak_figure),
        earningsCents: knownInt(item.earningsCents ?? item.earnings_cents),
        source: asText(item.source, 40),
      } satisfies CareerSeason;
    })
    .filter((row): row is CareerSeason => !!row && (row.year != null || row.starts != null));
}

function stakeKey(row: CareerStake): string {
  return `${row.race.trim().toLowerCase()}|${row.track.trim().toLowerCase()}|${row.finish ?? ""}`;
}

function recordDateForStake(row: CareerStake, records: CareerHorseInput["records"]): string {
  const race = row.race.trim().toLowerCase();
  const track = row.track.trim().toLowerCase();
  for (const record of records ?? []) {
    if (record.earningsSummary) continue;
    const name = (record.raceName ?? "").trim().toLowerCase();
    if (!name || (name !== race && !name.includes(race) && !race.includes(name))) continue;
    if (track && record.track && record.track.trim().toLowerCase() !== track) continue;
    if (row.finish != null && record.finish != null && row.finish !== record.finish) continue;
    const date = (record.raceDate ?? "").trim();
    if (date) return date.slice(0, 10);
  }
  return "";
}

/** Same stakes line twice is one result. Missing dates come from the horse's race log when the names match. */
export function dedupeStakes(rows: CareerStake[], records?: CareerHorseInput["records"]): CareerStake[] {
  const filled = rows.map((row) => ({ ...row, date: row.date || recordDateForStake(row, records) }));
  const best = new Map<string, CareerStake>();
  for (const row of filled) {
    const key = stakeKey(row);
    const prev = best.get(key);
    if (!prev) {
      best.set(key, row);
      continue;
    }
    best.set(key, {
      race: prev.race || row.race,
      grade: prev.grade || row.grade,
      track: prev.track || row.track,
      date: prev.date || row.date,
      finish: prev.finish ?? row.finish,
    });
  }
  return [...best.values()];
}

export function parseStakes(value: unknown, records?: CareerHorseInput["records"]): CareerStake[] {
  if (!Array.isArray(value)) return [];
  const rows = value
    .map((row) => {
      const item = asRecord(row);
      if (!item) return null;
      const race = asText(item.race ?? item.raceName ?? item.name, 120);
      if (!race) return null;
      return {
        race,
        grade: asText(item.grade ?? item.gradeLabel, 24),
        track: asText(item.track, 80),
        date: asText(item.date ?? item.raceDate ?? item.race_date, 32),
        finish: knownInt(item.finish),
      } satisfies CareerStake;
    })
    .filter((row): row is CareerStake => !!row);
  return dedupeStakes(rows, records);
}

export function parseHighlights(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const row of value) {
    const text = asText(asRecord(row)?.text ?? asRecord(row)?.highlight ?? row, 240);
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

export function parseSales(value: unknown): CareerSale[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = asRecord(row);
      if (!item) return null;
      const sale = asText(item.sale ?? item.saleName ?? item.name, 120);
      if (!sale && !asText(item.hip)) return null;
      return {
        sale: sale || "Sale",
        year: knownInt(item.year),
        hip: asText(item.hip, 24),
        priceCents: salePriceCents(item),
        consignor: asText(item.consignor, 80),
        buyer: asText(item.buyer, 80),
        url: saleUrl(item),
      } satisfies CareerSale;
    })
    .filter((row): row is CareerSale => !!row);
}

function salePriceCents(item: Record<string, unknown>): number | null {
  const cents = knownInt(item.priceCents ?? item.price_cents);
  if (cents != null) return cents;
  const dollars = knownNumber(item.price);
  if (dollars == null) return null;
  return Math.round(dollars * 100);
}

function saleUrl(item: Record<string, unknown>): string {
  const direct = asText(item.url ?? item.catalogUrl, 500);
  if (/^https?:\/\//i.test(direct)) return direct;
  const cites = Array.isArray(item.citations) ? item.citations : [];
  for (const cite of cites) {
    const url = asText(asRecord(cite)?.url, 500);
    if (/^https?:\/\//i.test(url)) return url;
  }
  return "";
}

export function parseCatalogPage(value: unknown): CareerCatalog | null {
  const row = asRecord(value);
  if (!row) return null;
  const url = asText(row.url ?? row.catalogUrl ?? row.href, 500);
  const sale = asText(row.sale ?? row.saleName, 120);
  const hip = asText(row.hip, 24);
  if (!url && !sale && !hip) return null;
  return {
    url: /^https?:\/\//i.test(url) ? url : "",
    sale,
    hip,
    book: asText(row.book, 40),
    session: asText(row.session, 40),
  };
}

/** A catalog link is shown only when the server stored a page flag or an https catalog URL. */
export function catalogLinked(value: unknown): boolean {
  if (value === true) return true;
  return !!parseCatalogPage(value)?.url;
}

export function catalogPageUrl(value: unknown): string {
  if (value === true) return "";
  return parseCatalogPage(value)?.url ?? "";
}

function figuresFromSummary(summary: CareerSummary): CareerFigures {
  return {
    starts: summary.starts,
    wins: summary.wins,
    seconds: summary.seconds,
    thirds: summary.thirds,
    earningsCents: summary.earningsCents,
    peakFigure: summary.peakFigure,
    peakFigureLabel: summary.peakFigureLabel,
  };
}

function figuresFromStats(horse: CareerHorseInput): CareerFigures {
  const stats = horse.stats;
  return {
    starts: knownInt(stats?.starts),
    wins: knownInt(stats?.wins),
    seconds: knownInt(stats?.places),
    thirds: knownInt(stats?.shows),
    earningsCents: stats?.earningsCents == null ? null : knownInt(stats.earningsCents),
    peakFigure: null,
    peakFigureLabel: "",
  };
}

function figuresFromRecords(horse: CareerHorseInput): CareerFigures | null {
  const records = (Array.isArray(horse.records) ? horse.records : []).filter((race) => race && typeof race === "object" && !race.earningsSummary);
  if (!records.length) return null;
  return {
    starts: records.length,
    wins: records.filter((race) => race.finish === 1).length,
    seconds: records.filter((race) => race.finish === 2).length,
    thirds: records.filter((race) => race.finish === 3).length,
    earningsCents: horse.stats?.earningsCents == null ? null : knownInt(horse.stats.earningsCents),
    peakFigure: null,
    peakFigureLabel: "",
  };
}

function stakesFlags(stakes: CareerStake[], seasons: CareerSeason[]): { stakesWinner: boolean; stakesPlaced: boolean } {
  const stakesWinner =
    stakes.some((row) => row.finish === 1) || seasons.some((row) => (row.stakesWins ?? 0) > 0);
  const stakesPlaced =
    stakesWinner ||
    stakes.some((row) => row.finish === 2 || row.finish === 3) ||
    seasons.some((row) => (row.stakesSeconds ?? 0) > 0 || (row.stakesThirds ?? 0) > 0);
  return { stakesWinner, stakesPlaced };
}

function emptyFigures(): CareerFigures {
  return {
    starts: null,
    wins: null,
    seconds: null,
    thirds: null,
    earningsCents: null,
    peakFigure: null,
    peakFigureLabel: "",
  };
}

/** Today's profile figures: starts come from the race log, earnings from horse.stats. */
export function legacyCareerFigures(horse: CareerHorseInput): CareerFigures {
  const fromRecords = figuresFromRecords(horse);
  if (fromRecords) return fromRecords;
  return {
    starts: 0,
    wins: 0,
    seconds: 0,
    thirds: 0,
    earningsCents: horse.stats?.earningsCents == null ? null : knownInt(horse.stats.earningsCents),
    peakFigure: null,
    peakFigureLabel: "",
  };
}

export function careerView(horse: CareerHorseInput, enabled: boolean): CareerView {
  const summary = parseCareerSummary(horse.careerSummary);
  const lookup = parseStatus(horse.lookupStatus);
  if (summary && lookup && !summary.status) summary.status = lookup;
  if (summary && lookup === "pending") summary.status = "pending";
  const seasons = parseSeasons(horse.seasons);
  const stakes = parseStakes(horse.stakes, horse.records);
  const highlights = parseHighlights(horse.highlights);
  const sales = parseSales(horse.sales);
  const catalog = parseCatalogPage(horse.catalog);
  const flags = stakesFlags(stakes, seasons);
  const base = {
    source: summary?.source ?? null,
    citations: summary?.citations ?? [],
    statusReason: summary?.statusReason ?? "",
    firstYear: summary?.firstYear ?? seasons[0]?.year ?? null,
    lastYear: summary?.lastYear ?? seasons[seasons.length - 1]?.year ?? null,
    seasons,
    stakes,
    highlights,
    sales,
    catalog,
    catalogLinked: catalogLinked(horse.catalog),
    ...flags,
  };

  if (!enabled) {
    return { kind: "legacy", figures: legacyCareerFigures(horse), ...base };
  }

  if (summary?.status === "pending" || lookup === "pending") {
    return { kind: "pending", figures: summary ? figuresFromSummary(summary) : emptyFigures(), ...base };
  }
  if (summary?.status === "error") {
    return { kind: "error", figures: figuresFromSummary(summary), ...base };
  }
  if (summary?.status === "not_found" || lookup === "not_found") {
    return { kind: "not_found", figures: emptyFigures(), ...base };
  }

  if (summary && (summary.status === "found" || summary.status === "partial" || summary.starts != null)) {
    const figures = figuresFromSummary(summary);
    if (summary.status !== "partial" && figures.starts === 0) {
      return { kind: "unraced", figures, ...base };
    }
    return { kind: summary.status === "partial" ? "partial" : "found", figures, ...base };
  }

  const fromRecords = figuresFromRecords(horse);
  if (fromRecords) {
    return { kind: "found", figures: fromRecords, ...base, source: base.source ?? "owner" };
  }

  const stats = figuresFromStats(horse);
  if ((stats.starts ?? 0) > 0) {
    return { kind: "found", figures: stats, ...base };
  }

  return { kind: "unknown", figures: emptyFigures(), ...base };
}

export function honestStatLabels(view: CareerView): {
  starts: string;
  wins: string;
  record: string;
  earnings: string;
} {
  if (view.kind === "legacy") {
    return {
      starts: String(view.figures.starts ?? 0),
      wins: String(view.figures.wins ?? 0),
      record: `${view.figures.wins ?? 0}-${view.figures.seconds ?? 0}-${view.figures.thirds ?? 0}`,
      earnings: view.figures.earningsCents == null ? "Hidden" : formatEarnings(view.figures.earningsCents),
    };
  }
  if (view.kind === "pending") {
    return { starts: "Looking up race record…", wins: "—", record: "—", earnings: "—" };
  }
  if (view.kind === "not_found") {
    return { starts: "Race record not found", wins: "—", record: "—", earnings: "—" };
  }
  if (view.kind === "error") {
    return { starts: "—", wins: "—", record: "—", earnings: "—" };
  }
  if (view.kind === "unknown") {
    return { starts: "—", wins: "—", record: "—", earnings: "—" };
  }
  if (view.kind === "unraced") {
    return { starts: "Unraced", wins: "0", record: "0-0-0", earnings: formatEarnings(view.figures.earningsCents ?? 0) };
  }
  return {
    starts: formatCount(view.figures.starts),
    wins: formatCount(view.figures.wins),
    record: formatRecord(view.figures.wins, view.figures.seconds, view.figures.thirds),
    earnings: formatEarnings(view.figures.earningsCents),
  };
}

export function shareStarts(view: CareerView): number | null {
  if (view.kind === "legacy") return view.figures.starts ?? 0;
  if (view.kind === "found" || view.kind === "partial" || view.kind === "unraced") return view.figures.starts;
  return null;
}

const NON_RACING = new Set(["breeding", "broodmare", "retired", "stallion"]);

export function racingOnlyHidden(status: unknown): boolean {
  const key = asText(status).toLowerCase().replace(/[\s-]+/g, "_");
  return NON_RACING.has(key);
}

export const CAREER_POLL_MS = 5000;
export const CAREER_POLL_LIMIT_MS = 120000;

const COMMUNITY_HORSE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Career summaries belong to a community horse, or to one already linked to race data. */
export function careerSummaryLinked(horse: {
  id?: string | null;
  following?: boolean | null;
  virtual?: boolean | null;
  virtualHorseId?: string | null;
  source?: string | null;
  raceData?: { name?: string | null; runnerId?: number | null } | null;
}): boolean {
  const id = typeof horse.id === "string" ? horse.id.trim() : "";
  if (!COMMUNITY_HORSE_ID.test(id)) return false;
  // Followed Virtual Stable ids use the race-data stats already on the list card.
  if (horse.following === true || horse.virtual === true || (typeof horse.virtualHorseId === "string" && horse.virtualHorseId.trim())) return false;
  const source = String(horse.source ?? "").trim().toLowerCase();
  if (source && source !== "owner") return false;
  return true;
}

const CAREER_MISS_KEY = "stayblz.careerSummary.miss";
const careerMisses = new Set<string>();

function readCareerMisses() {
  if (careerMisses.size) return careerMisses;
  try {
    const raw = sessionStorage.getItem(CAREER_MISS_KEY);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(ids)) for (const id of ids) if (typeof id === "string") careerMisses.add(id);
  } catch {
    /* Storage blocked: the in-memory set still lasts for this visit. */
  }
  return careerMisses;
}

const careerInflight = new Set<string>();

export function careerSummaryMissed(id: string): boolean {
  return readCareerMisses().has(id) || careerInflight.has(id);
}

export function beginCareerSummaryLookup(id: string) {
  careerInflight.add(id);
}

export function endCareerSummaryLookup(id: string) {
  careerInflight.delete(id);
}

export function rememberCareerSummaryMiss(id: string) {
  readCareerMisses().add(id);
  try {
    sessionStorage.setItem(CAREER_MISS_KEY, JSON.stringify([...careerMisses]));
  } catch {
    /* Storage blocked. */
  }
}
