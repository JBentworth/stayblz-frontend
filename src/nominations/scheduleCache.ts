import { onAccountChange } from "../accountMemory";
import { NOMINATIONS_CHANGED, nominationsApi, type ScheduleItem } from "./api";

let rows: ScheduleItem[] | null = null;
let pending: Promise<ScheduleItem[]> | null = null;
const months = new Map<string, ScheduleItem[]>();
const monthPending = new Map<string, Promise<ScheduleItem[]>>();
// Bumped by forget(). A load that started before a change doesn't store what it read.
let generation = 0;

function forget() {
  generation += 1;
  rows = null;
  pending = null;
  months.clear();
  monthPending.clear();
}
onAccountChange(forget);
// A nomination, paid mark or accepted change: the next My Schedule or Calendar visit loads fresh rows.
if (typeof window !== "undefined") window.addEventListener(NOMINATIONS_CHANGED, forget);

export function peekSchedule(): ScheduleItem[] | null {
  return rows;
}

export function loadSchedule(force = false): Promise<ScheduleItem[]> {
  if (!force && rows) return Promise.resolve(rows);
  if (!force && pending) return pending;
  const started = generation;
  pending = Promise.all([nominationsApi.scheduleBrowse(), nominationsApi.mySchedule("unpaid").catch(() => [])])
    .then(([browse, unpaid]) => {
      const seen = new Set(browse.map((item) => `${item.raceId}:${item.deadlineId}:${item.dueOn}`));
      const next = [...browse];
      for (const item of unpaid) {
        const key = `${item.raceId}:${item.deadlineId}:${item.dueOn}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(item);
      }
      if (started === generation) {
        rows = next;
        pending = null;
      }
      return next;
    })
    .catch((error) => {
      if (started === generation) pending = null;
      throw error;
    });
  return pending;
}

export function loadMonth(month: string, force = false): Promise<ScheduleItem[]> {
  if (!force && months.has(month)) return Promise.resolve(months.get(month) ?? []);
  const existing = !force ? monthPending.get(month) : undefined;
  if (existing) return existing;
  const started = generation;
  const promise = nominationsApi
    .scheduleMonth(month)
    .then((next) => {
      if (started === generation) {
        months.set(month, next);
        monthPending.delete(month);
      }
      return next;
    })
    .catch((error) => {
      if (started === generation) monthPending.delete(month);
      throw error;
    });
  monthPending.set(month, promise);
  return promise;
}
