import { calendarDay, dayLabel, moneyCents, paymentKindLabel, todayIso } from "./format";

export type StakeWindow = "upcoming" | "past";

export type StakeDeadlineLike = {
  dueOn: string | null;
  label?: string;
  kind?: string;
  paymentKind?: string;
  amountCents?: number | null;
};

export type StakeResult = {
  winner: string;
  second: string;
  third: string;
  chartUrl: string;
  ranOn: string | null;
};

export type LatePayOffer = {
  open: boolean;
  kind: "late" | "supplement";
  dueOn: string | null;
  amountCents: number | null;
  label: string;
};

export type StakeLike = {
  year?: number | null;
  closedLabel?: string;
  payable?: boolean;
  placeholder?: boolean;
  nextDueOn?: string | null;
  nextKind?: string;
  nextLabel?: string;
  nextAmountCents?: number | null;
  raceDateStart?: string | null;
  raceDateEnd?: string | null;
  ranOn?: string | null;
  raceOn?: string | null;
  window?: string;
  bucket?: string;
  statusBucket?: string;
  latePayAvailable?: boolean | null;
  latePayOpen?: boolean | null;
  supplementalOpen?: boolean | null;
  latePayDueOn?: string | null;
  latePayDeadline?: string | null;
  latePayAmountCents?: number | null;
  latePayKind?: string;
  deadlines?: StakeDeadlineLike[];
  events?: StakeDeadlineLike[];
  result?: StakeResult | null;
};

const LATE_KINDS = new Set(["late_nomination", "late_payment", "double_late", "supplement", "supplemental"]);

function day(value: string | null | undefined): string | null {
  return calendarDay(value);
}

function kindOf(item: StakeDeadlineLike): string {
  return (item.paymentKind || item.kind || "").trim();
}

/** Late nomination, late payment, double late, or a supplement. */
export function isLatePayDeadline(item: StakeDeadlineLike): boolean {
  const kind = kindOf(item).toLowerCase().replace(/[\s-]+/g, "_");
  if (LATE_KINDS.has(kind)) return true;
  const text = `${kindOf(item)} ${item.label ?? ""}`.toLowerCase();
  return /\blate\b/.test(text) || /\bsupplement/.test(text);
}

function lateKind(item: { kind?: string; label?: string; latePayKind?: string }): "late" | "supplement" {
  const text = `${item.latePayKind ?? ""} ${item.kind ?? ""} ${item.label ?? ""}`.toLowerCase();
  return /\bsupplement/.test(text) ? "supplement" : "late";
}

function deadlinesOf(race: StakeLike): StakeDeadlineLike[] {
  const rows = [...(race.deadlines ?? []), ...(race.events ?? [])];
  if (rows.length) return rows;
  if (race.nextDueOn || race.nextLabel || race.nextKind) {
    return [{
      dueOn: race.nextDueOn ?? null,
      label: race.nextLabel || "",
      kind: race.nextKind || "",
      paymentKind: race.nextKind || "",
      amountCents: race.nextAmountCents ?? null,
    }];
  }
  return [];
}

function statedWindow(race: StakeLike): StakeWindow | null {
  const value = (race.statusBucket || race.window || race.bucket || "").trim().toLowerCase();
  if (value === "upcoming" || value === "past") return value;
  return null;
}

function raceDay(race: StakeLike): string | null {
  return day(race.raceOn) || day(race.ranOn) || day(race.raceDateEnd) || day(race.raceDateStart);
}

/** True when the race date is already behind today, or the card says it ran. */
export function raceHasRun(race: StakeLike, today = todayIso()): boolean {
  if (/^ran\b/i.test(race.closedLabel ?? "")) return true;
  const ranOn = raceDay(race);
  return Boolean(ranOn && ranOn < today);
}

function openDue(item: StakeDeadlineLike, today: string): boolean {
  const due = day(item.dueOn);
  return Boolean(due && due >= today);
}

/** Open late-pay or supplemental payment, from backend fields or the payment schedule. */
export function latePayOffer(race: StakeLike, today = todayIso()): LatePayOffer | null {
  if (race.latePayAvailable === false) return null;
  const statedDue = day(race.latePayDeadline) || day(race.latePayDueOn);
  if (race.latePayAvailable === true) {
    const kind = race.supplementalOpen === true && race.latePayOpen !== true ? "supplement" : lateKind(race);
    return {
      open: true,
      kind,
      dueOn: statedDue,
      amountCents: race.latePayAmountCents ?? null,
      label: kind === "supplement" ? "Supplemental" : "Late pay",
    };
  }
  if (raceHasRun(race, today)) return null;
  if (race.latePayOpen === false && race.supplementalOpen === false) return null;
  if (race.latePayOpen === true || race.supplementalOpen === true) {
    if (statedDue && statedDue < today) return null;
    const kind = race.supplementalOpen === true && race.latePayOpen !== true ? "supplement" : lateKind(race);
    return {
      open: true,
      kind,
      dueOn: statedDue,
      amountCents: race.latePayAmountCents ?? null,
      label: kind === "supplement" ? "Supplemental" : "Late pay",
    };
  }
  const open = deadlinesOf(race)
    .filter((item) => isLatePayDeadline(item) && openDue(item, today))
    .sort((a, b) => (day(a.dueOn) || "9999").localeCompare(day(b.dueOn) || "9999"))[0];
  if (!open) return null;
  const kind = lateKind({ kind: kindOf(open), label: open.label });
  return {
    open: true,
    kind,
    dueOn: day(open.dueOn),
    amountCents: open.amountCents ?? null,
    label: kind === "supplement" ? "Supplemental" : "Late pay",
  };
}

function hasOpenPayment(race: StakeLike, today: string): boolean {
  if (deadlinesOf(race).some((item) => openDue(item, today))) return true;
  const next = day(race.nextDueOn);
  return Boolean(next && next >= today);
}

function datesNotAnnounced(race: StakeLike): boolean {
  return /dates not announced/i.test(race.closedLabel ?? "");
}

/**
 * Upcoming: the race has not run, and a payment or late-pay window is still open.
 * Past: the race ran, or every entry and late-pay window is closed.
 * A backend `statusBucket` wins when it is upcoming or past.
 */
export function stakeWindow(race: StakeLike, today = todayIso()): StakeWindow {
  if (raceHasRun(race, today)) return "past";
  const stated = statedWindow(race);
  if (stated) return stated;
  if (race.placeholder) return "upcoming";
  if (latePayOffer(race, today)) return "upcoming";
  if (hasOpenPayment(race, today)) return "upcoming";
  if (datesNotAnnounced(race)) return "upcoming";
  const raceDay = day(race.raceDateStart) || day(race.raceDateEnd);
  if (!deadlinesOf(race).length && !raceDay && (race.year == null || race.year >= Number(today.slice(0, 4)))) {
    return "upcoming";
  }
  return "past";
}

export function inStakeWindow(race: StakeLike, view: StakeWindow, today = todayIso()): boolean {
  return stakeWindow(race, today) === view;
}

export function readStakeWindow(value: string | null | undefined): StakeWindow {
  return value === "past" ? "past" : "upcoming";
}

/** One schedule or nomination row. A future due date stays Upcoming, including late pay. */
export function rowWindow(
  item: { closedLabel?: string; dueOn?: string | null; passed?: boolean; payable?: boolean; label?: string; kind?: string; paymentKind?: string; amountCents?: number | null },
  today = todayIso(),
): StakeWindow {
  return stakeWindow(
    {
      closedLabel: item.closedLabel,
      payable: item.payable,
      nextDueOn: item.dueOn ?? null,
      nextLabel: item.label,
      nextKind: item.paymentKind || item.kind,
      nextAmountCents: item.amountCents ?? null,
      deadlines: item.dueOn || item.label ? [{ dueOn: item.dueOn ?? null, label: item.label, kind: item.kind, paymentKind: item.paymentKind, amountCents: item.amountCents }] : [],
    },
    today,
  );
}

/** Badge copy for a race that can still be entered after the first nomination date. */
export function latePayBadge(race: StakeLike, today = todayIso()): string {
  const offer = latePayOffer(race, today);
  if (!offer) return "";
  const title = offer.kind === "supplement" ? "Supplemental open" : "Late pay open";
  const due = offer.dueOn ? dayLabel(offer.dueOn) : "";
  const amount = offer.amountCents != null ? moneyCents(offer.amountCents) : "";
  return [title, due, amount].filter(Boolean).join(" · ");
}

export function ranLabel(race: StakeLike): string {
  if (/^ran\b/i.test(race.closedLabel ?? "")) return race.closedLabel ?? "";
  const ranOn = raceDay(race);
  if (!ranOn) return race.closedLabel ?? "";
  const month = new Date(`${ranOn}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  return `Ran ${month} ${ranOn.slice(0, 4)}`;
}

function horseName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    for (const key of ["name", "horse", "horseName", "horse_name"]) {
      if (typeof row[key] === "string" && row[key].trim()) return row[key].trim();
    }
  }
  return "";
}

function httpUrl(value: unknown): string {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim()) ? value.trim() : "";
}

function bag(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function finishersOf(raw: Record<string, unknown>): { winner: string; second: string; third: string } {
  const rows = Array.isArray(raw.finishers)
    ? raw.finishers
    : Array.isArray(raw.places)
      ? raw.places
      : Array.isArray(raw.runners)
        ? raw.runners
        : [];
  const byPlace = new Map<number, string>();
  for (const item of rows) {
    const row = bag(item);
    const place = Number(row.place ?? row.finish ?? row.position ?? row.rank);
    const name = horseName(item) || horseName(row.horse);
    if ((place === 1 || place === 2 || place === 3) && name) byPlace.set(place, name);
  }
  return {
    winner: horseName(raw.winner) || horseName(raw.first) || horseName(raw.win) || byPlace.get(1) || "",
    second: horseName(raw.runnerUp) || horseName(raw.runner_up) || horseName(raw.second) || horseName(raw.place) || byPlace.get(2) || "",
    third: horseName(raw.third) || horseName(raw.show) || byPlace.get(3) || "",
  };
}

/**
 * Verified matched result from the race payload. Null, missing, or unverified
 * stays empty so the card does not invent a winner.
 */
export function parseStakeResult(value: unknown): StakeResult | null {
  if (value == null) return null;
  const raw = bag(value);
  if (!Object.keys(raw).length) return null;
  if (raw.verified === false || raw.matched === false) return null;
  const finishes = finishersOf(raw);
  const chartUrl = httpUrl(raw.chartUrl) || httpUrl(raw.chart_url) || httpUrl(raw.resultUrl) || httpUrl(raw.result_url) || httpUrl(raw.chartHref) || httpUrl(raw.href);
  const ranOn = day(
    typeof raw.raceOn === "string"
      ? raw.raceOn
      : typeof raw.ranOn === "string"
        ? raw.ranOn
        : typeof raw.ran_on === "string"
          ? raw.ran_on
          : typeof raw.raceDate === "string"
            ? raw.raceDate
            : null,
  );
  if (!finishes.winner && !chartUrl) return null;
  return { ...finishes, chartUrl, ranOn };
}

export function resultFromRace(raw: Record<string, unknown>): StakeResult | null {
  return (
    parseStakeResult(raw.result) ||
    parseStakeResult(raw.raceResult) ||
    parseStakeResult(raw.race_result) ||
    parseStakeResult(raw.matchedResult) ||
    parseStakeResult(raw.matched_result) ||
    parseStakeResult(raw.verifiedResult) ||
    parseStakeResult(raw.verified_result)
  );
}

export const UNKNOWN_STATE = "Other";

export function stateCountsFor(races: { state: string }[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const race of races) {
    const key = race.state?.trim() || UNKNOWN_STATE;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()];
}

export function paymentKindForLate(offer: LatePayOffer): string {
  return paymentKindLabel(offer.kind === "supplement" ? "supplement" : "late_payment");
}
