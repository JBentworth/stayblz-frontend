const LABELS: Record<string, string> = {
  formfav: "Stayblz Racing Data",
  form_fav: "Stayblz Racing Data",
  sporting_life: "Sporting Life",
  sportinglife: "Sporting Life",
  equibase: "Equibase",
  stayblz: "Stayblz",
  gemini_web: "Public web",
};

/** Turn stored source keys such as formfav into names a person can read. */
export function friendlySourceName(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (LABELS[key]) return LABELS[key];
  return raw
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

export function friendlySourceList(values: readonly string[] | null | undefined): string {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const value of values ?? []) {
    const label = friendlySourceName(value);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels.join(", ");
}
