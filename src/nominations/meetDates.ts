/** A derived meet window from GET /api/nominations/track-meets. Estimates are not stored in the seed. */
export type DayBand = "early" | "mid" | "late";

export type MeetWindow =
  | { estimated: false; start_date: string; end_date: string; label?: string; source_url?: string }
  | {
      estimated: true;
      basis_years: number[];
      start_band: DayBand;
      start_month: number;
      end_band: DayBand;
      end_month: number;
    };

export type MeetView = { kind: "confirmed" | "estimated" | "unknown"; title: string; note: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function written(iso: string, withYear: boolean) {
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS[month - 1] ?? "";
  return withYear ? `${name} ${day}, ${year}` : `${name} ${day}`;
}

function confirmedSpan(start: string, end: string) {
  if (!DAY.test(start) || !DAY.test(end)) return "";
  if (start.slice(0, 4) === end.slice(0, 4)) return `${written(start, false)} – ${written(end, false)}, ${end.slice(0, 4)}`;
  return `${written(start, true)} – ${written(end, true)}`;
}

function basisLine(years: number[]) {
  const sorted = [...years].filter((year) => Number.isInteger(year)).sort((a, b) => a - b);
  if (!sorted.length) return "";
  if (sorted.length === 1) return `Based on ${sorted[0]} meets`;
  const consecutive = sorted.every((year, index) => index === 0 || year === sorted[index - 1] + 1);
  const listed = consecutive ? `${sorted[0]}–${sorted[sorted.length - 1]}` : sorted.join(", ");
  return `Based on ${listed} meets`;
}

function bandPhrase(band: DayBand, month: number) {
  const name = MONTHS[month - 1];
  return name ? `${band} ${name}` : "";
}

/** Solid confirmed copy, a dashed estimate, or the not-announced line. */
export function formatMeet(window: MeetWindow | null | undefined): MeetView {
  if (!window) return { kind: "unknown", title: "2027 dates not announced yet", note: "" };
  if (!window.estimated) {
    const span = confirmedSpan(window.start_date, window.end_date);
    return span
      ? { kind: "confirmed", title: `Live racing ${span}`, note: "" }
      : { kind: "unknown", title: "2027 dates not announced yet", note: "" };
  }
  const start = bandPhrase(window.start_band, window.start_month);
  const end = bandPhrase(window.end_band, window.end_month);
  if (!start || !end) return { kind: "unknown", title: "2027 dates not announced yet", note: "" };
  return {
    kind: "estimated",
    title: `Estimated ${start} – ${end} 2027`,
    note: basisLine(window.basis_years),
  };
}
