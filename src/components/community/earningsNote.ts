/**
 * An owner note of career money ("Life Time Earnings", "Lifetime Earnings 2024"), not a race.
 * Spaces and a trailing colon or year do not make it a race. A stakes name that merely contains
 * the word is still a race.
 */
const EARNINGS_TITLE = /^(?:life[\s-]*time|career|total|overall)\s*earnings$|^earnings$/i;

export function isEarningsNote(raceName: unknown): boolean {
  if (typeof raceName !== "string") return false;
  const title = raceName
    .trim()
    .replace(/[:.]+$/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+\d{4}$/g, "")
    .trim();
  return EARNINGS_TITLE.test(title);
}
