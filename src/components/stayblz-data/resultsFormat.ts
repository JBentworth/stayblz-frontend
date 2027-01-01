import { APP_LOCALE } from "../../appTime";
import { isISODate, shiftDate } from "../racing/format";
import type { ResultDay, ResultRaceChart, ResultWinner } from "./resultsApi";

/** Calendar day from an archive date, including values that also carry a time. */
export function normalizeResultDate(value: string) {
  const iso = value.trim().slice(0, 10);
  return isISODate(iso) ? iso : "";
}

/** One pill per calendar day. Today, Yesterday, then weekday labels, with no repeated date. */
export function uniqueResultDays(days: ResultDay[]) {
  const seen = new Set<string>();
  const unique: ResultDay[] = [];
  for (const day of days) {
    const date = normalizeResultDate(day.date);
    if (!date || seen.has(date)) continue;
    seen.add(date);
    unique.push(date === day.date ? day : { ...day, date });
  }
  return unique;
}

/** Day heading: Today, Yesterday, or Sat, Dec 19. */
export function resultsDayHeading(iso: string, today: string) {
  const day = normalizeResultDate(iso) || iso;
  if (day === today) return "Today";
  if (day === shiftDate(today, -1)) return "Yesterday";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(APP_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Pill label: Today, Yesterday, or Sat Dec 19. */
export function resultsDayPill(iso: string, today: string) {
  const day = normalizeResultDate(iso) || iso;
  if (day === today) return "Today";
  if (day === shiftDate(today, -1)) return "Yesterday";
  return new Date(`${day}T12:00:00Z`)
    .toLocaleDateString(APP_LOCALE, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .replace(",", "");
}

export function breedLabel(breed: string | null | undefined, raceCode: string | null | undefined) {
  const raw = (breed ?? "").trim().toLowerCase();
  if (raw === "quarter horse" || raw === "quarter_horse") return "Quarter Horse";
  if (raw === "standardbred" || raceCode === "harness") return "Harness";
  if (raw === "thoroughbred" || raceCode === "gallops") return "Thoroughbred";
  if (raceCode === "greyhounds") return "Greyhound";
  return raw ? raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
}

export function countryLabel(country: string | null | undefined) {
  if (country === "ca" || country === "can") return "Canada";
  if (country === "us" || country === "usa") return "United States";
  return "";
}

export function winnerStripText(winners: ResultWinner[] | undefined, limit = 8) {
  const labels = (winners ?? []).map((row) => row.label).filter(Boolean);
  if (!labels.length) return "";
  if (labels.length <= limit) return labels.join(" · ");
  return `${labels.slice(0, limit).join(" · ")} …`;
}

/** A results chart is official when it has a finishing order or a named winner. */
export function raceHasOfficialResult(race: ResultRaceChart) {
  return Boolean(race.winner) || (race.finishingOrder ?? []).some((row) => row.finish != null && row.finish >= 1);
}

export function resultStatusLabel(status?: string | null) {
  const raw = (status ?? "").trim().toLowerCase();
  if (raw === "unofficial" || raw === "interim") return "Unofficial";
  if (raw === "official" || raw === "final" || !raw) return "Official";
  return raw.replace(/^./, (c) => c.toUpperCase());
}

export function raceFacts(race: ResultRaceChart) {
  return [race.distance, race.surface, race.trackCondition, race.purse].filter(Boolean).join(" · ");
}

export function topThree(race: ResultRaceChart) {
  return (race.finishingOrder ?? []).filter((row) => row.finish != null && row.finish >= 1 && row.finish <= 3);
}

export function payoutFor(race: ResultRaceChart, horse: string) {
  return (race.wpsPayouts ?? []).find((row) => row.horse === horse) ?? null;
}

const MARGIN_WORDS: Record<string, string> = {
  no: "nose",
  ns: "nose",
  nose: "nose",
  hd: "head",
  head: "head",
  nk: "neck",
  neck: "neck",
  shd: "short head",
  snk: "short neck",
  dist: "distance",
};

/** Chart margins such as `by no` or `-no` become nose, head, neck, or lengths. */
export function formatRaceMargin(margin: string | null | undefined): string {
  const raw = (margin ?? "").trim();
  if (!raw || /^[-\u2012\u2013\u2014\u2015]+$/.test(raw)) return "";
  const cleaned = raw.replace(/^by\s+/i, "").replace(/^-/, "").trim().toLowerCase();
  if (MARGIN_WORDS[cleaned]) return MARGIN_WORDS[cleaned];
  return raw;
}

/** Drop a margin already printed beside the name when the chart also has its own margin. */
export function horseNameWithoutMargin(name: string, margin: string | null | undefined) {
  const raw = name.trim();
  const clean = margin?.trim();
  if (!raw || !clean) return name;
  if (!raw.toLowerCase().endsWith(clean.toLowerCase())) return name;
  const cut = raw.slice(0, raw.length - clean.length).replace(/[\s,·-]+$/u, "").trim();
  return cut || name;
}

/**
 * Display-only spaces for chart footnotes glued together, such as StartGood or ButROCKTHESTARS.
 * All-caps horse names and short acronyms stay as written. McKay and MacKay stay together.
 */
export function spaceFootnoteTokens(value: string) {
  const caps = value.replace(/([a-z])([A-Z]{2,})/g, "$1 $2");
  return caps.replace(/([a-z])([A-Z][a-z])/g, (full, lower: string, upper: string, offset: number, source: string) => {
    const before = source.slice(0, offset + 1);
    if (/(?:^|[^A-Za-z])(?:Mc|Mac)$/.test(before)) return full;
    return `${lower} ${upper}`;
  });
}
