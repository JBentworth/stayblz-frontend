import type { ReactNode } from "react";
import { dateLabel } from "../racing/format";
import { FLAT_LABEL, breedLabel } from "./breed";
import type { ClaimPrice, Country, IndexCode, Money, OlderHorse, PersonRow, RaceCode, StatRow, Zone } from "./formfavApi";

/** Shared pieces of Stayblz Data → FormFav: filter options, formatting, on/off toggles and small tables. */

export const CODES: { value: RaceCode; key: string; label: string }[] = [
  { value: "gallops", key: "gallops", label: FLAT_LABEL },
  { value: "harness", key: "harness", label: "Harness" },
  { value: "greyhounds", key: "greyhounds", label: "Greyhounds" },
];
/** FormFav has no North American greyhound racing, so the A–Z lists cover these two. */
export const LIST_CODES = CODES.filter((c): c is { value: IndexCode; key: string; label: string } => c.value !== "greyhounds");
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

export type StatsTarget =
  | { kind: "jockey" | "trainer"; name: string; code?: RaceCode; summary?: PersonRow; older?: boolean }
  | { kind: "runner"; id: number; name: string }
  | { kind: "track"; slug: string; name: string; code: RaceCode; country: string };

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`);
export const n = (v: unknown) => (typeof v === "number" ? v.toLocaleString() : "—");
export const text = (v: unknown) => (typeof v === "string" && v ? v : "—");
export const label = (v: string | null | undefined) =>
  v
    ? v
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())
    : "—";
/** "Nov 22". */
export const monthDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/** "Sun, Nov 22". */
export const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");
export const money = (v: number) => `$${v.toLocaleString("en-US")}`;
const range = (m: { min: number; max: number }, sign = "") =>
  m.min === m.max ? `${sign}${money(m.max)}` : `${sign}${money(m.min)}–${sign}${money(m.max)}`;
/** "$5,000" or "$8,000–$10,000" in US dollars; "CA$5,000" when the server couldn't convert it. */
export const moneyText = (m: Money) => range(m, m.currency === "CAD" ? "CA" : "");
/** "Converted from CA$5,000" for a Canadian track (User, 2026-12-04: prices in US dollars). */
export const convertedFrom = (m: Money) => (m.original ? `Converted from ${range(m.original, "CA")}` : undefined);
/** As moneyText, with "(optional)": then the horse may not have been entered for the price. */
export const claimText = (c: ClaimPrice) => `${moneyText(c)}${c.kind === "optional" ? " (optional)" : ""}`;
/** A claiming price in a table: the Canadian amount shows when you point at it. */
export const Price = ({ claim }: { claim: ClaimPrice }) => <span title={convertedFrom(claim)}>{claimText(claim)}</span>;
/** "12: 2-1-3" (starts: firsts-seconds-thirds). */
export const recordText = (r: { starts: number; wins: number; seconds: number | null; thirds: number | null }) =>
  `${r.starts}: ${r.seconds === null || r.thirds === null ? `${r.wins} won` : `${r.wins}-${r.seconds}-${r.thirds}`}`;
/** FormFav is missing most earlier starts of US horses (checked 2026-12-03: fewer than Equibase for 390 of 423). */
export const PARTIAL_RECORD = "FormFav doesn't have every US start, so a horse's full career is usually longer than this.";
export function clock(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
export function regionName(code: string | null) {
  if (!code) return "";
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

const olderDay = (iso: string) => dateLabel(iso.slice(0, 10), "short");

/** One line about an older horse: where its record comes from, last race, pedigree. */
export function olderHorseFacts(h: OlderHorse) {
  return [
    h.source === "history" ? "Stayblz history" : "FormFav profile",
    breedLabel(h),
    h.country ? regionName(h.country.slice(0, 2)) : null,
    h.lastDate ? `last raced ${olderDay(h.lastDate)}` : null,
    h.source === "history" && h.starts !== null ? `${h.starts} ${h.starts === 1 ? "start" : "starts"} · ${h.wins ?? 0} ${h.wins === 1 ? "win" : "wins"}` : h.starts ? `${h.starts} ${h.starts === 1 ? "start" : "starts"} on FormFav` : null,
    h.sire || h.dam ? `${h.sire ?? "?"} – ${h.dam ?? "?"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
