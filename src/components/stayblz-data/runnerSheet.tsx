import type { ReactNode } from "react";
import SaddleTowel from "../SaddleTowel";
import { isNonClaimingRace, runnerClaimText } from "./raceMoney";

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
    jockey: text(obj, ["jockey"]),
    trainer: text(obj, ["trainer"]),
    owner: text(obj, ["owner", "ownerName", "owner_name"]),
    breeder: text(obj, ["breeder", "breederName", "breeder_name"]),
    age: text(obj, ["age"]),
    sex: text(obj, ["sex"]),
    weight: text(obj, ["weight", "weightLbs", "weight_lbs"]),
    post: text(obj, ["barrier", "postPosition", "post_position"]),
    form: text(obj, ["form"]),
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

function pedigree(card: RunnerCardFields): string | null {
  if (!card.sire && !card.dam && !card.damSire) return null;
  const parents = [card.sire, card.dam].filter(Boolean).join(" – ");
  if (!card.damSire) return parents || null;
  return parents ? `${parents}, by ${card.damSire}` : `by ${card.damSire}`;
}

export function RunnerCards({
  runners,
  race,
  currency,
  nameOf,
  person,
  highlightName,
}: {
  runners: unknown[];
  race: unknown;
  currency: string;
  nameOf: (name: string | null) => ReactNode;
  person: (kind: "jockey" | "trainer", name: string | null) => ReactNode;
  highlightName?: string | null;
}) {
  if (!runners.length) return <p className="sd-muted">No runners listed yet.</p>;
  return (
    <div className="sd-eq" role="table" aria-label="Runners">
      <div className="sd-eq-head" role="row">
        <span role="columnheader">Pgm</span>
        <span role="columnheader">Horse</span>
        <span role="columnheader">M/L</span>
      </div>
      {runners.map((raw) => {
        const card = readRunnerCard(raw);
        const claim = isNonClaimingRace(race) ? null : runnerClaimText(raw, currency);
        const line = pedigree(card);
        const facts = [
          card.age && card.sex ? `${card.age}${card.sex.slice(0, 1)}` : [card.age, card.sex].filter(Boolean).join(" "),
          card.weight ? `${card.weight}` : "",
          card.post ? `PP ${card.post}` : "",
          card.form ?? "",
          claim ? `Claim ${claim}` : "",
        ].filter(Boolean);
        const people = [card.owner ? `Owner ${card.owner}` : "", card.breeder ? `Breeder ${card.breeder}` : ""].filter(Boolean);
        const followed = !!highlightName && (card.name ?? "").trim().toLowerCase() === highlightName.trim().toLowerCase();
        return (
          <article key={`${card.number}-${card.name}`} className={`sd-eq-row${card.scratched ? " is-scratched" : ""}${followed ? " is-followed" : ""}`} role="row">
            <SaddleTowel program={card.number} />
            <div className="sd-eq-horse" role="cell">
              <div className="sd-eq-name">
                {nameOf(card.name)}
                {followed ? <span className="sd-eq-follow">Your horse</span> : null}
                {card.bred ? <span className="sd-bred">{bredMark(card.bred)}</span> : null}
              </div>
              {line ? <p className="sd-eq-sub">{line}</p> : null}
              <p className="sd-eq-sub">
                {card.jockey ? person("jockey", card.jockey) : null}
                {card.jockey && card.trainer ? <span aria-hidden="true"> · </span> : null}
                {card.trainer ? person("trainer", card.trainer) : null}
                {facts.length ? <span>{(card.jockey || card.trainer ? " · " : "") + facts.join(" · ")}</span> : null}
              </p>
              {people.length ? <p className="sd-eq-sub">{people.join(" · ")}</p> : null}
              {card.badges.some((badge) => badge.label) ? (
                <p className="sd-eq-tags">
                  {card.badges.map((badge, index) =>
                    badge.label ? (
                      <span key={index} className={`sd-ff-badge${badge.sentiment === "-" ? " is-neg" : ""}`} title={badge.detail ?? undefined}>
                        {badge.label}
                      </span>
                    ) : null,
                  )}
                </p>
              ) : null}
            </div>
            <span className="sd-eq-ml" role="cell">{morningLineLabel(card.odds)}</span>
          </article>
        );
      })}
    </div>
  );
}
