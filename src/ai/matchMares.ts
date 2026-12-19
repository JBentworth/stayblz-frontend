export type MatchMare = {
  id: string;
  name: string;
  sire: string;
  damSire: string;
  breed: string;
};

export function isPlaceholderMare(name: string): boolean {
  return name.trim().toLowerCase() === "pending";
}

export function isMareSex(sex: string): boolean {
  const value = sex.trim().toLowerCase();
  return value === "mare" || value === "filly" || value === "female" || value === "broodmare";
}

/** Drop placeholder names and keep one row per id or mare name. */
export function cleanMatchMares(rows: MatchMare[]): MatchMare[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  const out: MatchMare[] = [];
  for (const row of rows) {
    const name = row.name.trim();
    if (!name || isPlaceholderMare(name)) continue;
    const id = row.id.trim();
    const key = name.toLowerCase();
    if (id && ids.has(id)) continue;
    if (names.has(key)) continue;
    if (id) ids.add(id);
    names.add(key);
    out.push({ ...row, name });
  }
  return out;
}
