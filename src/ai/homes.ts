import { cleanPrefill, type ToolId } from "./contract";

/** Stayblz AI plan, consent, and payment live with the rest of billing. */
export const AI_PLAN_HOME = "/billing";
export const AI_UNLOCK = "/billing?stayblzAi=1";
export const AI_METHODS = `/billing/methods?returnTo=${encodeURIComponent("/billing?stayblzAi=1")}`;

function first(params: URLSearchParams, keys: string[]): string {
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) return value;
  }
  return "";
}

/** Keep race, meeting, and horse ids on the Stayblz Data briefing redirect. */
export function raceBriefingHome(input: {
  track?: string;
  race?: string;
  raceNumber?: string;
  date?: string;
  horse?: string;
  raceId?: string;
  meeting?: string;
  meetingId?: string;
}): string {
  const next = new URLSearchParams();
  const track = (input.track ?? "").trim();
  const raceNumber = (input.raceNumber ?? "").trim();
  const race = (input.race ?? "").trim();
  const date = (input.date ?? "").trim();
  const horse = (input.horse ?? "").trim();
  const raceId = (input.raceId ?? "").trim();
  const meeting = (input.meeting || input.meetingId || "").trim();
  if (track) next.set("track", track);
  if (raceNumber && /^\d+$/.test(raceNumber)) next.set("race", raceNumber);
  else if (race && /^\d+$/.test(race)) next.set("race", race);
  if (date) next.set("date", date);
  if (horse) next.set("horse", horse);
  if (raceId) next.set("raceId", raceId);
  if (meeting) next.set("meeting", meeting);
  next.set("briefing", "1");
  return `/stayblz-data?${next.toString()}`;
}

/** Old `/ai` links, including `?tool=` deep links, land on the page where that work already happens. */
export function aiHomeFromSearch(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tool = (params.get("tool") ?? "").trim();
  if (tool === "stallion-match") return "";
  if (tool === "note-to-invoice") return "/workspace/billing/invoices/new?from=note";
  if (tool === "barn-copilot") return "/dashboard?ask=1";
  if (tool === "listing") return "/marketplace";
  if (tool === "sale-hip") {
    const saleId = first(params, ["saleId"]);
    const hipId = first(params, ["hipId"]);
    if (saleId && hipId) return `/auctions/${encodeURIComponent(saleId)}?hip=${encodeURIComponent(hipId)}`;
    if (saleId) return `/auctions/${encodeURIComponent(saleId)}`;
    return "/auctions";
  }
  if (tool === "race-briefing") {
    return raceBriefingHome({
      track: first(params, ["track"]),
      race: first(params, ["race"]),
      raceNumber: first(params, ["raceNumber"]),
      date: first(params, ["date"]),
      horse: first(params, ["horse"]),
      raceId: first(params, ["raceId"]),
      meeting: first(params, ["meeting"]),
      meetingId: first(params, ["meetingId"]),
    });
  }
  if (params.get("stayblzAi") === "1") return AI_UNLOCK;
  return "/dashboard?ask=1";
}

/** In-app launch target when the Stayblz AI drawer is not used. */
export function toolHome(tool: ToolId, prefill: Record<string, string> = {}): string {
  const next = cleanPrefill(prefill);
  if (tool === "stallion-match") {
    const params = new URLSearchParams({ tool });
    for (const [key, value] of Object.entries(next)) {
      if (key === "source" || key === "note") continue;
      params.set(key, value.slice(0, 180));
    }
    return `/ai?${params.toString()}`;
  }
  if (tool === "note-to-invoice") return "/workspace/billing/invoices/new?from=note";
  if (tool === "barn-copilot") return "/dashboard?ask=1";
  if (tool === "listing") return "/marketplace";
  if (tool === "sale-hip") {
    const saleId = next.saleId?.trim();
    const hipId = next.hipId?.trim();
    if (saleId && hipId) return `/auctions/${encodeURIComponent(saleId)}?hip=${encodeURIComponent(hipId)}`;
    if (saleId) return `/auctions/${encodeURIComponent(saleId)}`;
    return "/auctions";
  }
  if (tool === "race-briefing") {
    return raceBriefingHome(next);
  }
  return AI_UNLOCK;
}
