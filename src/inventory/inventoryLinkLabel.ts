import type { InventoryItem } from "../types";

function ownerClaimSuffix(value: InventoryItem["ownerClaim"]): string | null {
  if (!value) return null;
  if (value === "registry_documented" || value === "verified") return "Registry papers on file";
  if (value === "claim_pending" || value === "claimed_pending") return "Claim pending";
  if (value === "held") return "Held for review";
  if (value === "rejected") return "Rejected";
  if (value === "unverified") return "Unverified";
  return null;
}

/** Client horses sent by an owner keep "Sent by owner". Stable-owned links say they came from My horses. */
export function inventoryLinkLabel(
  item: Pick<InventoryItem, "ownerHorseId" | "ownership" | "ownerClaim">,
): string | null {
  if (!item.ownerHorseId) return null;
  if (item.ownership === "client") {
    const claim = ownerClaimSuffix(item.ownerClaim);
    return claim ? `Sent by owner · ${claim}` : "Sent by owner";
  }
  return "Linked to My horses";
}
