/** Structured AI Race Briefing fields. Missing facts stay off the page. */

import { fmt, fmtDay, zoneAbbr } from "../appTime";

export const RACE_BRIEF_DISCLOSURE =
  "For entertainment and informational purposes only — not financial, legal, or wagering advice. Verify official track odds, scratches, and program changes before wagering.";

export type RaceOverview = {
  setup: string;
  angle: string;
  pace: string;
};

export type ProjectedContender = {
  place: string;
  program: string;
  horseName: string;
  role: string;
  why: string;
};

export type ConnectionStats = {
  trainer: string;
  jockey: string;
  trainerWinPct: string;
  trainerItmPct: string;
  jockeyWinPct: string;
  jockeyItmPct: string;
  comboNote: string;
  notes: string;
};

export type HorseHistory = {
  earnings: string;
  record: string;
  lastStarts: string;
  blackType: string;
  sales: string;
  classDrop: string;
  fitness: string;
  workouts: string;
};

export type Consideration = {
  name: string;
  applied: boolean;
  note: string;
};

export type BadgeDetail = {
  label: string;
  detail: string;
};

export type BriefSection = {
  label: string;
  body: string;
};

export type BloodstockFamily = {
  sireLine: string;
  studFee: string;
  salesData: string;
  blackTypeFamily: string;
  highEarningFamily: string;
  firstDamHistory: string;
  secondDamHistory: string;
};

export type BriefRunner = {
  program: string;
  horseName: string;
  sire: string;
  dam: string;
  damSire: string;
  jockey: string;
  trainer: string;
  age: string;
  sex: string;
  form: string;
  last20: string;
  weight: string;
  runningStyle: string;
  morningLine: string;
  formRead: string;
  history: HorseHistory;
  connections: ConnectionStats;
  bloodstock: BloodstockFamily | null;
  considerations: Consideration[];
  badgeDetails: BadgeDetail[];
};

export type BetStructure = {
  kind: string;
  ticket: string;
  rationale: string;
  riskLevel: string;
};

export type ModelTrackRecord = {
  gradedRaces: number;
  topPickWinPct: string;
  top3ItmPct: string;
};

export type StructuredRaceBriefing = {
  structured: boolean;
  overview: RaceOverview;
  projectedOrder: ProjectedContender[];
  runners: BriefRunner[];
  betStructures: BetStructure[];
  disclosure: string;
  trackRecord: ModelTrackRecord | null;
  postTimeLocal: string;
  extraSections: BriefSection[];
  valueAngles: string[];
  watchouts: string[];
  fallback: boolean;
  fallbackNote: string;
  factsOnly: boolean;
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const line = text(value);
    if (line) return line;
  }
  return "";
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/** Career records stay text. Objects and start lists never become [object Object]. */
export function recordText(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "[object Object]") return "";
    return trimmed;
  }
  if (Array.isArray(value)) return "";
  const row = record(value);
  if (!row) return "";
  const labeled = firstText(row.record, row.recordLine, row.recordText, row.record_text, row.text, row.label, row.value);
  if (labeled) return labeled;
  const starts = num(row.starts ?? row.totalStarts ?? row.startsCount);
  const wins = num(row.wins);
  const seconds = num(row.seconds ?? row.places);
  const thirds = num(row.thirds ?? row.shows);
  if (starts == null || wins == null) return "";
  const parts = [starts, wins];
  if (seconds != null) parts.push(seconds);
  if (thirds != null) parts.push(thirds);
  return parts.join("-");
}

function money(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  const line = text(value);
  if (!line) return "";
  if (/^\$/.test(line) || /[a-z]/i.test(line)) return line;
  const amount = Number(line.replace(/,/g, ""));
  if (Number.isFinite(amount)) return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return line;
}

/** Percent labels stay tabular. A 0–1 ratio becomes a percent; values already above 1 stay as given. */
export function percentLabel(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/%/.test(trimmed)) return trimmed.replace(/\s+/g, "");
    const parsed = Number(trimmed.replace(/,/g, ""));
    if (!Number.isFinite(parsed)) return "";
    return percentLabel(parsed);
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "";
  const pct = value > 0 && value < 1 ? value * 100 : value;
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)}%`;
}

function placeLabel(value: unknown, index: number): string {
  const raw = text(value);
  if (/^1(st)?$/i.test(raw) || raw === "1") return "1st";
  if (/^2(nd)?$/i.test(raw) || raw === "2") return "2nd";
  if (/^3(rd)?$/i.test(raw) || raw === "3") return "3rd";
  if (/^4(th)?$/i.test(raw) || raw === "4") return "4th";
  if (raw) return raw;
  return ["1st", "2nd", "3rd", "4th"][index] ?? `${index + 1}`;
}

/** Visible briefing copy: drop "on file" and show calendar dates as Dec 1, 2026. */
export function briefCopy(value: string): string {
  let line = value.trim();
  if (!line) return "";
  line = line.replace(/\b(?:are|is|was|were)\s+on file\b/gi, "");
  line = line.replace(/\bon file\b/gi, "");
  line = line.replace(/\s+([.,;:])/g, "$1").replace(/\s{2,}/g, " ").trim();
  line = line.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (iso) => fmtDay(iso) || iso);
  return line;
}

function finishOrdinal(value: string): string {
  const raw = value.trim();
  if (/^\d+(st|nd|rd|th)$/i.test(raw)) return raw.toLowerCase();
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return raw;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
}

function readableHistoryLine(value: string): string {
  return briefCopy(value)
    .replace(/\bfinish\s+(\d+)(st|nd|rd|th)?\b/gi, (_, finish: string) => `finished ${finishOrdinal(finish)}`)
    .replace(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}) (?!,)/g, "$1, ")
    .replace(/\b(race \d+) (?!,)(finished )/gi, "$1, $2")
    .replace(/([A-Za-z]) (finished )/g, "$1, $2");
}

function parseOverview(value: unknown): RaceOverview {
  if (typeof value === "string") return { setup: briefCopy(value), angle: "", pace: "" };
  const row = record(value);
  if (!row) return { setup: "", angle: "", pace: "" };
  return {
    setup: briefCopy(firstText(row.setup, row.raceSetup, row.summary, row.text, row.body, row.overview)),
    angle: briefCopy(firstText(row.keyAngle, row.angle, row.key, row.headline)),
    pace: briefCopy(firstText(row.pace, row.paceSetup, row.paceScenario, row.paceNote)),
  };
}

function parseContender(value: unknown, index: number): ProjectedContender | null {
  if (typeof value === "string" && value.trim()) {
    return { place: placeLabel("", index), program: "", horseName: value.trim(), role: "", why: "" };
  }
  const row = record(value);
  if (!row) return null;
  const horseName = firstText(row.horseName, row.horse, row.name);
  const why = firstText(row.why, row.reason, row.note, row.explanation, row.reasoning);
  if (!horseName && !why) return null;
  return {
    place: placeLabel(row.place ?? row.rank ?? row.finish ?? row.position ?? row.order, index),
    program: firstText(row.program, row.programNumber, row.postPosition, row.pp, row.number),
    horseName,
    role: firstText(row.role, row.rolePill, row.label, row.tag),
    why: briefCopy(why),
  };
}

function parseProjected(value: unknown): ProjectedContender[] {
  if (Array.isArray(value)) return value.map(parseContender).filter((row): row is ProjectedContender => row !== null);
  const row = record(value);
  if (!row) return [];
  const ordered = [row.first, row.second, row.third, row.fourth, row["1"], row["2"], row["3"], row["4"]];
  if (ordered.some(Boolean)) return ordered.map(parseContender).filter((item): item is ProjectedContender => item !== null);
  return list(row.contenders ?? row.order ?? row.horses).map(parseContender).filter((item): item is ProjectedContender => item !== null);
}

function connectionName(value: string): string {
  const name = value.trim();
  if (!name || /^(?:[a-d]\s+)?(?:rider|trainer)$/i.test(name) || /^(unknown|tba|tbd|n\/a|none|not on file\.?)$/i.test(name)) return "";
  return name;
}

function withoutPlaceholderConnections(value: string): string {
  return value
    .replace(/\b(?:Jockey|Driver)\s+(?:[A-D]\s+)?Rider\.?\s*/gi, "")
    .replace(/\bTrainer\s+(?:(?:[A-D]\s+)?Trainer|Unknown|TBA|TBD)\.?\s*/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function parseConnections(row: Record<string, unknown>): ConnectionStats {
  const nested = record(row.connections) ?? record(row.connectionStats) ?? {};
  return {
    trainer: connectionName(firstText(nested.trainer, row.trainer, row.trainerName)),
    jockey: connectionName(firstText(nested.jockey, nested.driver, row.jockey, row.driver, row.jockeyName)),
    trainerWinPct: percentLabel(nested.trainerWinPct ?? nested.trainer_win_pct ?? row.trainerWinPct ?? row.trainer_win_pct),
    trainerItmPct: percentLabel(nested.trainerItmPct ?? nested.trainer_itm_pct ?? row.trainerItmPct ?? row.trainer_itm_pct),
    jockeyWinPct: percentLabel(nested.jockeyWinPct ?? nested.jockey_win_pct ?? row.jockeyWinPct ?? row.jockey_win_pct),
    jockeyItmPct: percentLabel(nested.jockeyItmPct ?? nested.jockey_itm_pct ?? row.jockeyItmPct ?? row.jockey_itm_pct),
    comboNote: firstText(nested.comboNote, nested.combo, nested.trainerJockeyNote, row.comboNote),
    notes: firstText(nested.notes, nested.history, nested.connectionNotes, row.connectionNotes),
  };
}

function salesText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return money(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === "string") return item.trim();
        const row = record(item);
        if (!row) return "";
        return [firstText(row.sale, row.saleName, row.auction), firstText(row.year), money(row.price ?? row.salePrice ?? row.amount), firstText(row.buyer, row.note)]
          .filter(Boolean)
          .join(" · ");
      })
      .filter(Boolean)
      .join("; ");
  }
  const row = record(value);
  if (!row) return "";
  return firstText(row.note, row.summary, row.text, row.history) || salesText(row.sales ?? row.items);
}

function factValue(facts: unknown, pattern: RegExp): string {
  for (const item of list(facts)) {
    const row = record(item);
    if (!row) continue;
    const label = firstText(row.label, row.name);
    if (!pattern.test(label)) continue;
    const value = recordText(row.value) || firstText(row.value, row.text, row.note);
    if (value) return value;
  }
  return "";
}

function lastStartsText(value: unknown): string {
  if (typeof value === "string") return readableHistoryLine(value);
  return list(value)
    .map((item) => {
      if (typeof item === "string") return readableHistoryLine(item);
      const row = record(item);
      if (!row) return "";
      const date = fmtDay(firstText(row.raceDate, row.date)) || firstText(row.raceDate, row.date);
      const track = firstText(row.trackName, row.track);
      const race = row.raceNumber != null && String(row.raceNumber).trim() ? `race ${row.raceNumber}` : "";
      const finish = firstText(row.finish, row.finishPosition, row.position);
      const place = [track, race].filter(Boolean).join(" ");
      return [date, place, finish ? `finished ${finishOrdinal(finish)}` : "", firstText(row.distance)].filter(Boolean).join(", ");
    })
    .filter(Boolean)
    .join("; ");
}

function parseHistory(row: Record<string, unknown>): HorseHistory {
  const nested = record(row.history) ?? record(row.horseHistory) ?? record(row.claimHistory) ?? {};
  const stats = record(row.stats) ?? record(row.cardFacts) ?? {};
  const overall = record(stats.overall) ?? record(row.overall) ?? {};
  const recordLine =
    recordText(nested.record) ||
    recordText(nested.recordLine) ||
    recordText(row.record) ||
    recordText(row.recordLine) ||
    factValue(nested.facts, /record/i) ||
    recordText(overall) ||
    recordText({
      starts: nested.startsCount ?? row.startsCount ?? overall.starts,
      wins: nested.wins ?? row.wins ?? overall.wins,
      seconds: nested.seconds ?? row.seconds ?? nested.places ?? row.places ?? overall.places,
      thirds: nested.thirds ?? row.thirds ?? nested.shows ?? row.shows,
    });
  return {
    earnings: money(nested.earnings ?? nested.earningsUsd ?? nested.earningsLabel ?? row.earnings ?? row.earningsUsd ?? row.earningsLabel) || factValue(nested.facts, /earnings/i),
    record: recordLine,
    lastStarts: lastStartsText(nested.starts ?? nested.lastStarts ?? row.lastStarts) || readableHistoryLine(factValue(nested.facts, /last start|prior race/i)),
    blackType: firstText(nested.blackType, nested.stakes, nested.blackTypeNotes, nested.stakesNotes, row.blackType, row.stakes, row.blackTypeNotes) || factValue(nested.facts, /black type/i),
    sales: salesText(nested.sales ?? nested.salesHistory ?? nested.auction ?? nested.auctionHistory ?? row.sales ?? row.salesHistory ?? row.auctionHistory),
    classDrop: firstText(nested.classDrop, nested.class, row.classDrop, row.classNote),
    fitness: firstText(nested.fitness, nested.fitnessNote, row.fitness, row.fitnessNote),
    workouts: workoutText(nested.workouts ?? row.workouts),
  };
}

function workoutText(value: unknown): string {
  return list(value)
    .map((item) => {
      if (typeof item === "string") return readableHistoryLine(item);
      const row = record(item);
      if (!row) return "";
      const date = fmtDay(firstText(row.workDate, row.date)) || firstText(row.workDate, row.date);
      return [date, firstText(row.distance), firstText(row.time), firstText(row.note)].filter(Boolean).join(", ");
    })
    .filter(Boolean)
    .slice(0, 4)
    .join("; ");
}

/** Finish strings stay readable. A run-on of digits and X is split into single figures. */
export function formatFinishSequence(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  if (/[\s,·•|/]/.test(raw)) return raw.replace(/\s+/g, " ");
  if (/^[0-9xX]+$/.test(raw)) return raw.toUpperCase().split("").join(" · ");
  return raw;
}

/** Last 20 keeps the most recent twenty figures when the stored string is longer. */
export function formatLastTwenty(value: string): string {
  const formatted = formatFinishSequence(value);
  const parts = formatted.split(/\s*·\s*|\s+/).filter(Boolean);
  if (parts.length <= 20) return parts.length > 1 ? parts.join(" · ") : formatted;
  return parts.slice(-20).join(" · ");
}

const ZONE_OFFSET: Record<string, string> = {
  PST: "-08:00",
  PDT: "-07:00",
  MST: "-07:00",
  MDT: "-06:00",
  CST: "-06:00",
  CDT: "-05:00",
  EST: "-05:00",
  EDT: "-04:00",
};

function yearForWeekday(monthName: string, day: string, labeled: string): string {
  const weekday = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/i.exec(labeled.trim())?.[1];
  const months: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const month = months[monthName];
  if (month == null) return "";
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (const year of [2025, 2026, 2027, 2028]) {
    const at = new Date(Date.UTC(year, month, Number(day)));
    if (!weekday || names[at.getUTCDay()] === weekday) return String(year);
  }
  return "";
}

function mountainPostTime(value: string, storedRace: Record<string, unknown> | null): string {
  const iso = firstText(storedRace?.postTime, storedRace?.startTime);
  const instant = iso && Number.isFinite(Date.parse(iso)) ? new Date(iso) : null;
  const labeled = /^(.*?\d{1,2}:\d{2}\s*[AP]M)\s*([A-Z]{2,4})$/i.exec(value.trim());
  let at = instant;
  if (!at && labeled) {
    const zone = labeled[2].toUpperCase();
    if (zone === "MST" || zone === "MDT") return value;
    const offset = ZONE_OFFSET[zone];
    const parts = /([A-Z][a-z]{2})\s+(\d{1,2})(?:,\s*(\d{4}))?,\s*(\d{1,2}):(\d{2})\s*([AP]M)/i.exec(labeled[1]);
    if (offset && parts) {
      const months: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
      const month = months[parts[1]];
      const year = parts[3] || firstText(storedRace?.raceDate, storedRace?.date).slice(0, 4) || yearForWeekday(parts[1], parts[2], labeled[1]);
      let hour = Number(parts[4]) % 12;
      if (/pm/i.test(parts[6])) hour += 12;
      if (month && year) {
        const parsed = Date.parse(`${year}-${month}-${parts[2].padStart(2, "0")}T${String(hour).padStart(2, "0")}:${parts[5]}:00${offset}`);
        if (Number.isFinite(parsed)) at = new Date(parsed);
      }
    }
  }
  if (!at) return value;
  return `${fmt(at, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ${zoneAbbr(at)}`;
}

function styleLabel(value: unknown): string {
  const raw = firstText(value);
  if (!raw) return "";
  const mapped: Record<string, string> = { L: "Early speed", P: "On-pace presser", M: "Midfield", B: "Closer" };
  return mapped[raw.toUpperCase()] ?? raw;
}

function morningLineText(value: unknown): string {
  const raw = firstText(value);
  if (!raw) return "";
  return /^\d{1,3}-\d{1,2}$/.test(raw) ? raw.replace("-", "/") : raw;
}

function parseConsiderations(value: unknown): Consideration[] {
  return list(value)
    .map((item) => {
      const row = record(item);
      if (!row) return null;
      const name = firstText(row.name, row.label, row.title);
      const note = firstText(row.note, row.text, row.body, row.detail);
      if (!name && !note) return null;
      return { name: name || "Consideration", applied: row.applied !== false, note: briefCopy(note) };
    })
    .filter((row): row is Consideration => row !== null);
}

function parseBadges(value: unknown): BadgeDetail[] {
  return list(value)
    .map((item) => {
      if (typeof item === "string" && item.trim()) return { label: item.trim(), detail: "" };
      const row = record(item);
      if (!row) return null;
      const label = firstText(row.label, row.name, row.title);
      if (!label) return null;
      return { label, detail: briefCopy(firstText(row.detail, row.note, row.text)) };
    })
    .filter((row): row is BadgeDetail => row !== null);
}

function factText(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) return money(value) || String(value);
  if (typeof value === "string") {
    const line = value.trim();
    return /^not on file\.?$/i.test(line) ? "" : line;
  }
  if (Array.isArray(value)) return value.map(factText).filter(Boolean).join("; ");
  const row = record(value);
  if (!row) return "";
  const preferred = firstText(row.note, row.summary, row.text, row.history, row.production, row.record, row.label, row.body);
  if (preferred) return preferred;
  return Object.values(row).map(factText).filter(Boolean).join(" · ");
}

function parseBloodstock(row: Record<string, unknown>): BloodstockFamily | null {
  const nested = record(row.bloodstock) ?? record(row.bloodstockFamily) ?? record(row.breedingFamily);
  if (!nested) return null;
  const sireName = firstText(nested.sireName, nested.sire, nested.sire_name);
  const feeText = money(nested.sireStudFee ?? nested.sire_stud_fee ?? nested.studFee ?? nested.stud_fee) || firstText(nested.sireStudFee, nested.studFee);
  const fee = /^not on file\.?$/i.test(feeText) ? "" : feeText;
  const damName = firstText(nested.damName, nested.dam, nested.dam_name);
  const broodmareSire = firstText(nested.broodmareSire, nested.broodmare_sire, nested.damSire, nested.damsire);
  const bloodstock: BloodstockFamily = {
    studFee: fee,
    sireLine: [sireName, fee ? `Stud fee ${fee}` : "", damName ? `Dam ${damName}` : "", broodmareSire ? `Broodmare sire ${broodmareSire}` : ""]
      .filter(Boolean)
      .join(" · "),
    salesData: factText(nested.salesData ?? nested.sales_data ?? nested.sales ?? nested.salesHistory),
    blackTypeFamily: factText(nested.blackTypeFamily ?? nested.black_type_family ?? nested.blackType),
    highEarningFamily: factText(nested.highEarningFamily ?? nested.high_earning_family ?? nested.highEarners),
    firstDamHistory: factText(nested.firstDamHistory ?? nested.first_dam_history ?? nested.firstDam),
    secondDamHistory: factText(nested.secondDamHistory ?? nested.second_dam_history ?? nested.secondDam),
  };
  return hasBloodstock(bloodstock) ? bloodstock : null;
}

function fillBlank(current: string, stored: string): string {
  return current || stored;
}

function mergeStoredRunners(runners: BriefRunner[], storedRace: Record<string, unknown> | null): BriefRunner[] {
  const stored = list(storedRace?.runners)
    .map(parseRunner)
    .filter((row): row is BriefRunner => row !== null);
  if (!stored.length) return runners;
  const merged = [...runners];
  for (const row of stored) {
    const index = merged.findIndex((item) => item.horseName.toLowerCase() === row.horseName.toLowerCase());
    if (index < 0) {
      merged.push(row);
      continue;
    }
    const current = merged[index];
    merged[index] = {
      ...current,
      program: fillBlank(current.program, row.program),
      age: fillBlank(current.age, row.age),
      sex: fillBlank(current.sex, row.sex),
      sire: fillBlank(current.sire, row.sire),
      dam: fillBlank(current.dam, row.dam),
      damSire: fillBlank(current.damSire, row.damSire),
      jockey: fillBlank(current.jockey, row.jockey),
      trainer: fillBlank(current.trainer, row.trainer),
      form: fillBlank(current.form, row.form),
      last20: fillBlank(current.last20, row.last20),
      weight: fillBlank(current.weight, row.weight),
      runningStyle: fillBlank(current.runningStyle, row.runningStyle),
      morningLine: fillBlank(current.morningLine, row.morningLine),
      history: {
        earnings: fillBlank(current.history.earnings, row.history.earnings),
        record: fillBlank(current.history.record, row.history.record),
        lastStarts: fillBlank(current.history.lastStarts, row.history.lastStarts),
        blackType: fillBlank(current.history.blackType, row.history.blackType),
        sales: fillBlank(current.history.sales, row.history.sales),
        classDrop: fillBlank(current.history.classDrop, row.history.classDrop),
        fitness: fillBlank(current.history.fitness, row.history.fitness),
        workouts: fillBlank(current.history.workouts, row.history.workouts),
      },
    };
  }
  return merged;
}

function parseRunner(value: unknown): BriefRunner | null {
  const row = record(value);
  if (!row) return null;
  const horseName = firstText(row.horseName, row.horse, row.name);
  if (!horseName) return null;
  const connections = parseConnections(row);
  const form = firstText(row.form);
  const brief = firstText(row.brief, row.formRead, row.note, row.read, row.analysis, row.summary);
  const cardFacts = record(row.cardFacts) ?? record(row.speedMap);
  const speedIndex = num(cardFacts?.earlySpeedIndex ?? row.earlySpeedIndex ?? row.early_speed_index);
  const classRating = num(cardFacts?.currentRating ?? row.currentRating ?? row.current_rating);
  const considerations = parseConsiderations(row.considerations);
  if (speedIndex != null && !considerations.some((item) => /speed/i.test(item.name))) {
    considerations.push({ name: "Speed", applied: true, note: `Early speed index is ${speedIndex}` });
  }
  if (classRating != null && !considerations.some((item) => /^class$/i.test(item.name))) {
    considerations.push({ name: "Class", applied: true, note: `Current class rating is ${classRating}` });
  }
  return {
    program: firstText(row.program, row.programNumber, row.postPosition, row.pp, row.number),
    horseName,
    age: firstText(row.age),
    sex: firstText(row.sex),
    sire: firstText(row.sire, row.sireName),
    dam: firstText(row.dam, row.damName),
    damSire: firstText(row.damSire, row.damsire, row.broodmareSire),
    jockey: connections.jockey,
    trainer: connections.trainer,
    form: formatFinishSequence(form),
    last20: formatLastTwenty(firstText(row.last20, row.last20Starts, row.last_20)),
    weight: firstText(row.weight, row.weightLbs, row.weight_lbs),
    runningStyle: styleLabel(row.runningStyle ?? row.running_style ?? record(row.speedMap)?.runningStyle),
    morningLine: morningLineText(row.morningLine ?? row.mlOdds ?? row.ml_odds ?? row.morning_line),
    formRead: withoutPlaceholderConnections(briefCopy(brief && brief !== form ? brief : brief || "")),
    history: parseHistory(row),
    connections,
    bloodstock: parseBloodstock(row),
    considerations,
    badgeDetails: parseBadges(row.badgeDetails ?? row.badges ?? row.decorators),
  };
}

function betKind(value: unknown, fallback: string): string {
  const raw = text(value) || fallback;
  if (/win|place/i.test(raw) && !/exacta|trifecta|super/i.test(raw)) return "Win / Place";
  if (/exacta/i.test(raw)) return "Exacta";
  if (/tri|super|exotic/i.test(raw)) return "Trifecta / Exotics";
  return raw;
}

function riskLabel(value: unknown): string {
  const raw = firstText(value);
  if (!raw) return "";
  if (/^low/i.test(raw)) return "Lower risk";
  if (/^mod/i.test(raw)) return "Moderate risk";
  if (/^high/i.test(raw)) return "Higher risk";
  return /risk$/i.test(raw) ? raw : `${raw} risk`;
}

function parseBet(value: unknown, fallbackKind: string): BetStructure | null {
  if (typeof value === "string" && value.trim()) return { kind: betKind("", fallbackKind), ticket: value.trim(), rationale: "", riskLevel: "" };
  const row = record(value);
  if (!row) return null;
  const ticket = firstText(row.ticket, row.bet, row.structure, row.play, row.suggestion);
  const rationale = firstText(row.rationale, row.why, row.reason, row.note, row.explanation);
  if (!ticket && !rationale) return null;
  return {
    kind: betKind(row.kind ?? row.type ?? row.label ?? row.name, fallbackKind),
    ticket,
    rationale: briefCopy(rationale),
    riskLevel: riskLabel(row.riskLevel ?? row.risk ?? row.risk_level),
  };
}

function parseBets(value: unknown): BetStructure[] {
  if (Array.isArray(value)) return value.map((row) => parseBet(row, "Suggested bet")).filter((row): row is BetStructure => row !== null);
  const row = record(value);
  if (!row) return [];
  const named: [string, unknown][] = [
    ["Win / Place", row.winPlace ?? row.win_place ?? row.win ?? row.place],
    ["Exacta", row.exacta],
    ["Trifecta / Exotics", row.trifecta ?? row.exotics ?? row.trifectaExotics ?? row.superfecta],
  ];
  const fromKeys = named.map(([kind, item]) => parseBet(item, kind)).filter((item): item is BetStructure => item !== null);
  if (fromKeys.length) return fromKeys;
  return list(row.bets ?? row.tickets ?? row.items).map((item) => parseBet(item, "Suggested bet")).filter((item): item is BetStructure => item !== null);
}

function parseTrackRecord(value: unknown): ModelTrackRecord | null {
  const row = record(value);
  if (!row) return null;
  const graded = Number(row.gradedRaces ?? row.graded_races ?? row.racesGraded ?? row.sampleSize ?? row.races);
  if (!Number.isFinite(graded) || graded <= 0) return null;
  return {
    gradedRaces: Math.round(graded),
    topPickWinPct: percentLabel(row.topPickWinPct ?? row.top_pick_win_pct ?? row.winPct ?? row.topPickWin),
    top3ItmPct: percentLabel(row.top3ItmPct ?? row.top3_itm_pct ?? row.itmPct ?? row.topThreeItmPct ?? row.top3Itm),
  };
}

export function hasHistory(history: HorseHistory): boolean {
  return Boolean(history.earnings || history.record || history.lastStarts || history.blackType || history.sales || history.classDrop || history.fitness || history.workouts);
}

const SHOWN_SECTION = /^(race overview|pace setup|projected order|runners|value angles|bet structures|watchouts|disclosure|model track record)$/i;

function briefList(value: unknown): string[] {
  if (typeof value === "string" && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const item of value) {
    const row = record(item);
    const line = (typeof item === "string" ? item : firstText(row?.text, row?.note, row?.body, row?.angle, row?.why)).trim();
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

function sectionLines(sections: BriefSection[], label: RegExp): string[] {
  const hit = sections.find((section) => label.test(section.label));
  if (!hit?.body) return [];
  return hit.body.split(/\n+/).map((line) => line.replace(/^[-*]\s*/, "").trim()).filter(Boolean);
}

function sectionBody(value: unknown): string {
  if (typeof value === "string") return value.trim();
  return list(value).map((item) => firstText(item) || factText(item)).filter(Boolean).join("\n");
}

function parseExtraSections(obj: Record<string, unknown>, overview: RaceOverview): BriefSection[] {
  const sections: BriefSection[] = [];
  const push = (label: string, body: string) => {
    if (!label || !body) return;
    if (sections.some((row) => row.label.toLowerCase() === label.toLowerCase())) return;
    sections.push({ label, body });
  };
  for (const item of list(obj.sections ?? obj.blocks)) {
    const row = record(item);
    if (!row) continue;
    const label = firstText(row.label, row.heading, row.title);
    const body = readableHistoryLine(sectionBody(row.body ?? row.text ?? row.content));
    if (!label || !body || SHOWN_SECTION.test(label)) continue;
    push(label, body);
  }
  const pace = briefCopy(firstText(obj.paceScenario, obj.paceSetup, obj.pace));
  if (pace && !overview.pace && !overview.setup.includes(pace)) push("Pace setup", pace);
  return sections.filter((section) => !overview.setup.includes(section.body));
}

function compactFact(value: string): string {
  return value.toLowerCase().replace(/\s+[x×]\s+/g, " ").replace(/[^a-z0-9]+/g, "");
}

function breedingOnlyRepeats(section: BriefSection, runners: BriefRunner[]): boolean {
  if (!/^breeding\s*(and|&)\s*family$/i.test(section.label.trim())) return false;
  let rest = compactFact(section.body);
  for (const runner of runners) {
    for (const bit of [runner.horseName, runner.sire, runner.dam, runner.damSire, pedigreeLine(runner)]) {
      const token = compactFact(bit);
      if (token) rest = rest.split(token).join("");
    }
  }
  return rest.length === 0;
}

function fallbackNote(root: Record<string, unknown>, obj: Record<string, unknown>): string {
  const flagged = obj.fallback === true || obj.storedFactFallback === true || obj.usedFallback === true || root.fallback === true || /stored.?fact/i.test(firstText(obj.source, obj.mode, root.source));
  if (!flagged && !firstText(obj.fallbackNote, obj.fallbackReason, root.fallbackNote)) return "";
  return briefCopy(firstText(obj.fallbackNote, obj.fallbackReason, root.fallbackNote) || "This briefing uses the stored race facts.");
}

function usableFact(value: string): boolean {
  return Boolean(value) && !/^not on file\.?$/i.test(value.trim());
}

export function hasBloodstock(bloodstock: BloodstockFamily | null | undefined): boolean {
  if (!bloodstock) return false;
  return Boolean(
    usableFact(bloodstock.sireLine) ||
      usableFact(bloodstock.salesData) ||
      usableFact(bloodstock.blackTypeFamily) ||
      usableFact(bloodstock.highEarningFamily) ||
      usableFact(bloodstock.firstDamHistory) ||
      usableFact(bloodstock.secondDamHistory),
  );
}

export function hasConnections(connections: ConnectionStats): boolean {
  return Boolean(
    connections.trainerWinPct ||
      connections.trainerItmPct ||
      connections.jockeyWinPct ||
      connections.jockeyItmPct ||
      connections.comboNote ||
      connections.notes,
  );
}

export function pedigreeLine(runner: BriefRunner): string {
  if (runner.sire && runner.dam) return runner.damSire ? `${runner.sire} × ${runner.dam} (by ${runner.damSire})` : `${runner.sire} × ${runner.dam}`;
  return [runner.sire, runner.dam, runner.damSire ? `by ${runner.damSire}` : ""].filter(Boolean).join(" · ");
}

export function parseStructuredBriefing(value: unknown): StructuredRaceBriefing | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.result) ?? record(root.draft) ?? root;
  const overview = parseOverview(obj.raceOverview ?? obj.race_overview ?? obj.overview);
  const projectedOrder = parseProjected(obj.projectedOrder ?? obj.projected_order ?? obj.projectedFinish ?? obj.finishOrder);
  const storedRace = record(obj.storedRace) ?? record(root.storedRace);
  const runners = mergeStoredRunners(
    list(obj.runners ?? obj.field ?? obj.runnerBriefs ?? obj.horses)
      .map(parseRunner)
      .filter((row): row is BriefRunner => row !== null),
    storedRace,
  );
  const betStructures = parseBets(obj.betStructures ?? obj.bet_structures ?? obj.suggestedBets ?? obj.bets);
  const disclosure = firstText(obj.disclosure, root.disclosure) || RACE_BRIEF_DISCLOSURE;
  const trackRecord = parseTrackRecord(obj.modelTrackRecord ?? obj.model_track_record ?? obj.trackRecord ?? root.modelTrackRecord);
  const postTimeLocal = mountainPostTime(firstText(obj.postTimeLocal, root.postTimeLocal, storedRace?.postTimeLocal), storedRace);
  const extraSections = parseExtraSections(obj, overview).filter((section) => !breedingOnlyRepeats(section, runners));
  const valueAngles = briefList(obj.valueAngles ?? obj.value_angles ?? obj.keyAngles ?? root.valueAngles).length
    ? briefList(obj.valueAngles ?? obj.value_angles ?? obj.keyAngles ?? root.valueAngles)
    : sectionLines(extraSections, /^value angles$/i);
  const watchouts = briefList(obj.watchouts ?? obj.watchOuts ?? obj.modelWatchouts ?? root.watchouts).length
    ? briefList(obj.watchouts ?? obj.watchOuts ?? obj.modelWatchouts ?? root.watchouts)
    : sectionLines(extraSections, /^watchouts$/i);
  const factsOnly = obj.factsOnly === true || root.factsOnly === true || obj.facts_only === true || root.facts_only === true;
  const note = factsOnly
    ? "Showing stored race facts while Stayblz AI writes the full briefing"
    : fallbackNote(root, obj);
  const structured = Boolean(overview.setup || overview.angle || overview.pace || projectedOrder.length || runners.length || betStructures.length || extraSections.length || postTimeLocal || valueAngles.length || watchouts.length);
  if (!structured && !trackRecord && disclosure === RACE_BRIEF_DISCLOSURE && !firstText(obj.disclosure, root.disclosure)) return null;
  return { structured, overview, projectedOrder, runners, betStructures, disclosure, trackRecord, postTimeLocal, extraSections, valueAngles, watchouts, fallback: Boolean(note), fallbackNote: note, factsOnly };
}
