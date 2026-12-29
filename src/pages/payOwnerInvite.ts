/** Copy for the quiet owner invite on a public pay link. Names this barn only. */

export function payBarnName(invoice: { from?: { name?: string | null } | null; stableName?: string | null }): string {
  const name = (invoice.from?.name || invoice.stableName || "").replace(/\s+/g, " ").trim();
  return name || "this barn";
}

export function payHorseNames(invoice: { lines?: { horseName?: string | null }[] | null }): string[] {
  const names: string[] = [];
  for (const line of invoice.lines ?? []) {
    const name = (line.horseName ?? "").replace(/\s+/g, " ").trim();
    if (!name || name === "—" || names.includes(name)) continue;
    names.push(name);
  }
  return names;
}

/** Unpaid: one quiet line. Paying stays the only action. */
export function unpaidOwnerInvite(barn: string): string {
  return `Keep receipts from ${barn} in one place.`;
}

/** Paid receipt: framed around this barn, never other trainers. */
export function paidOwnerInvite(barn: string, horses: string[]): string {
  if (horses.length === 1) return `Keep this receipt with ${barn}, and follow ${horses[0]}'s updates from this barn.`;
  if (horses.length > 1) return `Keep this receipt with ${barn}, and follow your horses' updates from this barn.`;
  return `Keep this receipt with ${barn}, and follow this barn's updates.`;
}
