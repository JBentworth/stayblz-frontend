/**
 * Safe fields for a reproduction share preview. Crawlers may see these.
 * Mare name, barn notes, medical details, recipient names, contact info,
 * and amounts are never copied.
 */

export const REPRO_REPORT_TYPES = ["update", "pregnancy_report", "foaling_report", "mare_check"] as const;
export type ReproReportType = (typeof REPRO_REPORT_TYPES)[number];

export type ReproPreview = {
  barnName: string | null;
  reportType: ReproReportType | null;
};

const EMPTY: ReproPreview = { barnName: null, reportType: null };

const KIND_LABEL: Record<ReproReportType, string> = {
  update: "Barn update",
  pregnancy_report: "Pregnancy report",
  foaling_report: "Foaling report",
  mare_check: "Mare check",
};

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.slice(0, max);
}

function cleanReportType(value: unknown): ReproReportType | null {
  const text = cleanText(value, 40);
  if (!text) return null;
  return (REPRO_REPORT_TYPES as readonly string[]).includes(text) ? (text as ReproReportType) : null;
}

/** Reads a preview payload. Unknown keys, including mare and notes, are dropped. */
export function parseReproPreview(raw: unknown): ReproPreview {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const body = raw as Record<string, unknown>;
  const nested = body.preview && typeof body.preview === "object" ? (body.preview as Record<string, unknown>) : body;
  return {
    barnName: cleanText(nested.barnName ?? nested.stableName, 80),
    reportType: cleanReportType(nested.reportType),
  };
}

export function reproKindLabel(reportType: ReproReportType | null): string {
  return reportType ? KIND_LABEL[reportType] : "Reproduction update";
}
