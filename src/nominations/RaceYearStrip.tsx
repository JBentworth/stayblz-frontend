import { useEffect, useState } from "react";
import "./nominations.css";
import { ApiError, nominationsApi, type ScheduleItem } from "./api";
import { dayLabel, moneyCents, todayIso } from "./format";
import { assembleRaceYear, isPointed, raceYearSummary } from "./raceYearUtils";
import { mergeHorseNominations } from "./nominationsFromSchedule";

/**
 * Compact race year on the profile, under the hero and above the section chips.
 * One tap opens the full block. Hidden when the horse has no nominations and no suggestions.
 */
export default function RaceYearStrip({ horseId }: { horseId: string }) {
  const [state, setState] = useState<"loading" | "hidden" | "ready">("loading");
  const [summary, setSummary] = useState<ReturnType<typeof raceYearSummary> | null>(null);
  const [target, setTarget] = useState("#nominations");

  useEffect(() => {
    let live = true;
    Promise.all([
      nominationsApi.horseNominations(horseId),
      nominationsApi.horseSchedule(horseId).catch(() => [] as ScheduleItem[]),
      nominationsApi.suggestions(horseId).catch((reason) => {
        if (reason instanceof ApiError && reason.status === 404) return null;
        return { eligible: [], unclear: [], gaps: [] };
      }),
    ])
      .then(([nominations, schedule, suggestions]) => {
        if (!live) return;
        const merged = mergeHorseNominations(horseId, nominations.nominations, schedule);
        const pointed = merged.filter((item) => isPointed(item.status));
        const hasSuggestions = !!suggestions && (suggestions.eligible.length > 0 || suggestions.unclear.length > 0);
        if (!pointed.length && !hasSuggestions) {
          setState("hidden");
          return;
        }
        const rows = assembleRaceYear(schedule, merged);
        const today = todayIso();
        const years = [...new Set(rows.map((row) => Number(row.date.slice(0, 4))).filter((year) => year > 1900))];
        const year = years.includes(Number(today.slice(0, 4))) ? Number(today.slice(0, 4)) : (years.sort()[0] ?? Number(today.slice(0, 4)));
        const summary = raceYearSummary(rows, year, today);
        setSummary({ ...summary, raceCount: new Set(pointed.map((item) => item.raceId).filter(Boolean)).size || summary.raceCount });
        setTarget(pointed.length ? "#race-year" : "#nominations");
        setState("ready");
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 404) setState("hidden");
        else setState("hidden");
      });
    return () => {
      live = false;
    };
  }, [horseId]);

  if (state !== "ready" || !summary) return null;
  const next = summary.next;

  return (
    <a className="nom-year-strip gx-glass" href={target}>
      <span>
        <small>Nominated</small>
        <strong>
          {summary.raceCount} {summary.raceCount === 1 ? "race" : "races"}
        </strong>
      </span>
      <span>
        <small>Next payment</small>
        <strong>
          {next
            ? `${next.raceName} · ${dayLabel(next.date)}${next.amountCents != null ? ` · ${moneyCents(next.amountCents)}` : ""}`
            : "None coming up"}
        </strong>
      </span>
      <span>
        <small>Still owed</small>
        <strong className={summary.owedCents > 0 ? "is-owed" : summary.mailed ? "is-mailed" : "is-paid"}>
          {summary.owedCents > 0 ? moneyCents(summary.owedCents) : summary.mailed ? "Check in the mail" : "All paid up"}
        </strong>
      </span>
    </a>
  );
}
