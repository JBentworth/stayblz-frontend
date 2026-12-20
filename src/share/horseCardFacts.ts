import { readRunnerCard } from "../components/stayblz-data/runnerSheet";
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
  sex?: string | null;
  form?: string | null;
  morningLine?: string | null;
  post?: string | null;
  distance?: string | null;
  raceClass?: string | null;
  condition?: string | null;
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

export function factsFromRunner(raw: unknown, race?: { date?: string | null; startTime?: string | null; distance?: string | null; track?: string | null; raceClass?: string | null; condition?: string | null; raceNumber?: number | null }, where?: RaceWhere | null): HorseCardFacts {
  const card = readRunnerCard(raw);
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    sire: card.sire || (typeof row.sire === "string" ? row.sire : null),
    dam: card.dam || (typeof row.dam === "string" ? row.dam : null),
    damSire: card.damSire,
    jockey: card.jockey || (typeof row.jockey === "string" ? row.jockey : null),
    trainer: card.trainer || (typeof row.trainer === "string" ? row.trainer : null),
    owner: card.owner,
    breeder: card.breeder,
    age: card.age,
    sex: card.sex,
    form: card.form || (typeof row.form === "string" ? row.form : null),
    morningLine: card.odds,
    post: race?.startTime ?? null,
    distance: race?.distance ?? null,
    raceClass: race?.raceClass ?? null,
    condition: race?.condition ?? null,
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
