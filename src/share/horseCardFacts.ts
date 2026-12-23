import { readRunnerCard } from "../components/stayblz-data/runnerSheet";
import { formatRaceAmount, readRaceMoney, runnerClaimText } from "../components/stayblz-data/raceMoney";
import type { IndexCode, RaceDetail, RaceWhere } from "../components/stayblz-data/formfavApi";

export type HorseCardFacts = {
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
  jockey?: string | null;
  trainer?: string | null;
  owner?: string | null;
  breeder?: string | null;
  age?: string | null;
  foalYear?: string | null;
  sex?: string | null;
  form?: string | null;
  morningLine?: string | null;
  post?: string | null;
  distance?: string | null;
  surface?: string | null;
  raceClass?: string | null;
  condition?: string | null;
  purse?: string | null;
  claimingPrice?: string | null;
  fieldSize?: number | null;
  weight?: string | null;
  track?: string | null;
  raceDate?: string | null;
  raceNumber?: number | null;
  slug?: string | null;
  country?: string | null;
  timezone?: string | null;
  code?: IndexCode | null;
};

function fold(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function moneyLabel(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return formatRaceAmount(value);
  if (typeof value === "string" && value.trim() && value.trim() !== "0") return value.trim();
  return null;
}

function fieldCount(race?: { numberOfRunners?: number | null; runners?: unknown[] | null } | null): number | null {
  if (typeof race?.numberOfRunners === "number" && Number.isFinite(race.numberOfRunners) && race.numberOfRunners > 0) {
    return race.numberOfRunners;
  }
  const count = Array.isArray(race?.runners) ? race.runners.length : 0;
  return count > 0 ? count : null;
}

function foalYearLabel(row: Record<string, unknown>): string | null {
  const raw = row.foalYear ?? row.foaledYear ?? row.foaled_year ?? row.foaled;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 1980) return String(Math.round(raw));
  if (typeof raw === "string" && /^\d{4}$/.test(raw.trim())) return raw.trim();
  return null;
}

export function factsFromRunner(
  raw: unknown,
  race?: {
    date?: string | null;
    startTime?: string | null;
    distance?: string | null;
    track?: string | null;
    raceClass?: string | null;
    condition?: string | null;
    raceNumber?: number | null;
    surface?: string | null;
    prizeMoney?: string | null;
    numberOfRunners?: number | null;
    runners?: unknown[] | null;
    purse?: number | string | null;
    claimingPrice?: number | string | null;
  } | null,
  where?: RaceWhere | null,
): HorseCardFacts {
  const card = readRunnerCard(raw);
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const money = readRaceMoney(race ?? {});
  const purse = money.purse != null ? formatRaceAmount(money.purse, money.purseCurrency) : moneyLabel(race?.prizeMoney) || moneyLabel(race?.purse);
  const claimingPrice = runnerClaimText(raw) || (money.claimPrice != null ? formatRaceAmount(money.claimPrice, money.claimCurrency) : moneyLabel(race?.claimingPrice));
  const weight = card.weight || (typeof row.weight === "number" && Number.isFinite(row.weight) ? String(row.weight) : null);
  return {
    sire: card.sire || (typeof row.sire === "string" ? row.sire : null),
    dam: card.dam || (typeof row.dam === "string" ? row.dam : null),
    damSire: card.damSire,
    jockey: card.jockey || (typeof row.jockey === "string" ? row.jockey : null),
    trainer: card.trainer || (typeof row.trainer === "string" ? row.trainer : null),
    owner: card.owner,
    breeder: card.breeder,
    age: card.age,
    foalYear: foalYearLabel(row),
    sex: card.sex,
    form: card.form || (typeof row.form === "string" ? row.form : null),
    morningLine: card.odds,
    post: race?.startTime ?? card.post ?? null,
    distance: race?.distance ?? null,
    surface: race?.surface ?? (typeof row.surface === "string" ? row.surface : null),
    raceClass: race?.raceClass ?? null,
    condition: race?.condition ?? null,
    purse,
    claimingPrice,
    fieldSize: fieldCount(race),
    weight,
    track: race?.track ?? where?.track ?? null,
    raceDate: race?.date || where?.date || null,
    raceNumber: race?.raceNumber ?? where?.race ?? null,
    slug: where?.track ?? null,
    country: where?.country ?? null,
    timezone: where?.tz ?? null,
    code: where?.code === "harness" || where?.code === "gallops" ? where.code : null,
  };
}

export function factsFromRace(detail: RaceDetail | null, name: string, where?: RaceWhere | null): HorseCardFacts | null {
  const runners = detail?.form?.runners ?? [];
  const raw = runners.find((runner) => fold(readRunnerCard(runner).name || runner.name || "") === fold(name));
  if (!raw) return null;
  return factsFromRunner(raw, detail?.form, where);
}

export function mergeFacts(...rows: Array<HorseCardFacts | null | undefined>): HorseCardFacts {
  const out: HorseCardFacts = {};
  for (const row of rows) {
    if (!row) continue;
    for (const [key, value] of Object.entries(row) as Array<[keyof HorseCardFacts, HorseCardFacts[keyof HorseCardFacts]]>) {
      if (out[key] == null || out[key] === "") out[key] = value as never;
    }
  }
  return out;
}

export function factsNeedRaceCard(card?: HorseCardFacts | null): boolean {
  return !card?.sire || !card?.dam || !card?.jockey || !card?.form;
}

export type HorseOpen = { name: string; code: IndexCode; card?: HorseCardFacts };
