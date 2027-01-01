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
    const track = first(params, ["track"]);
    const race = first(params, ["raceNumber", "race"]);
    const date = first(params, ["date"]);
    const horse = first(params, ["horse"]);
    const next = new URLSearchParams();
    if (track) next.set("track", track);
    if (race && /^\d+$/.test(race)) next.set("race", race);
    if (date) next.set("date", date);
    if (horse) next.set("horse", horse);
    next.set("briefing", "1");
    return `/stayblz-data?${next.toString()}`;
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
    const params = new URLSearchParams();
    if (next.track) params.set("track", next.track);
    const race = next.raceNumber || next.race;
    if (race && /^\d+$/.test(race)) params.set("race", race);
    if (next.date) params.set("date", next.date);
    if (next.horse) params.set("horse", next.horse);
    params.set("briefing", "1");
    return `/stayblz-data?${params.toString()}`;
  }
  return AI_UNLOCK;
}
