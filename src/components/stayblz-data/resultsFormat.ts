import { APP_LOCALE } from "../../appTime";
import { shiftDate } from "../racing/format";
import type { ResultRaceChart, ResultWinner } from "./resultsApi";

/** Day heading: Today, Yesterday, or Sat, Dec 19. */
export function resultsDayHeading(iso: string, today: string) {
  if (iso === today) return "Today";
  if (iso === shiftDate(today, -1)) return "Yesterday";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(APP_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Pill label: Today, Yesterday, or Sat Dec 19. */
export function resultsDayPill(iso: string, today: string) {
  if (iso === today) return "Today";
  if (iso === shiftDate(today, -1)) return "Yesterday";
  return new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString(APP_LOCALE, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .replace(",", "");
}

export function breedLabel(breed: string | null | undefined, raceCode: string | null | undefined) {
  const raw = (breed ?? "").trim().toLowerCase();
  if (raw === "quarter horse" || raw === "quarter_horse") return "Quarter Horse";
  if (raw === "standardbred" || raceCode === "harness") return "Harness";
  if (raw === "thoroughbred" || raceCode === "gallops") return "Thoroughbred";
  if (raceCode === "greyhounds") return "Greyhound";
  return raw ? raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
}

export function countryLabel(country: string | null | undefined) {
  if (country === "ca" || country === "can") return "Canada";
  if (country === "us" || country === "usa") return "United States";
  return "";
}

export function winnerStripText(winners: ResultWinner[] | undefined, limit = 8) {
  const labels = (winners ?? []).map((row) => row.label).filter(Boolean);
  if (!labels.length) return "";
  if (labels.length <= limit) return labels.join(" · ");
  return `${labels.slice(0, limit).join(" · ")} …`;
}

export function raceFacts(race: ResultRaceChart) {
  return [race.distance, race.surface, race.trackCondition, race.purse].filter(Boolean).join(" · ");
}

export function topThree(race: ResultRaceChart) {
  return (race.finishingOrder ?? []).filter((row) => row.finish != null && row.finish >= 1 && row.finish <= 3);
}

export function payoutFor(race: ResultRaceChart, horse: string) {
  return (race.wpsPayouts ?? []).find((row) => row.horse === horse) ?? null;
}
