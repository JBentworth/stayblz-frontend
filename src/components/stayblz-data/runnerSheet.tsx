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
}: {
  runners: unknown[];
  race: unknown;
  currency: string;
  nameOf: (name: string | null) => ReactNode;
  person: (kind: "jockey" | "trainer", name: string | null) => ReactNode;
}) {
  if (!runners.length) return <p className="sd-muted">No runners listed yet.</p>;
  return (
    <div className="sd-runners" role="table" aria-label="Runners">
      {runners.map((raw) => {
        const card = readRunnerCard(raw);
        const claim = isNonClaimingRace(race) ? null : runnerClaimText(raw, currency);
        const line = pedigree(card);
        const connections = [
          card.jockey ? ["Jockey", person("jockey", card.jockey)] : null,
          card.trainer ? ["Trainer", person("trainer", card.trainer)] : null,
          card.owner ? ["Owner", card.owner] : null,
          card.breeder ? ["Breeder", card.breeder] : null,
        ].filter((item): item is [string, ReactNode] => item !== null);
        const specs = [
          card.age ? ["Age", card.age] : null,
          card.sex ? ["Sex", card.sex] : null,
          card.weight ? ["Weight", card.weight] : null,
          claim ? ["Claim", claim] : null,
          card.post ? ["PP", card.post] : null,
          card.form ? ["Form", card.form] : null,
        ].filter((item): item is [string, string] => item !== null);
        return (
          <article
            key={`${card.number}-${card.name}`}
            className={`sd-runner-card gx-glass${card.scratched ? " is-scratched" : ""}`}
            role="row"
          >
            <div className="sd-runner-top" role="cell">
              <SaddleTowel program={card.number} />
              <div className="sd-runner-name">
                {nameOf(card.name)}
                {card.bred && <span className="sd-bred">{bredMark(card.bred)}</span>}
              </div>
              <span className="sd-odds">
                <span className="sd-micro">M/L</span>
                <strong>{card.odds ?? "—"}</strong>
              </span>
            </div>
            {line && <p className="sd-pedigree">{line}</p>}
            {connections.length > 0 && (
              <dl className="sd-connections">
                {connections.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {specs.length > 0 && (
              <dl className="sd-specs">
                {specs.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {card.badges.some((badge) => badge.label) && (
              <div className="sd-ff-badges">
                {card.badges.map((badge, index) =>
                  badge.label ? (
                    <span key={index} className={`sd-ff-badge${badge.sentiment === "-" ? " is-neg" : ""}`} title={badge.detail ?? undefined}>
                      {badge.label}
                    </span>
                  ) : null,
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
