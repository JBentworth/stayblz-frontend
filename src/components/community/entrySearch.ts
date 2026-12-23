export type EntryCode = "gallops" | "harness";
export type EntryHit = {
  id: string;
  name: string;
  code: EntryCode;
  when: "future" | "past";
  subtitle: string;
  to: string;
  trainer: string;
};

function shareId(code: EntryCode, name: string, trainer: string): string {
  const payload = {
    code,
    name: name.trim().slice(0, 80),
    breed: "",
    trainer: trainer.trim().slice(0, 80),
    sire: "",
    dam: "",
    damSire: "",
    starts: null,
    wins: null,
    places: null,
    log: null,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  const encoded = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `ff_${encoded}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isoDay(value: unknown): string {
  const raw = typeof value === "string" ? value.trim().slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
}

function dayParts(iso: string) {
  const date = new Date(`${iso}T12:00:00Z`);
  return { weekday: DAYS[date.getUTCDay()], month: MONTHS[date.getUTCMonth()], day: date.getUTCDate(), year: date.getUTCFullYear() };
}

function entryWhen(value: unknown, raceDate: string): "future" | "past" {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "future" || raw === "upcoming" || raw === "entry" || raw === "entered") return "future";
  if (raw === "past" || raw === "result" || raw === "ran") return "past";
  const today = new Date().toISOString().slice(0, 10);
  return raceDate && raceDate >= today ? "future" : "past";
}

/** Future: Entered Oaklawn Park · Sat Dec 26 · R7. Past: Last ran Oaklawn Park · Dec 26, 2026. */
export function entrySubtitle(hit: { when: "future" | "past"; track: string; raceDate: string; raceNumber: number | null }): string {
  const track = hit.track.trim();
  if (!hit.raceDate) return track;
  const parts = dayParts(hit.raceDate);
  if (hit.when === "future") {
    const race = hit.raceNumber != null ? `R${hit.raceNumber}` : "";
    return [`Entered ${track}`.trim(), `${parts.weekday} ${parts.month} ${parts.day}`, race].filter(Boolean).join(" · ");
  }
  return [`Last ran ${track}`.trim(), `${parts.month} ${parts.day}, ${parts.year}`].filter(Boolean).join(" · ");
}

function inAppPath(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || /^https?:/i.test(raw) || raw.startsWith("//")) return "";
  return raw.startsWith("/") ? raw : "";
}

function horsePagePath(row: Record<string, unknown>, name: string, code: EntryCode, trainer: string): string {
  const link = inAppPath(row.link) || inAppPath(row.horseKey) || inAppPath(row.profilePath);
  if (link.startsWith("/h/") || link.startsWith("/racing/horses/") || link.startsWith("/community/horses/")) return link;
  const key = typeof row.horseKey === "string" ? row.horseKey.trim() : "";
  if (key.startsWith("ff_") || key.startsWith("mn_")) return `/h/${key}`;
  if (name) return `/h/${shareId(code, name, trainer)}`;
  const track = typeof row.track === "string" ? row.track.trim() : "";
  const date = isoDay(row.raceDate ?? row.race_date);
  const race = Number(row.raceNumber ?? row.race_number);
  if (track && date && Number.isInteger(race) && race > 0) {
    return `/stayblz-data?date=${encodeURIComponent(date)}&track=${encodeURIComponent(track)}&race=${race}`;
  }
  return "";
}

function readEntryRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
  if (!body || typeof body !== "object") return [];
  const root = body as Record<string, unknown>;
  const list = root.results ?? root.entries ?? root.horses ?? root.items;
  return Array.isArray(list) ? list.filter((row) => row && typeof row === "object") as Record<string, unknown>[] : [];
}

/** One row per horse. Future entries stay ahead of past results. No date window is applied here. */
export function entryHitsFromBody(body: unknown): EntryHit[] {
  const parsed = readEntryRows(body).map((row, index) => {
    const name = String(row.horseName ?? row.horse_name ?? row.name ?? "").trim();
    const track = String(row.track ?? "").trim();
    const raceDate = isoDay(row.raceDate ?? row.race_date ?? row.date);
    const raceNumberRaw = Number(row.raceNumber ?? row.race_number ?? row.race);
    const raceNumber = Number.isInteger(raceNumberRaw) ? raceNumberRaw : null;
    const code: EntryCode = row.code === "harness" ? "harness" : "gallops";
    const trainer = String(row.trainer ?? "").trim();
    const when = entryWhen(row.when, raceDate);
    const to = horsePagePath(row, name, code, trainer);
    return { id: `${name.toLowerCase()}|${raceDate}|${track}|${raceNumber ?? index}`, name, code, when, subtitle: entrySubtitle({ when, track, raceDate, raceNumber }), to, trainer, raceDate };
  }).filter((row) => row.name && row.to);
  parsed.sort((a, b) => Number(b.when === "future") - Number(a.when === "future") || b.raceDate.localeCompare(a.raceDate));
  const seen = new Set<string>();
  const hits: EntryHit[] = [];
  for (const row of parsed) {
    const key = row.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({ id: row.id, name: row.name, code: row.code, when: row.when, subtitle: row.subtitle, to: row.to, trainer: row.trainer });
  }
  return hits;
}

export function dedupeEntryHits(hits: EntryHit[], takenNames: string[]): EntryHit[] {
  const taken = new Set(takenNames.map((name) => name.trim().toLowerCase()).filter(Boolean));
  return hits.filter((hit) => !taken.has(hit.name.toLowerCase()));
}
