/**
 * One rounding rule for "earnings / sale vs. claiming tag" multiples on Claim Game cards.
 * Half-up to one decimal (11.35 -> 11.4x), dropping a trailing ".0" (9.0 -> 9x).
 * `Number.prototype.toFixed(1)` rounds the binary value instead (11.35 -> "11.3"), which made
 * the Claim Value badge disagree with summary prose by 0.1x.
 */
export function roundTagMultiple(multiple: number): number {
  return Math.round(multiple * 10) / 10;
}

export function formatTagMultiple(multiple: number): string {
  const rounded = roundTagMultiple(multiple);
  return `${rounded.toFixed(1).replace(/\.0$/, "")}x`;
}
