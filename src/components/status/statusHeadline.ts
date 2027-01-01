import type { ServerSide } from "./speedRules";

export type StatusCheck = {
  online: boolean;
  server: "checking" | "up" | "slow" | "down";
  database: "ok" | "slow" | "down" | null;
  ok: boolean | null;
  side: ServerSide;
  stallionsState?: string | null;
  claimGameState?: string | null;
};

const ERROR_DEGRADED = 5;
const SLOW_TAIL_MS = 5000;
const SLOW_TYPICAL_MS = 1500;

/** Headline for /status. Never says everything is working when the numbers on the page show errors or severe delay. */
export function statusHeadline(check: StatusCheck): { tone: "good" | "warn" | "bad" | "wait"; title: string; text: string } {
  if (!check.online) {
    return { tone: "bad", title: "You're offline", text: "Your device has no internet connection, so Stayblz can't load anything new." };
  }
  if (check.server === "checking") {
    return { tone: "wait", title: "Checking Stayblz…", text: "This takes a few seconds." };
  }
  if (check.server === "down" || check.ok === false) {
    return {
      tone: "bad",
      title: "Stayblz isn't answering",
      text: "Your internet works, but our server didn't answer. It may be restarting or down for a short while. This page checks again every 30 seconds.",
    };
  }
  if (check.database === "down") {
    return { tone: "bad", title: "Stayblz is having trouble", text: "The server is up but can't reach its database, so most pages won't load. Please try again soon." };
  }
  const errors = check.side.errorPercent;
  const slowTail = check.side.slowMs;
  const typical = check.side.typicalMs;
  const erroring = errors != null && errors >= ERROR_DEGRADED;
  const latent = (slowTail != null && slowTail >= SLOW_TAIL_MS) || (typical != null && typical > SLOW_TYPICAL_MS);
  const stallionsDown = check.stallionsState === "failing";
  const claimGameDown = check.claimGameState === "failing";
  if (erroring || latent || (check.database != null && check.database !== "ok") || check.server === "slow" || stallionsDown || claimGameDown) {
    const bits: string[] = [];
    if (erroring) bits.push(`${errors}% of recent requests failed on our side`);
    if (latent && slowTail != null) bits.push(`the slowest 1 in 20 answers took ${(slowTail / 1000).toFixed(1)} s`);
    else if (latent && typical != null) bits.push(`typical answers took ${(typical / 1000).toFixed(1)} s`);
    if (check.database === "slow") bits.push("the database is slow");
    if (check.server === "slow") bits.push("this check was slower than usual");
    if (stallionsDown) bits.push("Stallions is not answering");
    if (claimGameDown) bits.push("Claim Game is not answering");
    return {
      tone: "warn",
      title: "Service degraded",
      text: bits.length
        ? `Stayblz is experiencing slowdowns or errors. ${bits.join(". ")}.`
        : "Stayblz is experiencing slowdowns or errors. The numbers on this page are the current reading.",
    };
  }
  return { tone: "good", title: "Everything's working", text: "If something still isn't loading for you, try the steps under \"Still stuck?\"." };
}
