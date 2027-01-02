import type { ReactNode } from "react";
import SaddleTowel from "../SaddleTowel";
import { isNonClaimingRace, runnerClaimText } from "./raceMoney";
import { formatHorsePedigree } from "../../horses/horsePedigree";
import { formatPersonName } from "../../share/personName";

type Loose = Record<string, unknown>;

function asRecord(value: unknown): Loose {
  return value && typeof value === "object" ? (value as Loose) : {};
}

function pick(obj: Loose, keys: string[]): unknown {
  for (const key of keys) {
    const value = obj[key];
    if (value === undefined || value === null || value === "") continue;
    return value;
  }
  return undefined;
}

function text(obj: Loose, keys: string[]): string | null {
  const value = pick(obj, keys);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function amount(obj: Loose, keys: string[]): number | null {
  const value = pick(obj, keys);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function seasonLine(value: unknown): SeasonLine | null {
  const row = asRecord(value);
  const starts = text(row, ["starts", "rides"]);
  const winPct = text(row, ["winPct", "win_pct", "winPercent", "win_percent"]);
  const itmPct = text(row, ["itmPct", "itm_pct", "placePercent", "place_percent"]);
  if (!starts && !winPct && !itmPct) return null;
  return { starts, winPct, itmPct };
}

const KG_TO_LB = 2.2046226218;

/**
 * FormFav stores rider weight in kilograms, even on US cards. A bare 56 is kg
 * (about 123 lb), not 56 lb. Values already marked lb, or 90 and up, stay pounds.
 */
export function weightLabel(value: string | null): string | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw) return null;
  const kg = raw.match(/^(\d+(?:\.\d+)?)\s*kgs?$/i);
  const lb = raw.match(/^(\d+(?:\.\d+)?)\s*lbs?$/i);
  const bare = raw.match(/^(\d+(?:\.\d+)?)$/);
  const amount = Number((kg ?? lb ?? bare)?.[1]);
  if (!Number.isFinite(amount)) return raw;
  if (kg || (bare && amount > 0 && amount < 80)) return `${Math.round(amount * KG_TO_LB)} lb`;
  if (lb || bare) return `${Number.isInteger(amount) ? amount : amount} lb`;
  return raw;
}

export function medicationLabel(value: string | null): string | null {
  if (!value) return null;
  const mark = value.trim().toUpperCase();
  if (mark === "L" || mark === "L1") return `${mark} Lasix`;
  return value.trim();
}

export function seasonStatsLabel(line: SeasonLine | null): string | null {
  if (!line) return null;
  const win = line.winPct ? (/%$/.test(line.winPct) ? line.winPct : `${line.winPct}%`) : null;
  const itm = line.itmPct ? (/%$/.test(line.itmPct) ? line.itmPct : `${line.itmPct}%`) : null;
  const parts = [line.starts ? `${line.starts} starts` : null, win ? `${win} win` : null, itm ? `${itm} ITM` : null].filter(Boolean);
  return parts.length ? parts.join(" / ") : null;
}

function statusBadges(card: RunnerCardFields): string[] {
  const labels = card.badges.map((badge) => badge.label).filter((label): label is string => Boolean(label));
  const out: string[] = [];
  if (card.scratched) out.push("Scratched");
  if (labels.some((label) => /also[- ]eligible|^ae$/i.test(label))) out.push("AE");
  if (labels.some((label) => /main track only|^mto$/i.test(label))) out.push("MTO");
  return out;
}

export interface SeasonLine {
  starts: string | null;
  winPct: string | null;
  itmPct: string | null;
}

export interface RunnerCardFields {
  number: number | null;
  name: string | null;
  bred: string | null;
  odds: string | null;
  sire: string | null;
  dam: string | null;
  damSire: string | null;
  jockey: string | null;
  trainer: string | null;
  owner: string | null;
  breeder: string | null;
  age: string | null;
  sex: string | null;
  weight: string | null;
  post: string | null;
  form: string | null;
  medication: string | null;
  equipment: string | null;
  jockeyStats: SeasonLine | null;
  trainerStats: SeasonLine | null;
  scratched: boolean;
  badges: { label: string | null; sentiment: string | null; detail: string | null }[];
}

/** Reads a runner from the race payload, including snake_case aliases. Missing fields stay empty. */
export function readRunnerCard(raw: unknown): RunnerCardFields {
  const obj = asRecord(raw);
  const badges = Array.isArray(obj.badges) ? obj.badges : [];
  const number = amount(obj, ["number", "programNumber", "program_number"]);
  return {
    number,
    name: text(obj, ["name", "horseName", "horse_name"]),
    bred: text(obj, ["stateBred", "state_bred", "countryBred", "country_bred", "bred", "foaledState", "foaled_state"]),
    odds: text(obj, ["mlOdds", "ml_odds", "morningLine", "morning_line", "morningLineOdds", "morning_line_odds"]),
    sire: text(obj, ["sire"]),
    dam: text(obj, ["dam"]),
    damSire: text(obj, ["damSire", "dam_sire", "broodmareSire", "broodmare_sire", "damsire"]),
    jockey: formatPersonName(text(obj, ["jockey"])) || null,
    trainer: formatPersonName(text(obj, ["trainer"])) || null,
    owner: text(obj, ["owner", "ownerName", "owner_name"]),
    breeder: text(obj, ["breeder", "breederName", "breeder_name"]),
    age: text(obj, ["age"]),
    sex: text(obj, ["sex"]),
    weight: text(obj, ["weight", "weightLbs", "weight_lbs"]),
    post: text(obj, ["barrier", "postPosition", "post_position"]),
    form: text(obj, ["form"]),
    medication: text(obj, ["medication", "med", "lasix"]),
    equipment: text(obj, ["equipment", "equip"]),
    jockeyStats: seasonLine(obj.jockeyStats ?? obj.jockey_stats),
    trainerStats: seasonLine(obj.trainerStats ?? obj.trainer_stats),
    scratched: obj.scratched === true,
    badges: badges.map((badge) => {
      const row = asRecord(badge);
      return {
        label: typeof row.label === "string" ? row.label : null,
        sentiment: typeof row.sentiment === "string" ? row.sentiment : null,
        detail: typeof row.detail === "string" ? row.detail : null,
      };
    }),
  };
}

function bredMark(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= 3 ? `(${trimmed.toUpperCase()})` : `(${trimmed})`;
}

/** Equibase stores 5-2 and 5/2. Show the slash form. A missing line stays an em dash. */
export function morningLineLabel(value: string | null): string {
  if (!value) return "—";
  return /^\d{1,3}-\d{1,2}$/.test(value) ? value.replace("-", "/") : value;
}

/** SB-115: a runner has a real morning line only when the value is not blank or a dash placeholder. */
export function hasMorningLine(value: string | null | undefined): boolean {
  if (value == null) return false;
  const trimmed = String(value).trim();
  return trimmed !== "" && !/^[-\u2012\u2013\u2014\u2015]+$/.test(trimmed);
}

/** SB-115: show the M/L column only when at least one runner has a real morning line. */
export function runnersHaveMorningLine(runners: unknown[]): boolean {
  return runners.some((raw) => hasMorningLine(readRunnerCard(raw).odds));
}

export function pedigreeLine(card: Pick<RunnerCardFields, "sire" | "dam" | "damSire">): string | null {
  return formatHorsePedigree(card) || null;
}

export function RunnerCards({
  runners,
  race,
  currency,
  nameOf,
  person,
}: {
  runners: unknown[];
  race: unknown;
  currency: string;
  nameOf: (name: string | null, row?: unknown) => ReactNode;
  person: (kind: "jockey" | "trainer", name: string | null) => ReactNode;
}) {
  if (!runners.length) return <p className="sd-muted">No runners listed yet.</p>;
  const showMl = runnersHaveMorningLine(runners);
  return (
    <div className={`sd-eq${showMl ? "" : " is-no-ml"}`} role="table" aria-label="Runners">
      <div className="sd-eq-head" role="row">
        <span role="columnheader">Pgm</span>
        <span role="columnheader">Horse</span>
        {showMl ? <span role="columnheader">M/L</span> : null}
      </div>
      {runners.map((raw) => {
        const card = readRunnerCard(raw);
        const claim = isNonClaimingRace(race) ? null : runnerClaimText(raw, currency);
        const line = pedigreeLine(card);
        const facts = [
          card.age && card.sex ? `${card.age}${card.sex.slice(0, 1)}` : [card.age, card.sex].filter(Boolean).join(" "),
          weightLabel(card.weight) ?? "",
          card.post ? `PP ${card.post}` : "",
          card.form ?? "",
          claim ? `Claim ${claim}` : "",
        ].filter(Boolean);
        const people = [card.owner ? `Owner ${card.owner}` : "", card.breeder ? `Breeder ${card.breeder}` : ""].filter(Boolean);
        const jockeyLine = seasonStatsLabel(card.jockeyStats);
        const trainerLine = seasonStatsLabel(card.trainerStats);
        const marks = statusBadges(card);
        const med = medicationLabel(card.medication);
        return (
          <article key={`${card.number}-${card.name}`} className={`sd-eq-row${card.scratched ? " is-scratched" : ""}`} role="row">
            <SaddleTowel program={card.number} />
            <div className="sd-eq-horse" role="cell">
              <div className="sd-eq-name">
                {nameOf(card.name, raw)}
                {card.bred ? <span className="sd-bred">{bredMark(card.bred)}</span> : null}
              </div>
              {line ? <p className="sd-eq-sub">{line}</p> : null}
              <p className="sd-eq-sub">
                {card.jockey ? person("jockey", card.jockey) : null}
                {jockeyLine ? <span>{card.jockey ? " · " : ""}{jockeyLine}</span> : null}
                {card.trainer ? <span>{card.jockey || jockeyLine ? " · " : ""}</span> : null}
                {card.trainer ? person("trainer", card.trainer) : null}
                {trainerLine ? <span>{card.trainer ? " · " : ""}{trainerLine}</span> : null}
                {facts.length ? <span>{(card.jockey || card.trainer || jockeyLine || trainerLine ? " · " : "") + facts.join(" · ")}</span> : null}
              </p>
              {people.length ? <p className="sd-eq-sub">{people.join(" · ")}</p> : null}
              {marks.length || med || card.equipment || card.badges.some((badge) => badge.label) ? (
                <p className="sd-eq-tags">
                  {marks.map((mark) => (
                    <span key={mark} className="sd-ff-badge">{mark}</span>
                  ))}
                  {med ? <span className="sd-ff-badge">{med}</span> : null}
                  {card.equipment ? <span className="sd-ff-badge">{card.equipment}</span> : null}
                  {card.badges.map((badge, index) =>
                    badge.label && !/also[- ]eligible|^ae$|main track only|^mto$|scratched/i.test(badge.label) ? (
                      <span key={index} className={`sd-ff-badge${badge.sentiment === "-" ? " is-neg" : ""}`} title={badge.detail ?? undefined}>
                        {badge.label}
                      </span>
                    ) : null,
                  )}
                </p>
              ) : null}
            </div>
            {showMl ? <span className="sd-eq-ml" role="cell">{morningLineLabel(card.odds)}</span> : null}
          </article>
        );
      })}
    </div>
  );
}
