import { onAccountChange } from "./accountMemory";

/** Show last-good data immediately; still refresh in the background. */
export const VISIT_FRESH_MS = 20_000;
/** Drop last-good data after this long so a later visit does not revive an old barn. */
export const VISIT_KEEP_MS = 10 * 60_000;

type Entry = { value: unknown; at: number };

const store = new Map<string, Entry>();

onAccountChange(() => store.clear());

function alive(hit: Entry | undefined): hit is Entry {
  if (!hit) return false;
  if (Date.now() - hit.at > VISIT_KEEP_MS) return false;
  return true;
}

/** Last successful value for this visit, including a stale one that should still paint. */
export function peekVisit<T>(key: string): T | undefined {
  if (!key) return undefined;
  const hit = store.get(key);
  if (!alive(hit)) {
    if (hit) store.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function visitIsFresh(key: string): boolean {
  const hit = store.get(key);
  return alive(hit) && Date.now() - hit.at <= VISIT_FRESH_MS;
}

export function rememberVisit<T>(key: string, value: T): void {
  if (!key) return;
  store.set(key, { value, at: Date.now() });
}

export function forgetVisit(key: string): void {
  store.delete(key);
}

export function inventoryVisitKey(stableId: string) {
  return `inventory.${stableId}`;
}

export function billingOverviewVisitKey(stableId: string) {
  return `billing.overview.${stableId}`;
}

export function billingPaymentsVisitKey(stableId: string) {
  return `billing.payments.${stableId}`;
}

export function billingSetupVisitKey(stableId: string) {
  return `billing.setup.${stableId}`;
}

export function workspacePulseVisitKey(stableId: string) {
  return `workspace.pulse.${stableId}`;
}

export function virtualListVisitKey(stableId: string) {
  return `virtual.stable.${stableId}`;
}

export function teamChatsVisitKey(stableId: string) {
  return `team-chats.${stableId}`;
}

export function challengeVisitKey(period: string, breed: string) {
  return `challenge.${period}.${breed}`;
}

export function personalVirtualVisitKey() {
  return "virtual.personal";
}

export function racingFollowsVisitKey() {
  return "my-racing.follows";
}

export function teamTasksVisitKey() {
  return "team-tasks";
}
