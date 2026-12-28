import type { Meeting, RaceWhere } from "./formfavApi";

/** SB-089: previous / next race inside the Race Detail modal. */

/** Race numbers on a card: whole numbers from 1 up, no repeats, sorted by race number. */
export function cardRaceNumbers(numbers: readonly (number | null | undefined)[]): number[] {
  const seen = new Set<number>();
  for (const n of numbers) {
    if (typeof n === "number" && Number.isInteger(n) && n >= 1) seen.add(n);
  }
  return [...seen].sort((a, b) => a - b);
}

export interface RaceNavState {
  /** 1-based place of the open race on the card. */
  position: number;
  total: number;
  prev: number | null;
  next: number | null;
}

/**
 * Where the open race sits on its card. Null (hide the bar) when the card has fewer than two races
 * or the open race is not on it, so a standalone race never shows useless disabled controls.
 */
export function raceNavState(card: readonly (number | null | undefined)[] | null | undefined, current: number): RaceNavState | null {
  if (!card) return null;
  const races = cardRaceNumbers(card);
  const index = races.indexOf(current);
  if (races.length < 2 || index < 0) return null;
  return {
    position: index + 1,
    total: races.length,
    prev: index > 0 ? races[index - 1] : null,
    next: index < races.length - 1 ? races[index + 1] : null,
  };
}

/** The race numbers of the meeting this race belongs to (same day, track, code and country). */
export function meetingRaceNumbers(meetings: readonly Meeting[], where: RaceWhere): number[] | null {
  const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  const candidates = meetings.filter((m) => m.date === where.date && same(m.slug, where.track) && m.raceCode === where.code);
  const meeting =
    candidates.find((m) => same(m.country ?? "us", where.country) && m.timezone === where.tz) ??
    candidates.find((m) => same(m.country ?? "us", where.country)) ??
    candidates[0];
  return meeting ? cardRaceNumbers(meeting.races.map((r) => r.number)) : null;
}

/** Left / Right arrow → -1 / +1, unless focus is in a field where arrows move the caret or change a value. */
export function arrowRaceStep(key: string, target: EventTarget | null, modifiers: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {}): -1 | 0 | 1 {
  if (key !== "ArrowLeft" && key !== "ArrowRight") return 0;
  if (modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey) return 0;
  const el = target as (HTMLElement & { tagName?: string; isContentEditable?: boolean; getAttribute?: (n: string) => string | null }) | null;
  if (el && typeof el.tagName === "string") {
    const tag = el.tagName.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return 0;
    if (el.isContentEditable) return 0;
    const role = el.getAttribute?.("role");
    if (role === "textbox" || role === "combobox" || role === "slider" || role === "spinbutton") return 0;
  }
  return key === "ArrowLeft" ? -1 : 1;
}
