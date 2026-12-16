/** North American saddle-cloth numbers, 1–20. Coupled entries (1A, 1X) keep the base number. */
export function towelNumber(program: string | number | null | undefined): number | null {
  if (program === null || program === undefined) return null;
  const raw = String(program).trim();
  const match = /^(\d{1,2})(?!\d)/.exec(raw);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= 20 ? n : null;
}

export function towelLabel(program: string | number | null | undefined): string {
  if (program === null || program === undefined) return "—";
  const raw = String(program).trim();
  return raw || "—";
}
