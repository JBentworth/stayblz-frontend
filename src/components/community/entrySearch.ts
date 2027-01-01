import { horseSharePagePath, isHorseShareId } from "../../share/horseShareId";
import { formatHorsePedigree } from "../../horses/horsePedigree";

export type EntryCode = "gallops" | "harness";
export type EntryHit = {
  id: string;
  name: string;
  code: EntryCode;
  when: "future" | "past";
  subtitle: string;
  lastLine: string;
  pedigree: string;
  badge: string;
  to: string;
  trainer: string;
  followName: string;
  sire: string;
  dam: string;
  damSire: string;
  raceDate: string;
};

export type EntrySearchPage = {
  hits: EntryHit[];
  total: number;
  hasMore: boolean;
  latestDate: string;
};

function formfavShareId(input: { code: EntryCode; name: string; trainer: string; sire: string; dam: string }): string {
  const payload = {
    code: input.code,
    name: input.name.trim().slice(0, 80),
    breed: "",
    trainer: input.trainer.trim().slice(0, 80),
    sire: input.sire.trim().slice(0, 80),
    dam: input.dam.trim().slice(0, 80),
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isoDay(value: unknown): string {
  const raw = typeof value === "string" ? value.trim().slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
}

function whole(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isInteger(n) ? n : null;
}

function dayParts(iso: string) {
  const date = new Date(`${iso}T12:00:00Z`);
  return { weekday: DAYS[date.getUTCDay()], month: MONTHS[date.getUTCMonth()], day: date.getUTCDate(), year: date.getUTCFullYear() };
}

function entryWhen(value: unknown, raceDate: string, hasNext: boolean, hasLast: boolean): "future" | "past" {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "future" || raw === "upcoming" || raw === "entry" || raw === "entered") return "future";
  if (raw === "past" || raw === "result" || raw === "ran") return "past";
  if (hasNext) return "future";
  if (hasLast) return "past";
  const today = new Date().toISOString().slice(0, 10);
  return raceDate && raceDate >= today ? "future" : "past";
}

/** Future: Oaklawn Park · Sat Dec 26 · Race 7 · Post 7. Past: Oaklawn Park · Dec 26, 2026. Status sits on the badge. */
export function entrySubtitle(hit: {
  when: "future" | "past";
  track: string;
  raceDate: string;
  raceNumber: number | null;
  postPosition?: number | null;
}): string {
  const track = trackLabel(hit.track);
  const parts = hit.raceDate ? dayParts(hit.raceDate) : null;
  if (hit.when === "future") {
    const day = parts ? `${parts.weekday} ${parts.month} ${parts.day}` : "";
    const race = hit.raceNumber != null && hit.raceNumber > 0 ? `Race ${hit.raceNumber}` : "";
    const post = hit.postPosition != null && hit.postPosition > 0 ? `Post ${hit.postPosition}` : "";
    return [track, day, race, post].filter(Boolean).join(" · ");
  }
  const day = parts ? `${parts.month} ${parts.day}, ${parts.year}` : "";
  return [track, day].filter(Boolean).join(" · ");
}

function trackLabel(track: string): string {
  const raw = track.trim();
  if (!raw || /\s/.test(raw) || !raw.includes("-")) return raw;
  return raw
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
}

/** Same horse when one listing adds a country suffix such as (KY). */
export function horseNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s*\([a-z]{2,3}\)\s*$/i, "");
}

export function entryPedigree(sire: string, dam: string, damSire = ""): string {
  return formatHorsePedigree({ sire, dam, damSire });
}

function inAppPath(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || /^https?:/i.test(raw) || raw.startsWith("//")) return "";
  return raw.startsWith("/") ? raw : "";
}

function horseShareId(path: string): string {
  const raw = path.split("?")[0] ?? "";
  if (!raw.startsWith("/h/")) return "";
  try {
    return decodeURIComponent(raw.slice(3));
  } catch {
    return raw.slice(3);
  }
}

function usableProfilePath(value: unknown): string {
  const path = inAppPath(value);
  if (path.startsWith("/racing/horses/") || path.startsWith("/community/horses/")) return path;
  const id = horseShareId(path);
  return id && isHorseShareId(id) ? horseSharePagePath(id) : "";
}

function horsePagePath(row: Record<string, unknown>, name: string, code: EntryCode, trainer: string, sire: string, dam: string): string {
  const fromApi = usableProfilePath(row.profilePath) || usableProfilePath(row.link);
  if (fromApi) return fromApi;
  const key = text(row.horseKey);
  if (key.startsWith("ff_") || key.startsWith("mn_")) return horseSharePagePath(key) || `/h/${encodeURIComponent(key)}`;
  if (name) return `/h/${formfavShareId({ code, name, trainer, sire, dam })}`;
  const track = text(row.track);
  const date = isoDay(row.raceDate ?? row.race_date);
  const race = whole(row.raceNumber ?? row.race_number);
  if (track && date && race != null && race > 0) {
    return `/stayblz-data?date=${encodeURIComponent(date)}&track=${encodeURIComponent(track)}&race=${race}`;
  }
  return "";
}

function readEntryRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body.filter((row) => row && typeof row === "object") as Record<string, unknown>[];
  if (!body || typeof body !== "object") return [];
  const root = body as Record<string, unknown>;
  const list = root.results ?? root.entries ?? root.horses ?? root.items;
  return Array.isArray(list) ? (list.filter((row) => row && typeof row === "object") as Record<string, unknown>[]) : [];
}

function raceFields(row: Record<string, unknown>) {
  const next = asRecord(row.nextEntry) ?? asRecord(row.next_entry);
  const last = asRecord(row.lastRace) ?? asRecord(row.last_race) ?? asRecord(row.lastStart);
  const source = next ?? last ?? row;
  return {
    next,
    last,
    track: text(row.track) || text(source.track) || text(source.slug),
    raceDate: isoDay(row.raceDate ?? row.race_date ?? row.date ?? source.raceDate ?? source.race_date ?? source.date),
    raceNumber: whole(row.raceNumber ?? row.race_number ?? row.race ?? source.raceNumber ?? source.race_number ?? source.race),
    postPosition: whole(row.postPosition ?? row.post_position ?? source.postPosition ?? source.post_position ?? source.post),
    trainer: text(row.trainer) || text(source.trainer),
  };
}

/** One row per horse. Future entries stay ahead of past results. No date window is applied here. */
export function entryHitsFromBody(body: unknown): EntryHit[] {
  return entryPageFromBody(body).hits;
}

export function entryPageFromBody(body: unknown): EntrySearchPage {
  const root = asRecord(body);
  const parsed = readEntryRows(body)
    .map((row, index) => {
      const name = text(row.horseName ?? row.horse_name ?? row.name);
      const race = raceFields(row);
      const code: EntryCode = row.code === "harness" ? "harness" : "gallops";
      const sire = text(row.sire);
      const dam = text(row.dam);
      const damSire = text(row.damSire ?? row.dam_sire ?? row.broodmareSire ?? row.damsire);
      const when = entryWhen(row.when, race.raceDate, Boolean(race.next), Boolean(race.last) && !race.next);
      const to = horsePagePath(row, name, code, race.trainer, sire, dam);
      const next = race.next;
      const last = race.last;
      const nextDate = isoDay(next?.raceDate ?? next?.race_date ?? next?.date) || (when === "future" ? race.raceDate : "");
      const nextTrack = text(next?.track) || text(next?.slug) || (when === "future" ? race.track : "");
      const nextRace = whole(next?.raceNumber ?? next?.race_number ?? next?.race) ?? (when === "future" ? race.raceNumber : null);
      const nextPost = whole(next?.postPosition ?? next?.post_position ?? next?.post) ?? (when === "future" ? race.postPosition : null);
      const lastDate = isoDay(last?.raceDate ?? last?.race_date ?? last?.date);
      const lastTrack = text(last?.track) || text(last?.slug);
      const finish = whole(last?.finishPosition ?? last?.finish_position ?? last?.finish);
      const subtitle = next || when === "future"
        ? entrySubtitle({ when: "future", track: nextTrack || race.track, raceDate: nextDate || race.raceDate, raceNumber: nextRace, postPosition: nextPost })
        : entrySubtitle({ when: "past", track: race.track, raceDate: race.raceDate, raceNumber: race.raceNumber });
      const lastLine = lastDate || lastTrack
        ? [entrySubtitle({ when: "past", track: lastTrack, raceDate: lastDate, raceNumber: null }), finish != null && finish > 0 ? `Finished ${ordinal(finish)}` : ""]
            .filter(Boolean)
            .join(" · ")
        : "";
      const follow = asRecord(row.follow);
      const followName = text(follow?.formfavName) || text(follow?.formfav_name) || name;
      return {
        id: `${name.toLowerCase()}|${race.raceDate}|${race.track}|${race.raceNumber ?? index}`,
        name,
        code,
        when,
        subtitle,
        lastLine: lastLine ? `Last ran ${lastLine}` : "",
        pedigree: entryPedigree(sire, dam, damSire),
        badge: when === "future" ? "Entered" : "Last ran",
        to,
        trainer: race.trainer,
        followName,
        sire,
        dam,
        damSire,
        raceDate: nextDate || race.raceDate,
      };
    })
    .filter((row) => row.name && row.to);
  parsed.sort((a, b) => Number(b.when === "future") - Number(a.when === "future") || b.raceDate.localeCompare(a.raceDate));
  const seen = new Set<string>();
  const hits: EntryHit[] = [];
  for (const row of parsed) {
    const key = row.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(row);
  }
  const totalRaw = whole(root?.total);
  const total = totalRaw != null && totalRaw >= 0 ? totalRaw : hits.length;
  const hasMore = root?.hasMore === true || root?.has_more === true || (totalRaw != null && totalRaw > hits.length);
  const latestDate = hits.reduce((latest, hit) => (hit.raceDate > latest ? hit.raceDate : latest), "");
  return { hits, total, hasMore, latestDate };
}

/** Keep every upcoming-entry row. Older race-horse rows for the same horse are hidden by the caller. */
export function dedupeEntryHits(hits: EntryHit[], takenNames: string[]): EntryHit[] {
  const taken = new Set(takenNames.map(horseNameKey).filter(Boolean));
  return hits.filter((hit) => !taken.has(horseNameKey(hit.name)));
}

export function hideRowsCoveredByEntries<T extends { name: string }>(rows: T[], entries: EntryHit[]): T[] {
  const covered = new Set(entries.map((hit) => horseNameKey(hit.name)).filter(Boolean));
  return rows.filter((row) => !covered.has(horseNameKey(row.name)));
}
