import type { ReactNode } from "react";
import { dateLabel } from "../racing/format";
import type { Country, IndexCode, OlderHorse, PersonRow, RaceCode, StatRow, Zone } from "./formfavApi";
import { fmtDateTime, fmtTime, zoneAbbr } from "../../appTime";
import { fromMetres } from "./usDistance";

/** Shared pieces of Stayblz Data → FormFav: filter options, formatting, on/off toggles and small tables. */

export const CODES: { value: RaceCode; key: string; label: string }[] = [
  { value: "gallops", key: "gallops", label: "Thoroughbreds" },
  { value: "harness", key: "harness", label: "Harness" },
  { value: "greyhounds", key: "greyhounds", label: "Greyhounds" },
];

/** Hide Greyhounds for US members. A missing country hides the filter for everyone. */
export function meetingCodes(country?: string | null) {
  const raw = (country ?? "").trim().toUpperCase();
  if (!raw || raw === "US" || raw === "USA" || raw === "UNITED STATES") {
    return CODES.filter((code) => code.value !== "greyhounds");
  }
  return CODES;
}
/** FormFav decides which racing falls on a date by the time zone; Stayblz covers North America. */
export const ZONES: { value: Zone; key: string; label: string }[] = [
  { value: "America/New_York", key: "ny", label: "New York" },
  { value: "America/Los_Angeles", key: "la", label: "Los Angeles" },
];
export const COUNTRIES: { value: Country; key: string; label: string }[] = [
  { value: "us", key: "us", label: "United States" },
  { value: "ca", key: "ca", label: "Canada" },
];
/** Longest day range one search covers (the server's limit too). */
export const MAX_SPAN = 7;
export const MIN_DAYS = -30;
export const MAX_DAYS = 7;
/** When /api/features says entriesAhead, Stayblz Data can look this far ahead. */
export const ENTRIES_AHEAD_DAYS = 28;
export const ENTRIES_AHEAD_SPAN = 29;

export function meetingWindow(entriesAhead: boolean) {
  return entriesAhead ? { maxDays: ENTRIES_AHEAD_DAYS, maxSpan: ENTRIES_AHEAD_SPAN } : { maxDays: MAX_DAYS, maxSpan: MAX_SPAN };
}

export type StatsTarget =
  | { kind: "jockey" | "trainer"; name: string; code?: RaceCode; summary?: PersonRow; older?: boolean }
  | { kind: "runner"; id: number; name: string }
  | { kind: "track"; slug: string; name: string; code: RaceCode; country: string };

/** A saved snapshot is quiet. Warning copy is only for a stale or unanswered live feed. */
export function savedRacingWarns(data: { saved?: boolean; stale?: boolean } | null | undefined) {
  return Boolean(data?.stale);
}

/** Honest line for a copy Stayblz stored. A fresh copy does not claim that FormFav is down. */
export function savedRacingNote(data: { saved?: boolean; stale?: boolean; savedAt?: string | null } | null | undefined) {
  if (!data?.saved && !data?.stale) return null;
  const when = data.savedAt ? new Date(data.savedAt) : null;
  const label = when && !Number.isNaN(when.getTime()) ? `${fmtDateTime(when)} ${zoneAbbr(when)}` : null;
  if (data.saved && !data.stale) {
    return label ? `Showing racing data saved at ${label}.` : "Showing racing data Stayblz already saved.";
  }
  if (data.saved) {
    return label
      ? `Showing saved racing data from ${label}. Live Stayblz Racing Data isn't available, so this may be behind.`
      : "Showing saved racing data. Live Stayblz Racing Data isn't available, so this may be behind.";
  }
  return label
    ? `Showing the last copy loaded at ${label}. Live Stayblz Racing Data didn't answer.`
    : "Showing the last copy loaded on this server. Live Stayblz Racing Data didn't answer.";
}

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`);
export const n = (v: unknown) => (typeof v === "number" ? v.toLocaleString() : "—");
/** Singular only for exactly 1. Zero and 2 or more stay plural. */
export const countWord = (count: unknown, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;
export const text = (v: unknown) => (typeof v === "string" && v ? v : "—");
export const label = (v: string | null | undefined) =>
  v
    ? v
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())
    : "—";
export function clock(iso: string | null) {
  if (!iso || typeof iso !== "string") return null;
  return fmtTime(iso, { hour: "numeric", minute: "2-digit", timeZoneName: "short" }) || null;
}
export function regionName(code: string | null) {
  if (!code || typeof code !== "string") return "";
  try {
    return new Intl.DisplayNames(undefined, { type: "region" }).of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function listParam<T extends string>(raw: string | null, options: { value: T; key: string }[]): T[] {
  const keys = new Set((raw ?? "").split(","));
  const picked = options.filter((o) => keys.has(o.key)).map((o) => o.value);
  return picked.length ? picked : options.map((o) => o.value);
}
/** The URL value for a selection: empty (the default) when everything is picked. */
export function listValue<T extends string>(value: T[], options: { value: T; key: string }[]) {
  return value.length === options.length ? "" : options.filter((o) => value.includes(o.value)).map((o) => o.key).join(",");
}

/** A row of on/off buttons where one, several or all can be on (at least one always stays on). */
export function Toggles<T extends string>({
  label: name,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
}) {
  return (
    <div className="sd-ff-filter" role="group" aria-label={name}>
      <span className="sd-ff-filter-label" aria-hidden="true">
        {name}
      </span>
      <div className="cm-seg">
        {options.map((o) => {
          const on = value.includes(o.value);
          const last = on && value.length === 1;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              title={last ? "At least one stays selected" : undefined}
              onClick={() => {
                if (last) return;
                onChange(options.map((x) => x.value).filter((v) => (v === o.value ? !on : value.includes(v))));
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}


export function Bar({ value }: { value: number | null }) {
  const w = Math.max(0, Math.min(1, value ?? 0)) * 100;
  return (
    <span className="sd-ff-bar">
      <span className="sd-ff-bar-track" aria-hidden="true">
        <span style={{ width: `${w}%` }} />
      </span>
      {pct(value)}
    </span>
  );
}

export type RateSplitRow = { key: string; name: ReactNode; cells: ReactNode[]; counts?: [unknown, unknown] };

/** Phone cards for a starts/wins/win/place split. From 768px the same rows stay a table. */
export function RateSplit({
  label,
  rows,
  empty = "Not enough data.",
}: {
  label: string;
  rows: RateSplitRow[];
  empty?: string;
}) {
  if (!rows.length) return <p className="sd-muted">{empty}</p>;
  return (
    <>
      <ul className="sd-rate-cards" aria-label={label}>
        {rows.map((row) => (
          <li key={row.key} className="sd-rate-card">
            <p className="sd-rate-name">{row.name}</p>
            <p className="sd-rate-figures">
              <span>{countWord(row.counts?.[0], "start", "starts")}</span>
              <span>{countWord(row.counts?.[1], "win", "wins")}</span>
              <span>{row.cells[2]} win</span>
              <span>{row.cells[3]} place</span>
            </p>
          </li>
        ))}
      </ul>
      <div className="sd-rate-table">
        <Table head={[label, "Starts", "Wins", "Win", "Place"]} rows={rows.map((row) => ({ key: row.key, cells: [row.name, ...row.cells] }))} />
      </div>
    </>
  );
}

export function Table({
  head,
  rows,
  empty = "Nothing to show.",
}: {
  head: string[];
  rows: { key: string; cells: ReactNode[]; scratched?: boolean }[];
  empty?: string;
}) {
  if (!rows.length) return <p className="sd-muted">{empty}</p>;
  return (
    <div className="sd-table-wrap">
      <table className="sd-table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={r.scratched ? "is-scratched" : undefined}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


export function Facts({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "—");
  if (!shown.length) return null;
  return (
    <dl className="sd-ff-facts">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}


export const rateCols = (r: StatRow) => [n(r.totalStarts), n(r.wins), pct(r.winRate as number | null), pct(r.placeRate as number | null)];

function splitKey(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function splitDisplayName(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  if (/[A-Z]/.test(raw) && !/[-_]/.test(raw)) return raw;
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function asCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function preferDisplayName(current: unknown, next: unknown) {
  const shown = splitDisplayName(current);
  const incoming = String(next ?? "");
  if (/[A-Z]/.test(incoming) && !/[-_]/.test(incoming)) return incoming.trim();
  return shown === "—" ? splitDisplayName(next) : shown;
}

/** One split row per label after case, spacing, and slug folding. Keeps a display name. */
export function mergeSplitRows(rows: StatRow[] | null | undefined, field: string): StatRow[] {
  const merged = new Map<string, StatRow>();
  for (const row of rows ?? []) {
    const key = splitKey(row[field]) || `row-${merged.size}`;
    const current = merged.get(key);
    if (!current) {
      merged.set(key, { ...row, [field]: splitDisplayName(row[field]) });
      continue;
    }
    const starts = asCount(current.totalStarts) + asCount(row.totalStarts);
    const wins = asCount(current.wins) + asCount(row.wins);
    const places = asCount(current.places) + asCount(row.places);
    merged.set(key, {
      ...current,
      [field]: preferDisplayName(current[field], row[field]),
      totalStarts: starts,
      wins,
      places: places || current.places || row.places,
      winRate: starts ? wins / starts : null,
      placeRate: starts && places ? places / starts : (current.placeRate ?? row.placeRate ?? null),
    });
  }
  return [...merged.values()];
}

/** Career-by-track rows: display names, and one row per track after case and slug folding. */
export function mergeCareerTracks(rows: StatRow[] | null | undefined): StatRow[] {
  return mergeSplitRows(rows, "venue");
}

/** Distance splits that land on the same US label, such as two 400y rows, become one row. */
export function mergeDistanceSplits(rows: StatRow[] | null | undefined): StatRow[] {
  const labeled = (rows ?? []).map((row) => ({
    ...row,
    distanceLabel: typeof row.distanceMeters === "number" ? fromMetres(row.distanceMeters) || "—" : splitDisplayName(row.distanceLabel ?? row.distance),
  }));
  return mergeSplitRows(labeled, "distanceLabel");
}

const OLDER_CODE_LABEL: Record<IndexCode, string> = { gallops: "Thoroughbred", harness: "Harness" };
const olderDay = (iso: string) => dateLabel(iso.slice(0, 10), "short");

/** One line about an older horse: where its record comes from, last race, pedigree. */
export function olderHorseFacts(h: OlderHorse) {
  return [
    h.source === "history" ? "Stayblz history" : "Race profile",
    OLDER_CODE_LABEL[h.code],
    h.country ? regionName(h.country.slice(0, 2)) : null,
    h.lastDate ? `last raced ${olderDay(h.lastDate)}` : null,
    h.source === "history" && h.starts !== null ? `${h.starts} ${h.starts === 1 ? "start" : "starts"} · ${h.wins ?? 0} ${h.wins === 1 ? "win" : "wins"}` : h.starts ? `${h.starts} career starts` : null,
    h.sire || h.dam ? `${h.sire ?? "?"} – ${h.dam ?? "?"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
