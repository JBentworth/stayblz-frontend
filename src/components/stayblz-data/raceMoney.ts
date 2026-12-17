/**
 * Purse and claiming price for a race card.
 *
 * The race API may send any of these, in camelCase or snake_case:
 *   purse / purseAmount / purseUsd + purseCurrency
 *   claimingPrice / claimingPriceMin / claimingPriceMax
 *   runner claimingPrice (not `claim` — that number is the rider's weight allowance)
 *
 * A missing value, a blank, or 0 is left off the screen. $0 is not a purse.
 */

export interface RacePurseFields {
  purse?: number | string | null;
  purseAmount?: number | string | null;
  purseUsd?: number | string | null;
  purseCurrency?: string | null;
  claimingPrice?: number | string | null;
  claimingPriceMin?: number | string | null;
  claimingPriceMax?: number | string | null;
}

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

/** A real dollar amount. Zero, blanks, and prose ("Group 1") are not amounts. */
export function positiveAmount(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const stripped = trimmed.replace(/^(?:USD|CAD|AUD|EUR|GBP|US\$|CA\$|A\$)\s*/i, "").replace(/[$,\s]/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(stripped)) return null;
  const amount = Number(stripped);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount;
}

function currencyCode(value: unknown, fallback = "USD"): string {
  if (typeof value === "string" && /^[A-Za-z]{3}$/.test(value.trim())) return value.trim().toUpperCase();
  return fallback;
}

export function formatRaceAmount(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }
}

export interface RaceMoney {
  purse: number | null;
  purseCurrency: string;
  claimCurrency: string;
  claimMin: number | null;
  claimMax: number | null;
  claimPrice: number | null;
}

export function readRaceMoney(raw: unknown): RaceMoney {
  const obj = asRecord(raw);
  const claimCurrency = currencyCode(pick(obj, ["purseCurrency", "purse_currency", "currency"]));
  const explicit = positiveAmount(pick(obj, ["purse", "purseAmount", "purse_amount"]));
  const usd = positiveAmount(pick(obj, ["purseUsd", "purse_usd"]));
  return {
    purse: explicit ?? usd,
    purseCurrency: explicit ? claimCurrency : "USD",
    claimCurrency,
    claimMin: positiveAmount(pick(obj, ["claimingPriceMin", "claiming_price_min"])),
    claimMax: positiveAmount(pick(obj, ["claimingPriceMax", "claiming_price_max"])),
    claimPrice: positiveAmount(pick(obj, ["claimingPrice", "claiming_price"])),
  };
}

function words(value: string): string[] {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

function raceText(raw: unknown): string {
  const obj = asRecord(raw);
  return [obj.name, obj.raceName, obj.race_name, obj.raceClass, obj.race_class, obj.type]
    .filter((part): part is string => typeof part === "string")
    .join(" ")
    .replace(/_/g, " ");
}

/** Maiden claiming, claiming, optional claiming, and the short class codes (MCL, CLM, OC, AOC…). */
export function isClaimingRace(raw: unknown): boolean {
  const text = raceText(raw);
  if (/\bclaim/i.test(text)) return true;
  return words(text).some((token) => /^(ocl|aoc|moc|soc|mcl|clm|oc|cl)\d*$/.test(token));
}

/** Stakes, maiden special weight, allowance, and handicap. A claiming word or code wins over these. */
export function isNonClaimingRace(raw: unknown): boolean {
  if (isClaimingRace(raw)) return false;
  const obj = asRecord(raw);
  if (obj.stakes === true) return true;
  const text = raceText(raw);
  if (/\b(stakes|graded|handicap|allowance|maiden special weight|trial)\b/i.test(text)) return true;
  return words(text).some((token) => /^(msw|stk|alw|hcp|bm\d*)$/.test(token));
}

function boundsLabel(min: number | null, max: number | null, price: number | null, currency: string): string | null {
  if (min && max && min !== max) {
    const [low, high] = min < max ? [min, max] : [max, min];
    return `${formatRaceAmount(low, currency)}\u2013${formatRaceAmount(high, currency)}`;
  }
  const single = (min && max ? min : null) ?? price ?? min ?? max;
  return single ? formatRaceAmount(single, currency) : null;
}

export interface RaceMoneyView {
  purse: string | null;
  claim: string | null;
  currency: string;
}

/** What to print. Claiming stays off a stakes, allowance, or maiden-special-weight race. */
export function raceMoneyView(raw: unknown): RaceMoneyView {
  const money = readRaceMoney(raw);
  return {
    purse: money.purse === null ? null : formatRaceAmount(money.purse, money.purseCurrency),
    claim: isNonClaimingRace(raw) ? null : boundsLabel(money.claimMin, money.claimMax, money.claimPrice, money.claimCurrency),
    currency: money.claimCurrency,
  };
}

/** A runner's own claiming price, when the API sent one. Ignores the weight `claim`. */
export function runnerClaimText(raw: unknown, currency = "USD"): string | null {
  const obj = asRecord(raw);
  return boundsLabel(
    positiveAmount(pick(obj, ["claimingPriceMin", "claiming_price_min"])),
    positiveAmount(pick(obj, ["claimingPriceMax", "claiming_price_max"])),
    positiveAmount(pick(obj, ["claimingPrice", "claiming_price"])),
    currency,
  );
}

/** The placing's own price, or the same runner on the form card. */
export function claimRunner<T extends { number: number | null; name: string | null }>(
  runners: T[],
  row: { number: number | null; name: string | null },
  currency: string,
): unknown {
  if (runnerClaimText(row, currency)) return row;
  return (
    runners.find((runner) => runner.number !== null && runner.number === row.number) ??
    runners.find((runner) => runner.name && row.name && runner.name === row.name) ??
    row
  );
}
