/** Names the old dropdown used as a stand-in instead of the stallion's real name. */
const PLACEHOLDER_STALLION_NAMES = new Set([
  "external stallion",
  "external or not listed",
  "external",
]);

export type StallionChoice = {
  id: string;
  name: string;
  farm: string;
  source: "stable" | "directory";
};

export function actualStallionName(value: string | null | undefined): string {
  const name = (value ?? "").trim();
  if (!name) return "";
  if (PLACEHOLDER_STALLION_NAMES.has(name.toLowerCase())) return "";
  return name;
}

export function stallionPayload(stallionId: string | null | undefined, stallionName: string | null | undefined) {
  return {
    stallionId: stallionId?.trim() || null,
    stallionName: actualStallionName(stallionName),
  };
}

export function namesMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function mergeStallionChoices(groups: StallionChoice[][]): StallionChoice[] {
  const seen = new Set<string>();
  const out: StallionChoice[] = [];
  for (const group of groups) {
    for (const item of group) {
      const id = item.id.trim();
      const name = actualStallionName(item.name);
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      out.push({ ...item, id, name, farm: item.farm.trim() });
    }
  }
  return out;
}

export function filterStallionChoices(query: string, items: StallionChoice[], limit = 8): StallionChoice[] {
  const q = query.trim().toLowerCase();
  const matched = q
    ? items.filter((item) => item.name.toLowerCase().includes(q) || item.farm.toLowerCase().includes(q))
    : items;
  return matched.slice(0, limit);
}

export function exactStallionMatch(name: string, items: StallionChoice[]): StallionChoice | null {
  const needle = actualStallionName(name);
  if (!needle) return null;
  const hits = items.filter((item) => namesMatch(item.name, needle));
  return hits.length === 1 ? hits[0] : null;
}

export function choiceFromCard(card: { id?: string; name?: string; farm?: string | null }, source: StallionChoice["source"]): StallionChoice | null {
  const id = (card.id ?? "").trim();
  const name = actualStallionName(card.name);
  if (!id || !name) return null;
  return { id, name, farm: (card.farm ?? "").trim(), source };
}
