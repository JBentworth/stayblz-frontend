import { onAccountChange } from "../accountMemory";
import { nominationsApi, type ScheduleItem } from "./api";

let rows: ScheduleItem[] | null = null;
let pending: Promise<ScheduleItem[]> | null = null;
let browseRows: ScheduleItem[] | null = null;
let browsePending: Promise<ScheduleItem[]> | null = null;
let unpaidMerged = false;
const months = new Map<string, ScheduleItem[]>();
const monthPending = new Map<string, Promise<ScheduleItem[]>>();
onAccountChange(() => {
  rows = null;
  pending = null;
  browseRows = null;
  browsePending = null;
  unpaidMerged = false;
  months.clear();
  monthPending.clear();
});

export function peekSchedule(): ScheduleItem[] | null {
  return rows ?? browseRows;
}

/** One browse read, used to pick the opening tab without the unpaid window. */
export function loadScheduleBrowse(force = false): Promise<ScheduleItem[]> {
  if (!force && browseRows) return Promise.resolve(browseRows);
  if (!force && browsePending) return browsePending;
  browsePending = nominationsApi
    .scheduleBrowse()
    .then((next) => {
      browseRows = next;
      if (!rows) rows = next;
      browsePending = null;
      return next;
    })
    .catch((error) => {
      browsePending = null;
      throw error;
    });
  return browsePending;
}

export function loadSchedule(force = false): Promise<ScheduleItem[]> {
  if (!force && rows && unpaidMerged) return Promise.resolve(rows);
  if (!force && pending) return pending;
  pending = Promise.all([loadScheduleBrowse(force), nominationsApi.mySchedule("unpaid").catch(() => [])])
    .then(([browse, unpaid]) => {
      const seen = new Set(browse.map((item) => `${item.raceId}:${item.deadlineId}:${item.dueOn}`));
      const next = [...browse];
      for (const item of unpaid) {
        const key = `${item.raceId}:${item.deadlineId}:${item.dueOn}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(item);
      }
      rows = next;
      unpaidMerged = true;
      pending = null;
      return next;
    })
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}

export function loadMonth(month: string, force = false): Promise<ScheduleItem[]> {
  if (!force && months.has(month)) return Promise.resolve(months.get(month) ?? []);
  const existing = !force ? monthPending.get(month) : undefined;
  if (existing) return existing;
  const promise = nominationsApi
    .scheduleMonth(month)
    .then((next) => {
      months.set(month, next);
      monthPending.delete(month);
      return next;
    })
    .catch((error) => {
      monthPending.delete(month);
      throw error;
    });
  monthPending.set(month, promise);
  return promise;
}
