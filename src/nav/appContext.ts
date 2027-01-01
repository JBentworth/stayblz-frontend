import type { Stable } from "../workspace";

export type ContextKind = "personal" | "business" | "partnership";

export type AppContextChoice = {
  id: string;
  kind: ContextKind;
  label: string;
  stableId: string | null;
};

const PARTNERSHIP = /\b(partnership|syndicate|club)\b/i;

/** GET /api/workspaces may later send kind. Until then, partnership-like names group separately. */
export function stableKind(stable: Stable & { kind?: string }): ContextKind {
  const kind = (stable.kind ?? "").trim().toLowerCase();
  if (kind === "partnership" || kind === "syndicate") return "partnership";
  if (PARTNERSHIP.test(stable.name)) return "partnership";
  return "business";
}

export function contextChoices(stables: Array<Stable & { kind?: string }>): AppContextChoice[] {
  const personal: AppContextChoice = { id: "personal", kind: "personal", label: "Personal", stableId: null };
  const rest = stables.map((stable) => ({
    id: stable.id,
    kind: stableKind(stable),
    label: stable.name,
    stableId: stable.id,
  }));
  return [personal, ...rest];
}

export function contextStorageKey(userId: string) {
  return `stayblz.context.${userId}`;
}

export function readSavedContext(userId: string): string {
  if (!userId) return "personal";
  try {
    return localStorage.getItem(contextStorageKey(userId)) || "";
  } catch {
    return "";
  }
}

export function writeSavedContext(userId: string, id: string) {
  if (!userId) return;
  try {
    localStorage.setItem(contextStorageKey(userId), id);
  } catch {
    /* The last context is optional. */
  }
}

export function resolveContext(choices: AppContextChoice[], saved: string, stables: Stable[]): AppContextChoice {
  const match = choices.find((choice) => choice.id === saved);
  if (match) return match;
  if (stables[0]) return choices.find((choice) => choice.stableId === stables[0].id) ?? choices[0];
  return choices[0];
}

const BARN_PREFIXES = ["/workspace", "/inventory", "/tracker", "/team-messages", "/stables"];

/** Barn pages that belong to a business or partnership workspace. */
export function isBarnPath(path: string) {
  return BARN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Where to land after the switcher changes context, so a barn URL cannot bounce Personal back. */
export function pageForContextSwitch(nextId: string, path: string): string | null {
  if (nextId === "personal") {
    if (path === "/inventory" || path.startsWith("/inventory/")) return "/account/horses";
    if (isBarnPath(path)) return "/dashboard";
    return null;
  }
  if (path === "/account/horses" || path.startsWith("/account/horses/")) return "/inventory";
  return null;
}

const BARN_ROLES = new Set(["owner", "trainer", "assistant_trainer", "breeder", "staff"]);

/** Casual members with no barn stay on Personal. After they join a barn, the last choice wins; otherwise the barn opens. */
export function defaultContextId(racingRole: string | undefined, stables: Stable[], saved: string): string {
  if (saved === "personal" || stables.some((stable) => stable.id === saved)) return saved;
  if (!stables.length) return "personal";
  const role = typeof racingRole === "string" ? racingRole.trim() : "";
  if (!role || BARN_ROLES.has(role) || role === "fan") return stables[0].id;
  return stables[0].id;
}

/**
 * The sidebar names the barn Barn Office is using. Personal stays personal.
 * A `?stable=` link can change the active barn without touching the saved context.
 */
export function alignedContextId(saved: string, activeStableId: string | null, stables: Stable[]): string {
  if (saved === "personal") return "personal";
  if (activeStableId && stables.some((stable) => stable.id === activeStableId)) return activeStableId;
  return defaultContextId(undefined, stables, saved);
}
