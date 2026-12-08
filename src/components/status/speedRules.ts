/** The speed check's rules: what counts as fast, and whose side is slow. No network or browser here, so they are tested directly. */
export interface Measured {
  /** Round trip to the website, ms (middle of three). null = failed. */
  siteMs: number | null;
  /** Round trip to the Stayblz server, ms (middle of three). null = failed. */
  apiMs: number | null;
  /** Download speed in megabits per second. null = failed. */
  downMbps: number | null;
}
/** What the server says about itself (/api/status). */
export interface ServerSide {
  database: "ok" | "slow" | "down" | null;
  databaseMs: number | null;
  typicalMs: number | null;
  slowMs: number | null;
  busyMs: number | null;
  errorPercent: number | null;
}
export type Rating = "good" | "ok" | "slow" | "none";
export type Verdict = "good" | "you" | "us" | "both" | "offline" | "unreachable";

const rate = (value: number | null, good: number, ok: number, higherIsBetter = false): Rating =>
  value === null ? "none" : higherIsBetter ? (value >= good ? "good" : value >= ok ? "ok" : "slow") : value <= good ? "good" : value <= ok ? "ok" : "slow";
export const rateSite = (ms: number | null) => rate(ms, 300, 800);
export const rateDownload = (mbps: number | null) => rate(mbps, 5, 1.5, true);
/** The server's own share of the answer time: what is left after the trip to the website. */
export const serverShare = (m: Measured) => (m.apiMs === null ? null : Math.max(0, m.apiMs - (m.siteMs ?? 0)));
export const rateServer = (m: Measured) => rate(serverShare(m), 700, 1500);
export const rateDatabase = (ms: number | null) => rate(ms, 400, 1500);
export const rateTypical = (ms: number | null) => rate(ms, 500, 1500);

/** Whose side is slow. Pure, so the same rules can be tested without a network. */
export function verdictFor(online: boolean, m: Measured, server: ServerSide): Verdict {
  if (!online) return "offline";
  if (m.siteMs === null && m.apiMs === null) return "unreachable";
  const you = rateSite(m.siteMs) === "slow" || rateDownload(m.downMbps) === "slow";
  const us =
    m.apiMs === null ||
    rateServer(m) === "slow" ||
    server.database === "down" ||
    server.database === "slow" ||
    rateDatabase(server.databaseMs) === "slow" ||
    rateTypical(server.typicalMs) === "slow";
  return you && us ? "both" : you ? "you" : us ? "us" : "good";
}
