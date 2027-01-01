const ROMAN = /^(?:ii|iii|iv|vi{1,3}|ix|xi{1,3})$/i;
const SUFFIX = /^(jr|sr)\.?$/i;

/** Keep generational suffixes as III / II / Jr, even when a source sent Iii or Ii. */
export function formatPersonName(value: string | null | undefined): string {
  const raw = (value ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  return raw
    .split(" ")
    .map((word) => {
      const bare = word.replace(/\./g, "");
      if (ROMAN.test(bare)) return bare.toUpperCase();
      if (SUFFIX.test(word)) {
        const stem = bare.slice(0, 2);
        const titled = stem.charAt(0).toUpperCase() + stem.slice(1).toLowerCase();
        return word.endsWith(".") ? `${titled}.` : titled;
      }
      return word;
    })
    .join(" ");
}
