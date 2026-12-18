import type { AiExplainRequest } from "../ai/explain";
import type { ClaimEntry } from "./parse";

/**
 * POST /api/ai/claim-value. The server loads the saved row.
 * Earnings, black type, and vet findings are not sent.
 * See docs/claim-value.md.
 */

const LIMIT = "Draft for review. Stayblz AI explains this horse's claiming value and risks from the saved Claim Game record. It is not a claim recommendation.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function shareId(entry: ClaimEntry): string {
  const match = /\/h\/([^/?#]+)/.exec(entry.profilePath.trim());
  if (!match?.[1]) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function uuid(value: string): string {
  const trimmed = value.trim();
  return UUID.test(trimmed) ? trimmed : "";
}

export function claimExplain(entry: ClaimEntry): AiExplainRequest {
  const horseName = entry.horseName.trim();
  if (!horseName) {
    return {
      horseName: "This horse",
      endpoint: "",
      body: {},
      workflowLabel: "Claiming value",
      limit: "This card has no horse name. Nothing was sent to Stayblz AI.",
    };
  }
  const body: Record<string, unknown> = { horseName };
  const entryId = uuid(entry.valueEntryId) || uuid(entry.id);
  const horseId = shareId(entry);
  const raceDate = /^(\d{4}-\d{2}-\d{2})/.exec(entry.raceDate.trim())?.[1] ?? "";
  const trackName = entry.track.trim();
  if (entryId) body.entryId = entryId;
  if (horseId) body.horseId = horseId;
  if (raceDate) body.raceDate = raceDate;
  if (trackName && trackName.length <= 120) body.trackName = trackName;
  return {
    horseName,
    endpoint: "/api/ai/claim-value",
    body,
    workflowLabel: "Claiming value",
    limit: LIMIT,
  };
}
