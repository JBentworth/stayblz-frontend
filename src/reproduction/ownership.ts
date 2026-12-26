export type OwnershipFilter = "all" | "stable" | "client";

export function clientBadgeLabel(ownership: string | null | undefined, clientName?: string | null): string {
  if (ownership !== "client") return "";
  const name = (clientName ?? "").trim();
  return name ? `Client · ${name}` : "Client Mare";
}

export function matchesOwnership(ownership: string | null | undefined, filter: OwnershipFilter): boolean {
  if (filter === "all") return true;
  if (filter === "client") return ownership === "client";
  return ownership !== "client";
}

export function mareMatchesOwnership(
  mare: { ownership?: string | null } | null | undefined,
  filter: OwnershipFilter,
): boolean {
  if (filter === "all") return true;
  return matchesOwnership(mare?.ownership, filter);
}
