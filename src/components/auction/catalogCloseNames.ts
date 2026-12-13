/** A typed name with accents and punctuation folded away. */
export function catalogNameKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(value: string): Set<string> {
  const padded = `  ${value}  `;
  const grams = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) grams.add(padded.slice(i, i + 3));
  return grams;
}

function trigramScore(left: string, right: string): number {
  const a = trigrams(left);
  const b = trigrams(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

function wordsOf(value: string): string[] {
  return value.split(" ").filter((word) => word.length >= 4);
}

/** True when the suggestion shares a real word, or reads as the same name. */
export function nameResembles(suggestion: string, fields: string[]): boolean {
  const candidate = catalogNameKey(suggestion);
  if (candidate.length < 4) return false;
  const candidateWords = wordsOf(candidate);
  for (const field of fields) {
    const key = catalogNameKey(field);
    if (key.length < 4) continue;
    if (key === candidate || key.includes(candidate) || candidate.includes(key)) return true;
    const words = wordsOf(key);
    if (candidateWords.some((word) => words.includes(word))) return true;
    if (words.some((word) => word.length >= 5 && candidateWords.some((other) => other.startsWith(word) || word.startsWith(other)))) return true;
    if (trigramScore(candidate, key) >= 0.55) return true;
  }
  return false;
}

/** Drop names that do not resemble the horse, sire, or dam. An empty list hides the block. */
export function closeCatalogNames(suggestions: string[], fields: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const item of suggestions) {
    const clean = item.trim();
    const key = catalogNameKey(clean);
    if (!clean || seen.has(key) || !nameResembles(clean, fields)) continue;
    seen.add(key);
    kept.push(clean);
    if (kept.length === 2) break;
  }
  return kept;
}
