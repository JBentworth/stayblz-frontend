import { fmtDateTime, zoneAbbr } from "../appTime";

/** ISO timestamps become Mountain Time. Other post-time text stays as written. */
export function formatConnectionPost(value: string): string {
  const text = value.trim();
  if (!text) return "";
  if (!/^\d{4}-\d{2}-\d{2}T/.test(text)) return text;
  const at = Date.parse(text);
  if (!Number.isFinite(at)) return text;
  const stamp = fmtDateTime(at);
  const zone = zoneAbbr(at);
  return stamp ? `${stamp} ${zone}` : text;
}
