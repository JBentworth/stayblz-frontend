import type { HorseNomination, ScheduleItem } from "./api";
import { isPaid } from "./format";
import { isPointed } from "./raceYearUtils";

function horseMarkOn(item: ScheduleItem, horseId: string) {
  return item.eligibleHorses.find((horse) => horse.id === horseId) ?? null;
}

/** Nominations the horse schedule already knows about, when the nominations list is empty or short. */
export function nominationsFromSchedule(horseId: string, schedule: ScheduleItem[], existing: HorseNomination[]): HorseNomination[] {
  const known = new Set(existing.map((item) => item.raceId));
  const extra = new Map<string, HorseNomination>();
  for (const item of schedule) {
    if (!item.raceId || known.has(item.raceId) || extra.has(item.raceId)) continue;
    const mark = horseMarkOn(item, horseId);
    const nominated =
      mark?.status === "nominated" ||
      mark?.status === "paid" ||
      mark?.status === "mailed" ||
      (!item.grouped && item.horseId === horseId && item.paymentStatus !== "not_applicable") ||
      (item.pointed && (!mark || mark.status !== "eligible") && (!item.horseId || item.horseId === horseId));
    if (!nominated) continue;
    extra.set(item.raceId, {
      raceId: item.raceId,
      raceName: item.raceName,
      trackName: item.trackName,
      status: "nominated",
      deadlines: item.eventKind === "deadline" && item.deadlineId
        ? [{
            id: item.deadlineId,
            label: item.label,
            eventKind: item.eventKind,
            paymentKind: "",
            dueOn: item.dueOn,
            dueNote: "",
            basis: "",
            graceDays: null,
            graceNote: "",
            latestPostmarkOn: null,
            amountCents: item.amountCents,
            amountNote: "",
            payeeName: item.payeeName,
            paymentUrl: item.paymentUrl,
            howToPay: item.howToPay,
            formUrl: "",
            sourceLabel: "",
            sourceUrl: "",
            lastVerifiedOn: null,
            sourceLine: "",
            paymentStatus:
              mark?.status === "paid" || isPaid(item.paymentStatus)
                ? "paid"
                : mark?.status === "mailed" || item.paymentStatus === "mailed"
                  ? "mailed"
                  : "unpaid",
          }]
        : [],
    });
  }
  return [...existing.filter((item) => isPointed(item.status) || item.status === "withdrawn"), ...extra.values()];
}

export function mergeHorseNominations(horseId: string, nominations: HorseNomination[], schedule: ScheduleItem[]): HorseNomination[] {
  const pointed = nominations.filter((item) => isPointed(item.status));
  const rest = nominations.filter((item) => !isPointed(item.status));
  return [...nominationsFromSchedule(horseId, schedule, pointed), ...rest];
}
