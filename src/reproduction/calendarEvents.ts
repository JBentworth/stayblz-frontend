import { zoneDateInput } from "../appTime";
import { addCalendarDays, calendarDay, cleanDays, expectedFoalingFrom, formatDay, formatDays, latestDay } from "./dates";
import { actualStallionName } from "./stallionName";
import { showPregnancyDonor } from "./foalingRecipRules";
import { CHECK_LABEL, CYCLE_LABEL, METHOD_LABEL, PREGNANCY_STATE_LABEL, REMINDER_LABEL, STATUS_LABEL } from "./labels";
import type {
  Check,
  Cycle,
  EmbryoTransfer,
  Mare,
  Pregnancy,
  Reminder,
  ReminderType,
} from "./types";

export type BreedingEventKind =
  | "mare_check"
  | "deslorelin"
  | "breed_window"
  | "cover"
  | "ovulation"
  | "preg_check"
  | "et"
  | "recip_sync"
  | "reminder";

export type FoalingEventKind = "live_foaling" | "reminder_10" | "reminder_3" | "foaled" | "foal_watch";

export type ReproCalEvent = {
  id: string;
  calendar: "breeding" | "foaling";
  day: string;
  kind: BreedingEventKind | FoalingEventKind;
  title: string;
  mareId: string;
  mareName: string;
  stallion: string;
  donorMareName?: string;
  method: string;
  status: string;
  notes: string;
  badges: string[];
  breedDates: string[];
  liveFoalingDate: string;
  countdown: string;
  highlight: boolean;
  ownership?: "stable" | "client" | "";
  clientName?: string;
};

export type FoalingScheduleRow = {
  id: string;
  mareId: string;
  mareName: string;
  clientMare: boolean;
  clientName: string;
  stallion: string;
  donorMareName?: string;
  breedDates: string[];
  dueDate: string;
  reminder10: string;
  reminder3: string;
  countdown: string;
  status: string;
  statusKey: "in_foal" | "foal_watch" | "foaled" | "lost" | "";
  notes: string;
  foaledAt: string;
};

const BREEDING_REMINDERS = new Set<ReminderType>([
  "mare_check",
  "deslorelin_window",
  "breed_window",
  "ovulation_check",
  "flush_day",
  "preg_check_14",
  "preg_check_25",
  "preg_check_45",
  "custom",
]);

const FOALING_TEXT = /\b(foal(?:ing|ed)?|foal watch|10[\s-]?days?|3[\s-]?days?)\b/i;

export function eventDay(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const ms = Date.parse(raw);
  if (Number.isFinite(ms)) return zoneDateInput(ms);
  return calendarDay(raw);
}

export function daysBetween(from: string, to: string): number | null {
  const start = Date.parse(`${calendarDay(from)}T12:00:00Z`);
  const end = Date.parse(`${calendarDay(to)}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86_400_000);
}

export function countdownLabel(today: string, target: string): string {
  const days = daysBetween(today, target);
  if (days == null) return "";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1) return `${days} days out`;
  return `${Math.abs(days)} days ago`;
}

export function shiftMonth(month: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const next = new Date(Date.UTC(+match[1], +match[2] - 1 + delta, 1));
  return next.toISOString().slice(0, 7);
}

export function monthGrid(month: string): { iso: string; inMonth: boolean }[] {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return [];
  const year = +match[1];
  const monthIndex = +match[2];
  const first = new Date(Date.UTC(year, monthIndex - 1, 1));
  const startPad = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const cells: { iso: string; inMonth: boolean }[] = [];
  for (let i = 0; i < startPad; i += 1) {
    cells.push({ iso: addCalendarDays(`${month}-01`, i - startPad), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: `${month}-${String(day).padStart(2, "0")}`, inMonth: true });
  }
  while (cells.length % 7) {
    cells.push({ iso: addCalendarDays(cells[cells.length - 1].iso, 1), inMonth: false });
  }
  return cells;
}

function namesOf(mares: Mare[], recips: Mare[] = []): Map<string, Mare> {
  const map = new Map<string, Mare>();
  for (const mare of mares) map.set(mare.memberHorseId, mare);
  for (const mare of recips) {
    if (!map.has(mare.memberHorseId)) map.set(mare.memberHorseId, mare);
  }
  return map;
}

function mareName(map: Map<string, Mare>, id: string, fallback = "Mare"): string {
  return map.get(id)?.horseName?.trim() || fallback;
}

function stallionOf(mare: Mare | undefined, extra?: string | null): string {
  return actualStallionName(extra) || actualStallionName(mare?.inFoalTo);
}

function ownerBits(mare?: Mare): { ownership: "stable" | "client" | ""; clientName: string } {
  if (!mare) return { ownership: "", clientName: "" };
  return { ownership: mare.ownership, clientName: mare.clientName ?? "" };
}

function reminderIsFoaling(item: Reminder): boolean {
  if (item.reminderType === "foal_watch") return true;
  if (item.reminderType !== "custom") return false;
  if (item.pregnancyId) return true;
  return FOALING_TEXT.test(`${item.title} ${item.notes}`);
}

function reminderKind(item: Reminder): BreedingEventKind {
  if (item.reminderType === "deslorelin_window") return "deslorelin";
  if (item.reminderType === "breed_window") return "breed_window";
  if (item.reminderType === "ovulation_check") return "ovulation";
  if (item.reminderType === "preg_check_14" || item.reminderType === "preg_check_25" || item.reminderType === "preg_check_45") {
    return "preg_check";
  }
  if (item.reminderType === "flush_day") return "et";
  if (item.reminderType === "mare_check") return "mare_check";
  return "reminder";
}

function foalingReminderKind(item: Reminder, expected: string): FoalingEventKind {
  const day = eventDay(item.dueAt);
  if (expected && day === addCalendarDays(expected, -10)) return "reminder_10";
  if (expected && day === addCalendarDays(expected, -3)) return "reminder_3";
  const text = `${item.title} ${item.notes}`.toLowerCase();
  if (/\b10[\s-]?days?\b/.test(text)) return "reminder_10";
  if (/\b3[\s-]?days?\b/.test(text)) return "reminder_3";
  if (item.reminderType === "foal_watch") return "foal_watch";
  return "foal_watch";
}

function push(list: ReproCalEvent[], event: ReproCalEvent | null) {
  if (event?.day) list.push(event);
}

function sortEvents(list: ReproCalEvent[]): ReproCalEvent[] {
  return list.sort((a, b) => a.day.localeCompare(b.day) || a.mareName.localeCompare(b.mareName) || a.title.localeCompare(b.title));
}

export function breedingCalendarEvents(input: {
  mares: Mare[];
  recips?: Mare[];
  cycles: Cycle[];
  checks: Check[];
  reminders: Reminder[];
  embryoTransfers: EmbryoTransfer[];
}): ReproCalEvent[] {
  const mares = namesOf(input.mares, input.recips);
  const events: ReproCalEvent[] = [];
  const coverKeys = new Set<string>();

  for (const check of input.checks) {
    if (check.checkType === "foal_check") continue;
    const mare = mares.get(check.memberHorseId);
    const follicle = [check.leftFollicleMm, check.rightFollicleMm].filter((n) => n != null).join(" / ");
    const notes = [
      follicle ? `Follicle ${follicle} mm` : "",
      check.uterineEdemaGrade != null ? `Edema ${check.uterineEdemaGrade}` : "",
      check.notes,
    ].filter(Boolean).join(" · ");
    push(events, {
      id: `check:${check.id}`,
      calendar: "breeding",
      day: eventDay(check.checkedAt),
      kind: check.checkType === "pregnancy_check" ? "preg_check" : "mare_check",
      title: CHECK_LABEL[check.checkType],
      mareId: check.memberHorseId,
      mareName: mareName(mares, check.memberHorseId),
      stallion: stallionOf(mare),
      method: "",
      status: mare ? STATUS_LABEL[mare.reproductiveStatus] : "",
      notes,
      badges: [CHECK_LABEL[check.checkType]],
      breedDates: [],
      liveFoalingDate: "",
      countdown: "",
      highlight: false,
    });
  }

  for (const cycle of input.cycles) {
    if (cycle.status === "cancelled") continue;
    const mare = mares.get(cycle.memberHorseId);
    const method = METHOD_LABEL[cycle.breedingMethod];
    const stallion = actualStallionName(cycle.stallionName) || stallionOf(mare);
    for (const day of cleanDays(cycle.breedingDates)) {
      coverKeys.add(`${cycle.memberHorseId}:${day}`);
      push(events, {
        id: `cover:${cycle.id}:${day}`,
        calendar: "breeding",
        day,
        kind: "cover",
        title: method,
        mareId: cycle.memberHorseId,
        mareName: mareName(mares, cycle.memberHorseId),
        stallion,
        method,
        status: CYCLE_LABEL[cycle.status],
        notes: cycle.notes,
        badges: [method],
        breedDates: cleanDays(cycle.breedingDates),
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
    if (cycle.inductionAt) {
      const induction = cycle.inductionAgent === "deslorelin" ? "Deslorelin" : cycle.inductionAgent === "hcg" ? "hCG" : "Induction";
      push(events, {
        id: `induction:${cycle.id}`,
        calendar: "breeding",
        day: eventDay(cycle.inductionAt),
        kind: "deslorelin",
        title: induction,
        mareId: cycle.memberHorseId,
        mareName: mareName(mares, cycle.memberHorseId),
        stallion,
        method,
        status: CYCLE_LABEL[cycle.status],
        notes: cycle.notes,
        badges: [induction, "Breeding window"],
        breedDates: cleanDays(cycle.breedingDates),
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
    if (cycle.ovulationAt) {
      push(events, {
        id: `ovulation:${cycle.id}`,
        calendar: "breeding",
        day: eventDay(cycle.ovulationAt),
        kind: "ovulation",
        title: "Ovulation",
        mareId: cycle.memberHorseId,
        mareName: mareName(mares, cycle.memberHorseId),
        stallion,
        method,
        status: CYCLE_LABEL[cycle.status],
        notes: cycle.notes,
        badges: ["Ovulation"],
        breedDates: cleanDays(cycle.breedingDates),
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
  }

  for (const mare of input.mares) {
    for (const day of cleanDays(mare.breedDates)) {
      if (coverKeys.has(`${mare.memberHorseId}:${day}`)) continue;
      coverKeys.add(`${mare.memberHorseId}:${day}`);
      push(events, {
        id: `mare-cover:${mare.memberHorseId}:${day}`,
        calendar: "breeding",
        day,
        kind: "cover",
        title: "Cover / breed date",
        mareId: mare.memberHorseId,
        mareName: mare.horseName,
        stallion: stallionOf(mare),
        method: "",
        status: STATUS_LABEL[mare.reproductiveStatus],
        notes: mare.notes,
        badges: ["Breed date"],
        breedDates: cleanDays(mare.breedDates),
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
  }

  for (const item of input.reminders) {
    if (item.status === "dismissed") continue;
    if (reminderIsFoaling(item) || !BREEDING_REMINDERS.has(item.reminderType)) continue;
    const mare = mares.get(item.memberHorseId);
    const kind = reminderKind(item);
    push(events, {
      id: `reminder:${item.id}`,
      calendar: "breeding",
      day: eventDay(item.dueAt),
      kind,
      title: item.title || REMINDER_LABEL[item.reminderType],
      mareId: item.memberHorseId,
      mareName: mareName(mares, item.memberHorseId),
      stallion: stallionOf(mare),
      method: "",
      status: item.status,
      notes: item.notes,
      badges: [REMINDER_LABEL[item.reminderType]],
      breedDates: [],
      liveFoalingDate: "",
      countdown: "",
      highlight: false,
    });
  }

  for (const et of input.embryoTransfers) {
    const donor = mares.get(et.donorHorseId);
    if (et.flushDate) {
      push(events, {
        id: `flush:${et.id}`,
        calendar: "breeding",
        day: eventDay(et.flushDate),
        kind: "et",
        title: "Embryo flush",
        mareId: et.donorHorseId,
        mareName: mareName(mares, et.donorHorseId, "Donor"),
        stallion: stallionOf(donor),
        method: METHOD_LABEL.embryo_transfer,
        status: et.outcome,
        notes: et.notes,
        badges: ["ET flush"],
        breedDates: [],
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
    if (et.transferDate) {
      const recipName = et.recipHorseId ? mareName(mares, et.recipHorseId, "Recip") : "";
      push(events, {
        id: `transfer:${et.id}`,
        calendar: "breeding",
        day: eventDay(et.transferDate),
        kind: "et",
        title: recipName ? `Transfer to ${recipName}` : "Embryo transfer",
        mareId: et.donorHorseId,
        mareName: mareName(mares, et.donorHorseId, "Donor"),
        stallion: stallionOf(donor),
        method: METHOD_LABEL.embryo_transfer,
        status: et.outcome,
        notes: et.notes,
        badges: ["ET transfer"],
        breedDates: [],
        liveFoalingDate: "",
        countdown: "",
        highlight: false,
      });
    }
  }

  for (const recip of input.recips ?? []) {
    if (!recip.recipSyncDate) continue;
    push(events, {
      id: `sync:${recip.id}`,
      calendar: "breeding",
      day: eventDay(recip.recipSyncDate),
      kind: "recip_sync",
      title: "Recip sync",
      mareId: recip.memberHorseId,
      mareName: recip.horseName,
      stallion: "",
      method: METHOD_LABEL.embryo_transfer,
      status: recip.recipStatus ?? "",
      notes: recip.recipNotes,
      badges: ["Recip sync"],
      breedDates: [],
      liveFoalingDate: "",
      countdown: "",
      highlight: false,
    });
  }

  return sortEvents(events);
}

function pregnancyExpected(preg: Pregnancy, mare?: Mare): string {
  return (
    calendarDay(preg.expectedFoalingDate) ||
    calendarDay(mare?.expectedFoalingDate) ||
    expectedFoalingFrom(preg.conceptionDate || mare?.conceptionDate || latestDay(preg.breedDates) || latestDay(mare?.breedDates))
  );
}

function pregnancyBreedDates(preg: Pregnancy, mare?: Mare): string[] {
  const own = cleanDays(preg.breedDates);
  if (own.length) return own;
  const mareDates = cleanDays(mare?.breedDates);
  if (mareDates.length) return mareDates;
  const conception = calendarDay(preg.conceptionDate) || calendarDay(mare?.conceptionDate);
  return conception ? [conception] : [];
}

export function foalingCalendarEvents(input: {
  mares: Mare[];
  pregnancies: Pregnancy[];
  reminders: Reminder[];
  today: string;
}): ReproCalEvent[] {
  const mares = namesOf(input.mares);
  const events: ReproCalEvent[] = [];
  const claimed = new Set<string>();
  const pregnanciesByMare = new Map<string, Pregnancy[]>();

  for (const preg of input.pregnancies) {
    const list = pregnanciesByMare.get(preg.carryingHorseId) ?? [];
    list.push(preg);
    pregnanciesByMare.set(preg.carryingHorseId, list);
  }

  const active = input.pregnancies.filter((item) => item.status === "in_foal" || item.status === "foal_watch");
  const foaled = input.pregnancies.filter((item) => item.status === "foaled");

  for (const preg of active) {
    const mare = mares.get(preg.carryingHorseId);
    const expected = pregnancyExpected(preg, mare);
    const breedDates = pregnancyBreedDates(preg, mare);
    const stallion = actualStallionName(preg.stallionName) || stallionOf(mare);
    const donorMareName = showPregnancyDonor(preg);
    const notes = [preg.notes, mare?.notes].filter(Boolean).join(" · ");
    const status = PREGNANCY_STATE_LABEL[preg.status];
    const countdown = expected ? countdownLabel(input.today, expected) : "";
    const base = {
      calendar: "foaling" as const,
      mareId: preg.carryingHorseId,
      mareName: mareName(mares, preg.carryingHorseId),
      stallion,
      donorMareName,
      method: "",
      status,
      notes,
      breedDates,
      liveFoalingDate: expected,
      countdown,
      ...ownerBits(mare),
    };

    if (expected) {
      claimed.add(`${preg.carryingHorseId}:${expected}:live_foaling`);
      push(events, {
        ...base,
        id: `live:${preg.id}`,
        day: expected,
        kind: "live_foaling",
        title: "LIVE FOALING DATE",
        badges: ["LIVE FOALING DATE", countdown].filter(Boolean),
        highlight: true,
      });
      const ten = addCalendarDays(expected, -10);
      const three = addCalendarDays(expected, -3);
      claimed.add(`${preg.carryingHorseId}:${ten}:reminder_10`);
      claimed.add(`${preg.carryingHorseId}:${three}:reminder_3`);
      push(events, {
        ...base,
        id: `ten:${preg.id}`,
        day: ten,
        kind: "reminder_10",
        title: "10 days out",
        badges: ["10 days out", countdown].filter(Boolean),
        highlight: false,
      });
      push(events, {
        ...base,
        id: `three:${preg.id}`,
        day: three,
        kind: "reminder_3",
        title: "3 days out",
        badges: ["3 days out", countdown].filter(Boolean),
        highlight: false,
      });
    }

    const watch = calendarDay(preg.foalWatchStartDate) || calendarDay(mare?.foalWatchStartDate);
    if (watch && watch !== expected && watch !== addCalendarDays(expected, -10) && watch !== addCalendarDays(expected, -3)) {
      push(events, {
        ...base,
        id: `watch:${preg.id}`,
        day: watch,
        kind: "foal_watch",
        title: "Foal watch starts",
        badges: ["Foal watch"],
        highlight: false,
      });
    }
  }

  for (const preg of foaled) {
    const mare = mares.get(preg.carryingHorseId);
    const foaledAt = calendarDay(preg.foaledAt) || calendarDay(mare?.foaledAt);
    if (!foaledAt) continue;
    claimed.add(`${preg.carryingHorseId}:${foaledAt}:foaled`);
    const expected = pregnancyExpected(preg, mare);
    push(events, {
      id: `foaled:${preg.id}`,
      calendar: "foaling",
      day: foaledAt,
      kind: "foaled",
      title: "Foaled",
      mareId: preg.carryingHorseId,
      mareName: mareName(mares, preg.carryingHorseId),
      stallion: actualStallionName(preg.stallionName) || stallionOf(mare),
      donorMareName: showPregnancyDonor(preg),
      method: "",
      status: PREGNANCY_STATE_LABEL.foaled,
      notes: [preg.notes, mare?.notes].filter(Boolean).join(" · "),
      badges: ["Foaled"],
      breedDates: pregnancyBreedDates(preg, mare),
      liveFoalingDate: expected,
      countdown: "",
      highlight: false,
      ...ownerBits(mare),
    });
  }

  for (const mare of input.mares) {
    if (mare.reproductiveStatus !== "foaled") continue;
    const foaledAt = calendarDay(mare.foaledAt);
    if (!foaledAt || claimed.has(`${mare.memberHorseId}:${foaledAt}:foaled`)) continue;
    const preg = (pregnanciesByMare.get(mare.memberHorseId) ?? []).find((item) => item.status === "foaled");
    if (preg) continue;
    push(events, {
      id: `mare-foaled:${mare.memberHorseId}:${foaledAt}`,
      calendar: "foaling",
      day: foaledAt,
      kind: "foaled",
      title: "Foaled",
      mareId: mare.memberHorseId,
      mareName: mare.horseName,
      stallion: stallionOf(mare),
      method: "",
      status: STATUS_LABEL.foaled,
      notes: mare.notes,
      badges: ["Foaled"],
      breedDates: cleanDays(mare.breedDates),
      liveFoalingDate: calendarDay(mare.expectedFoalingDate),
      countdown: "",
      highlight: false,
      ...ownerBits(mare),
    });
  }

  for (const item of input.reminders) {
    if (item.status === "dismissed") continue;
    if (!reminderIsFoaling(item)) continue;
    const mare = mares.get(item.memberHorseId);
    const preg =
      input.pregnancies.find((row) => row.id === item.pregnancyId) ||
      (pregnanciesByMare.get(item.memberHorseId) ?? []).find((row) => row.status === "in_foal" || row.status === "foal_watch" || row.status === "foaled");
    const expected = preg ? pregnancyExpected(preg, mare) : calendarDay(mare?.expectedFoalingDate);
    const kind = foalingReminderKind(item, expected);
    const day = eventDay(item.dueAt);
    const claim = `${item.memberHorseId}:${day}:${kind}`;
    if (claimed.has(claim)) continue;
    claimed.add(claim);
    const countdown = expected ? countdownLabel(input.today, expected) : "";
    push(events, {
      id: `foal-reminder:${item.id}`,
      calendar: "foaling",
      day,
      kind,
      title: item.title || (kind === "reminder_10" ? "10 days out" : kind === "reminder_3" ? "3 days out" : "Foal watch"),
      mareId: item.memberHorseId,
      mareName: mareName(mares, item.memberHorseId),
      stallion: actualStallionName(preg?.stallionName) || stallionOf(mare),
      donorMareName: preg ? showPregnancyDonor(preg) : "",
      method: "",
      status: preg ? PREGNANCY_STATE_LABEL[preg.status] : mare ? STATUS_LABEL[mare.reproductiveStatus] : item.status,
      notes: [item.notes, preg?.notes, mare?.notes].filter(Boolean).join(" · "),
      badges: [
        kind === "reminder_10" ? "10 days out" : kind === "reminder_3" ? "3 days out" : "Foal watch",
        countdown,
      ].filter(Boolean),
      breedDates: preg ? pregnancyBreedDates(preg, mare) : cleanDays(mare?.breedDates),
      liveFoalingDate: expected,
      countdown,
      highlight: false,
      ...ownerBits(mare),
    });
  }

  return sortEvents(events);
}

export function foalingMasterSchedule(input: {
  mares: Mare[];
  pregnancies: Pregnancy[];
  today: string;
}): FoalingScheduleRow[] {
  const mares = namesOf(input.mares);
  const rows: FoalingScheduleRow[] = [];
  const seen = new Set<string>();

  for (const preg of input.pregnancies) {
    if (preg.status === "lost") continue;
    const mare = mares.get(preg.carryingHorseId);
    const dueDate = pregnancyExpected(preg, mare);
    const foaledAt = calendarDay(preg.foaledAt) || calendarDay(mare?.foaledAt);
    seen.add(preg.carryingHorseId);
    rows.push({
      id: preg.id,
      mareId: preg.carryingHorseId,
      mareName: mareName(mares, preg.carryingHorseId),
      clientMare: mare?.ownership === "client",
      clientName: mare?.clientName ?? "",
      stallion: actualStallionName(preg.stallionName) || stallionOf(mare),
      donorMareName: showPregnancyDonor(preg),
      breedDates: pregnancyBreedDates(preg, mare),
      dueDate,
      reminder10: dueDate ? addCalendarDays(dueDate, -10) : "",
      reminder3: dueDate ? addCalendarDays(dueDate, -3) : "",
      countdown: preg.status === "foaled" ? (foaledAt ? `Foaled ${formatDay(foaledAt)}` : "Foaled") : dueDate ? countdownLabel(input.today, dueDate) : "",
      status: PREGNANCY_STATE_LABEL[preg.status],
      statusKey: preg.status,
      notes: [preg.notes, mare?.notes].filter(Boolean).join(" · "),
      foaledAt,
    });
  }

  for (const mare of input.mares) {
    if (seen.has(mare.memberHorseId)) continue;
    if (mare.reproductiveStatus !== "in_foal" && mare.reproductiveStatus !== "foal_watch" && mare.reproductiveStatus !== "foaled") continue;
    const dueDate = calendarDay(mare.expectedFoalingDate) || expectedFoalingFrom(mare.conceptionDate || latestDay(mare.breedDates));
    const foaledAt = calendarDay(mare.foaledAt);
    rows.push({
      id: `mare:${mare.memberHorseId}`,
      mareId: mare.memberHorseId,
      mareName: mare.horseName,
      clientMare: mare.ownership === "client",
      clientName: mare.clientName ?? "",
      stallion: stallionOf(mare),
      breedDates: cleanDays(mare.breedDates),
      dueDate,
      reminder10: dueDate ? addCalendarDays(dueDate, -10) : "",
      reminder3: dueDate ? addCalendarDays(dueDate, -3) : "",
      countdown: mare.reproductiveStatus === "foaled" ? (foaledAt ? `Foaled ${formatDay(foaledAt)}` : "Foaled") : dueDate ? countdownLabel(input.today, dueDate) : "",
      status: STATUS_LABEL[mare.reproductiveStatus],
      statusKey: mare.reproductiveStatus === "foal_watch" ? "foal_watch" : mare.reproductiveStatus === "foaled" ? "foaled" : "in_foal",
      notes: mare.notes,
      foaledAt,
    });
  }

  return rows.sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.mareName.localeCompare(b.mareName));
}

export function firstFoalingMonth(events: ReproCalEvent[], today: string): string {
  const next = nextFoalingDay(events, today);
  if (next) return next.slice(0, 7);
  const months = eventMonths(events.filter((item) => item.kind === "live_foaling" || item.kind === "reminder_10" || item.kind === "reminder_3"));
  return months[0] ?? today.slice(0, 7);
}

export function foalingChipLabel(event: ReproCalEvent): string {
  if (event.kind === "live_foaling") return `${event.mareName} · LIVE`;
  if (event.kind === "reminder_10") return `${event.mareName} · 10-day`;
  if (event.kind === "reminder_3") return `${event.mareName} · 3-day`;
  if (event.kind === "foaled") return `${event.mareName} · Foaled`;
  return event.mareName;
}

export function nextEventDay(events: ReproCalEvent[], today: string): string {
  return events.find((item) => item.day >= today)?.day ?? events.at(-1)?.day ?? "";
}

export function nextFoalingDay(events: ReproCalEvent[], today: string): string {
  const upcoming = events.filter((item) => item.kind === "live_foaling" && item.day >= today);
  return upcoming[0]?.day ?? events.find((item) => item.kind === "live_foaling")?.day ?? "";
}

export function eventMonths(events: ReproCalEvent[]): string[] {
  return [...new Set(events.map((item) => item.day.slice(0, 7)).filter(Boolean))].sort();
}

export function foalingFacts(event: ReproCalEvent): string[] {
  const lines = [
    event.donorMareName ? `Donor mare ${event.donorMareName}` : "",
    event.stallion ? `In foal to ${event.stallion}` : "Stallion not set yet",
    event.breedDates.length ? `Bred ${formatDays(event.breedDates)}` : "Breed date not set",
    event.liveFoalingDate ? `LIVE FOALING DATE ${formatDay(event.liveFoalingDate)}` : "LIVE FOALING DATE not set",
  ].filter(Boolean);
  if (event.countdown) lines.push(event.countdown);
  return lines;
}
