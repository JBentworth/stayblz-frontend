import type { AiExplainRequest } from "../ai/explain";
import type { ClaimEntry } from "./parse";

/**
 * Ask Stayblz AI to explain one Claim Game horse's claiming value and risks.
 * POST /api/ai/claim-value. The server reads the saved claim-value record.
 * This request does not send earnings, black type, or vet findings.
 * See docs/claim-value.md.
 */

const LIMIT = "Draft for review. Stayblz AI explains this horse's claiming value and risks from the saved Claim Game record. It is not a claim recommendation.";

function shareId(entry: ClaimEntry): string {
  const match = /\/h\/([^/?#]+)/.exec(entry.profilePath.trim());
  if (!match?.[1]) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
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
  const body: Record<string, unknown> = { horseName, source: "claim-game" };
  const horseId = shareId(entry);
  const claimEntryId = (entry.valueEntryId || entry.id).trim();
  if (horseId) body.horseId = horseId;
  if (claimEntryId) body.claimEntryId = claimEntryId;
  return {
    horseName,
    endpoint: "/api/ai/claim-value",
    body,
    workflowLabel: "Claiming value",
    limit: LIMIT,
  };
}
