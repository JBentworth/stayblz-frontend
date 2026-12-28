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
  surface?: string | null;
  purse?: string | null;
  claimingPrice?: string | null;
  fieldSize?: number | null;
};

function fold(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function moneyLabel(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  return text(value);
}

function trackSlug(track: string, slug: string): string {
  if (slug) return slug;
  return track.trim().toLowerCase().replace(/\s+/g, "-");
}

/** Drop a trailing country or state tag such as `(KY)` so race-card names still match. */
export function stripHorseCountrySuffix(value: string): string {
  return value.trim().replace(/\s*\([A-Za-z]{2,3}\)\s*$/, "").trim();
}

export function horseNamesMatch(left: string, right: string): boolean {
  const a = fold(left);
  const b = fold(right);
  if (!a || !b) return false;
  if (a === b) return true;
  return fold(stripHorseCountrySuffix(left)) === fold(stripHorseCountrySuffix(right));
}

function pendingFormfavStart(history: unknown): Record<string, unknown> | null {
  if (!Array.isArray(history)) return null;
  for (const row of history) {
    const item = rec(row);
    if (!item) continue;
    const status = text(item.status).toLowerCase();
    const finish = num(item.position ?? item.finish);
    if (item.scratched === true || status.includes("scratch")) continue;
    if ((status === "final" || status === "finished" || status === "result") && finish != null) continue;
    if (status === "pending" || status.includes("enter") || finish == null) return item;
  }
  return null;
}

/** Upcoming entry facts from `/api/stayblz-data/formfav/horse`. Career zeros stay off this card. */
export function factsFromFormfavHorse(body: unknown): HorseCardFacts | null {
  const horse = rec(body);
  if (!horse) return null;
  const next = rec(horse.nextEntry ?? horse.next_entry);
  const pending = pendingFormfavStart(horse.history);
  const source = next ?? pending;
  if (!source) return null;
  const track = text(source.track ?? source.trackName ?? source.track_name);
  const slug = trackSlug(track, text(source.slug));
  const facts: HorseCardFacts = {
    track: track || null,
    raceDate: text(source.date ?? source.raceDate ?? source.race_date) || null,
    raceNumber: num(source.raceNumber ?? source.race_number ?? source.race),
    post: text(source.startTime ?? source.start_time ?? source.postTime ?? source.post_time ?? source.post) || null,
    timezone: text(source.timezone ?? source.timeZone ?? source.tz) || null,
    slug: slug || null,
    country: text(source.country) || null,
    distance: text(source.distance ?? pending?.distance) || null,
    surface: text(source.surface ?? pending?.surface) || null,
    raceClass: text(source.raceClass ?? source.race_class ?? source.raceName ?? source.race_name ?? pending?.raceName ?? pending?.raceClass) || null,
    purse: moneyLabel(source.purse ?? source.prizeMoney ?? source.prize_money ?? pending?.purse) || null,
    claimingPrice: moneyLabel(source.claimingPrice ?? source.claiming_price ?? pending?.claimingPrice ?? pending?.claiming_price) || null,
    fieldSize: num(source.fieldSize ?? source.field_size ?? source.runners ?? pending?.fieldSize ?? pending?.field_size ?? pending?.runners),
    jockey: text(source.jockey ?? pending?.jockey ?? horse.jockey) || null,
    trainer: text(source.trainer ?? pending?.trainer ?? horse.trainer) || null,
    code: source.code === "harness" || source.code === "gallops" ? source.code : horse.code === "harness" || horse.code === "gallops" ? horse.code : null,
  };
  if (!facts.track && facts.raceNumber == null && !facts.raceDate && !facts.post) return null;
  return facts;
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
  const raw = runners.find((runner) => horseNamesMatch(readRunnerCard(runner).name || runner.name || "", name));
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
