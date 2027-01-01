type Loose = Record<string, unknown>;

function rec(value: unknown): Loose {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : {};
}

function text(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value.replace(/[$,]/g, "")))) {
    return Number(value.replace(/[$,]/g, ""));
  }
  return null;
}

function pick(row: Loose, keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key];
    if (value === undefined || value === null || value === "") continue;
    return value;
  }
  return undefined;
}

/** Chart margin from the aliases FormFav and the Results archive use. */
export function placingMargin(row: unknown): string | null {
  const item = rec(row);
  return text(pick(item, ["margin", "beatenMargin", "beaten_margin", "marginLengths", "margin_lengths", "btn"]));
}

/** Starting price as a decimal. A missing price stays null so the table can show —. */
export function placingStartingPrice(row: unknown): number | null {
  const item = rec(row);
  const direct = num(pick(item, ["startingPrice", "starting_price", "sp", "SP", "winOdds", "win_odds"]));
  if (direct != null) return direct;
  const odds = text(pick(item, ["odds", "startingPriceText", "starting_price_text"]));
  if (!odds) return null;
  const fraction = odds.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fraction) {
    const den = Number(fraction[2]);
    if (den) return Number(fraction[1]) / den + 1;
  }
  return num(odds);
}

export function activeRunnerCount(runners: unknown, fallback: number | null | undefined): number | null {
  if (!Array.isArray(runners) || !runners.length) return fallback ?? null;
  return runners.filter((row) => rec(row).scratched !== true).length;
}

export function normalizeRaceDetail<T extends { form?: { runners?: unknown; numberOfRunners?: number | null }; results?: { placings?: unknown[] } | null }>(
  detail: T,
): T {
  const form = detail.form;
  const results = detail.results;
  return {
    ...detail,
    form: form
      ? {
          ...form,
          numberOfRunners: activeRunnerCount(form.runners, form.numberOfRunners ?? null),
        }
      : form,
    results: results
      ? {
          ...results,
          placings: Array.isArray(results.placings)
            ? results.placings.map((row) => {
                const item = rec(row);
                return {
                  ...item,
                  margin: placingMargin(item),
                  startingPrice: placingStartingPrice(item),
                };
              })
            : results.placings,
        }
      : results,
  };
}
