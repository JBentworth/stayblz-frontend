import { addZoneDays, zoneDateInput } from "../../../appTime";
import { dateText, type Invoice } from "../billingApi";
import type { HorseOwners } from "./stableBillingApi";

export type ClientHorse = { horseId: string; name: string; shareBps: number | null; billed: boolean };

/** Usual barn terms: merchant days when set, otherwise the Settings default of 15. */
export function usualTermsDays(termsDays: number | null | undefined) {
  return Number.isInteger(termsDays) && (termsDays as number) >= 0 ? (termsDays as number) : 15;
}

/** Calendar due date the usual terms produce, in Utah time. */
export function usualDueOn(termsDays: number | null | undefined, now: number = Date.now()) {
  return zoneDateInput(addZoneDays(now, usualTermsDays(termsDays)));
}

export function usualDueHint(termsDays: number | null | undefined, dueOn: string, now: number = Date.now()) {
  const days = usualTermsDays(termsDays);
  const usual = usualDueOn(days, now);
  if (dueOn) return `Due ${dateText(dueOn)}.`;
  const dayWord = days === 1 ? "1 day" : `${days} days`;
  return `Leave blank to use your usual terms: due ${dateText(usual)} (${dayWord}).`;
}

export function clientOwesNote(name: string, owed: number | null | undefined) {
  if (!owed || owed <= 0) return "";
  return `${name} still owes ${formatOwed(owed)}.`;
}

function formatOwed(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** Horses this client owns, then horses they were billed for, then everyone else. */
export function horsesForPicker(horses: HorseOwners[], clientId: string, billed: { horseId: string; name: string }[] = []) {
  const billedIds = new Set(billed.map((h) => h.horseId).filter(Boolean));
  const rank = (horse: HorseOwners) => {
    if (clientId && horse.owners.some((o) => o.clientId === clientId)) return 0;
    if (billedIds.has(horse.id)) return 1;
    return 2;
  };
  return [...horses].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function horsePickerGroup(horse: HorseOwners, clientId: string, billedIds: Set<string>) {
  if (clientId && horse.owners.some((o) => o.clientId === clientId)) return "This client's horses";
  if (billedIds.has(horse.id)) return "Horses billed to this client";
  return clientId ? "Other horses" : "";
}

/** Owned horses plus any horse named on this client's invoices. */
export function horsesOnClientPage(
  owned: { horseId: string; name: string; shareBps: number }[],
  invoices: Pick<Invoice, "lines">[],
): ClientHorse[] {
  const rows = new Map<string, ClientHorse>();
  for (const horse of owned) {
    rows.set(horse.horseId, { horseId: horse.horseId, name: horse.name, shareBps: horse.shareBps, billed: false });
  }
  for (const invoice of invoices) {
    for (const line of invoice.lines ?? []) {
      const horseId = line.horseId || "";
      const name = (line.horseName || "").trim();
      if (!horseId && !name) continue;
      const key = horseId || `name:${name.toLowerCase()}`;
      const current = rows.get(horseId) ?? rows.get(key);
      if (current) {
        current.billed = true;
        if (!current.name && name) current.name = name;
        continue;
      }
      rows.set(key, { horseId: horseId || key, name: name || "Horse", shareBps: null, billed: true });
    }
  }
  return [...rows.values()];
}

export function invoicesNeedLines(invoices: Pick<Invoice, "id" | "lines">[]) {
  return invoices.some((invoice) => invoice.lines == null);
}
