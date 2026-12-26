/**
 * public/boot.js can start Claim Game status and picks while the app files are
 * still downloading. The first matching GET reuses that answer.
 */
type PrimedPicks = { path: string; body: Promise<unknown> };

function holder() {
  return window as unknown as {
    __stayblzClaimStatus?: Promise<unknown>;
    __stayblzClaimPicks?: PrimedPicks;
  };
}

export function takePrimedClaimGet(path: string): Promise<unknown> | null {
  if (typeof window === "undefined") return null;
  const bag = holder();
  if (path === "/api/claim-game/status" && bag.__stayblzClaimStatus) {
    const pending = bag.__stayblzClaimStatus;
    delete bag.__stayblzClaimStatus;
    return pending.then((body) => (body == null ? Promise.reject(new Error("primed claim status missed")) : body));
  }
  if (path.startsWith("/api/claim-game/picks") && bag.__stayblzClaimPicks?.path === path) {
    const pending = bag.__stayblzClaimPicks.body;
    delete bag.__stayblzClaimPicks;
    return pending.then((body) => (body == null ? Promise.reject(new Error("primed claim picks missed")) : body));
  }
  return null;
}
