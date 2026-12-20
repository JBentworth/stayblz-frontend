type TextItem = { str?: unknown; hasEOL?: unknown };

/** Join pdf.js text items into the catalog page the member is looking at. */
export function textFromPdfContent(content: { items?: unknown[] } | null | undefined): string {
  const items = Array.isArray(content?.items) ? content.items : [];
  const parts: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as TextItem;
    if (typeof row.str === "string" && row.str) parts.push(row.str);
    parts.push(row.hasEOL === true ? "\n" : " ");
  }
  return parts
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function catalogPageNumberFrom(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return String(Math.round(value));
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return /^\d{1,5}$/.test(trimmed) ? trimmed : "";
}
