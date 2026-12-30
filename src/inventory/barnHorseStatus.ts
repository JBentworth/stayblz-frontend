/** Barn horse statuses on Add / Edit horse. Tracking statuses stay a separate fixed list. */

export const BARN_STATUS_MAX = 40;

export const BARN_HORSE_STATUSES = ["Active", "In training", "Resting", "Breeding", "For sale", "Retired"] as const;

export const ADD_BARN_STATUS = "__add_barn_status__";

export function tidyBarnStatus(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, BARN_STATUS_MAX);
}

export function barnStatusKey(value: string): string {
  return tidyBarnStatus(value).toLowerCase();
}

/** Reuse a listed status when the typed text matches it, ignoring case. */
export function matchBarnStatus(value: string, known: readonly string[]): string {
  const tidy = tidyBarnStatus(value);
  if (!tidy) return "";
  const key = tidy.toLowerCase();
  return known.find((status) => barnStatusKey(status) === key) ?? tidy;
}

export function barnStatusChoices(current: string, barnStatuses: readonly string[]): string[] {
  const seen = new Set<string>();
  const choices: string[] = [];
  const add = (status: string) => {
    const tidy = tidyBarnStatus(status);
    if (!tidy) return;
    const key = tidy.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    choices.push(tidy);
  };
  for (const status of BARN_HORSE_STATUSES) add(status);
  for (const status of barnStatuses) add(status);
  add(current);
  return choices;
}

export function barnStatusesFromHorses(horses: readonly { status?: string | null }[]): string[] {
  return barnStatusChoices(
    "",
    horses.map((horse) => horse.status ?? ""),
  ).filter((status) => !BARN_HORSE_STATUSES.some((builtIn) => barnStatusKey(builtIn) === barnStatusKey(status)));
}

export function barnStatusChip(status: string): string {
  switch (barnStatusKey(status)) {
    case "active":
    case "in training":
      return "chip green";
    case "resting":
    case "for sale":
    case "breeding":
      return "chip amber";
    default:
      return "chip grey";
  }
}

export function barnStatusTone(status: string): "racing" | "training" | "resting" | "injured" | "retired" | "for_sale" | "breeding" {
  const key = barnStatusKey(status);
  if (key === "in training" || key === "training") return "training";
  if (key === "resting") return "resting";
  if (key === "injured") return "injured";
  if (key === "retired") return "retired";
  if (key === "for sale" || key === "for_sale") return "for_sale";
  if (key === "breeding") return "breeding";
  if (key === "active" || key === "racing") return "racing";
  return "resting";
}

export function extraBarnStatusFilters(horses: readonly { status?: string | null }[]): { id: string; label: string }[] {
  const extras: { id: string; label: string }[] = [];
  const seen = new Set(["active", "retired"]);
  for (const horse of horses) {
    const label = tidyBarnStatus(horse.status ?? "");
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    extras.push({ id: `status:${label}`, label });
  }
  return extras;
}

export function matchesBarnStatusFilter(status: string, filter: string): boolean {
  if (filter === "all" || filter === "client" || filter === "stable") return true;
  const key = barnStatusKey(status);
  if (filter === "active") return key === "active";
  if (filter === "retired") return key === "retired";
  if (filter.startsWith("status:")) return key === barnStatusKey(filter.slice(7));
  return true;
}
