/**
 * What this device keeps for the person using it (their dashboard's last answers, a remembered signature, AI results).
 * It is dropped when they log out and when a different account signs in, so the next person on a shared computer never
 * sees it. Drafts and settings stored under the account's own id are not touched here (see ui/useDraft.ts).
 */
const OWNER = "stayblz.account-owner";
const SCOUT_RULES = "stayblz.claimGame.scoutRules";
const SESSION_PREFIXES = ["stayblz.load.", "stayblz.ai.", "stayblz.breeding-agent.", "stayblz.tv-alert-pending", "stayblz.listReturn", "stayblz.claimGame.entriesSearch", "stayblz.myHorses."];
const LOCAL_KEYS = [
  "stayblz.signature",
  "stayblz.nominations.reminder-ui",
  SCOUT_RULES,
  "stayblz.tv-alerts",
  "stayblz.ai.matches.v1",
  "stayblz.ai.orb-welcome",
  "stayblz.session.user",
];

const clearers = new Set<() => void>();
/** For data a module keeps in memory: called when the account on this device changes. */
export function onAccountChange(clear: () => void) {
  clearers.add(clear);
}

export function clearAccountMemory() {
  for (const clear of clearers) clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key && SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) sessionStorage.removeItem(key);
    }
    for (const key of LOCAL_KEYS) localStorage.removeItem(key);
    localStorage.removeItem(OWNER);
  } catch {
    /* Storage blocked: nothing was kept. */
  }
}

/** Call before showing an account: anything another account left behind goes first. */
export function claimAccountMemory(accountId: string) {
  try {
    const owner = localStorage.getItem(OWNER);
    if (owner === accountId) return;
    // An older version of the app didn't write down whose data this was; one refresh of it costs nothing.
    // Two harmless things stay then: the "alert me" a guest tapped just before signing in, and Claim Game's scout rules.
    const pendingAlert = owner ? null : sessionStorage.getItem("stayblz.tv-alert-pending");
    const scoutRules = owner ? null : localStorage.getItem(SCOUT_RULES);
    clearAccountMemory();
    if (pendingAlert) sessionStorage.setItem("stayblz.tv-alert-pending", pendingAlert);
    if (scoutRules) localStorage.setItem(SCOUT_RULES, scoutRules);
    localStorage.setItem(OWNER, accountId);
  } catch {
    /* Storage blocked: nothing was kept. */
  }
}
