/** Staff evidence confidence. 1 and 100 both mean a full match. */
export function evidenceConfidencePercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > 1) return Math.max(0, Math.min(100, Math.round(value)));
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

export function evidenceKindLabel(kind: string | undefined): string {
  const raw = (kind ?? "").trim();
  if (raw === "email" || raw === "confirmation_email") return "Confirmation email";
  if (raw === "certificate" || raw === "certificate_upload") return "Certificate upload";
  if (!raw) return "Evidence";
  return raw.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

export function evidenceSourceLabel(source: string): string {
  const raw = source.trim();
  if (!raw) return "";
  if (raw === "certificate_upload") return "Certificate upload";
  if (raw === "confirmation_email") return "Confirmation email";
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(raw)) {
    return raw.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
  }
  return raw;
}
