/**
 * Match a horse-page sire name to a published Stayblz Stallions listing.
 * Facts come only from stored stallion cards. Missing values stay unknown.
 */
import { AVAILABILITY, feeText, labelOf, money, nameKey } from "../stallions/options";
import type { RaceRecord, StallionCard, StallionProfile } from "../stallions/types";

export type SireStallionMatch = Pick<
  StallionCard,
  "id" | "name" | "breed" | "sire" | "dam" | "damSire" | "feeCurrency" | "feeTerms" | "availability" | "raceRecord" | "status"
> & { fee: number | null | undefined };

export type SireLookupResult = {
  name: string;
  listed: boolean;
  stallion: SireStallionMatch | null;
  matches: SireStallionMatch[];
};

export function sireNameKey(name: string): string {
  return nameKey(name);
}

export function asSireMatch(card: Partial<StallionCard> | Partial<StallionProfile> | null | undefined): SireStallionMatch | null {
  if (!card || typeof card.id !== "string" || typeof card.name !== "string" || !card.name.trim()) return null;
  return {
    id: card.id,
    name: card.name.trim(),
    breed: typeof card.breed === "string" ? card.breed : "",
    sire: typeof card.sire === "string" ? card.sire : "",
    dam: typeof card.dam === "string" ? card.dam : "",
    damSire: typeof card.damSire === "string" ? card.damSire : "",
    fee: typeof card.fee === "number" ? card.fee : card.fee === null ? null : undefined,
    feeCurrency: typeof card.feeCurrency === "string" && card.feeCurrency ? card.feeCurrency : "USD",
    feeTerms: typeof card.feeTerms === "string" ? card.feeTerms : "",
    availability: typeof card.availability === "string" ? card.availability : "",
    raceRecord: card.raceRecord && typeof card.raceRecord === "object" ? card.raceRecord : {},
    status: card.status === "published" || card.status === "draft" || card.status === "hidden" ? card.status : "published",
  };
}

export function pickExactStallions(cards: Array<Partial<StallionCard> | null | undefined>, sireName: string, breed = ""): SireStallionMatch[] {
  const key = sireNameKey(sireName);
  if (!key) return [];
  const seen = new Set<string>();
  const exact = cards
    .map(asSireMatch)
    .filter((card): card is SireStallionMatch => {
      if (!card || seen.has(card.id) || sireNameKey(card.name) !== key || card.status !== "published") return false;
      seen.add(card.id);
      return true;
    });
  const breedKey = breed.trim().toLowerCase().replace(/\s+/g, "_");
  const preferred = breedKey ? exact.filter((card) => card.breed === breedKey || card.breed.replace(/_/g, " ") === breed.trim().toLowerCase()) : [];
  return preferred.length ? preferred : exact;
}

export function sireRecordLabel(record: RaceRecord | null | undefined): string {
  if (!record || record.starts === undefined) return "";
  return `${record.starts} start${record.starts === 1 ? "" : "s"} · ${record.wins ?? 0}-${record.places ?? 0}-${record.shows ?? 0}`;
}

export function sireEarningsLabel(record: RaceRecord | null | undefined): string {
  if (!record || record.earnings === undefined || record.earnings === null) return "";
  return money(record.earnings, record.currency ?? "USD");
}

export function sireFeeLabel(stallion: Pick<SireStallionMatch, "fee" | "feeCurrency">): string {
  if (stallion.fee === undefined) return "";
  return feeText({ fee: stallion.fee, feeCurrency: stallion.feeCurrency });
}

export function sireAvailabilityLabel(availability: string): string {
  if (!availability) return "";
  return labelOf(AVAILABILITY, availability);
}

export function sireFacts(stallion: SireStallionMatch): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  if (stallion.sire.trim()) rows.push({ label: "Sire", value: stallion.sire.trim() });
  if (stallion.dam.trim()) rows.push({ label: "Dam", value: stallion.dam.trim() });
  if (stallion.damSire.trim()) rows.push({ label: "Dam sire", value: stallion.damSire.trim() });
  const record = sireRecordLabel(stallion.raceRecord);
  if (record) rows.push({ label: "Race record", value: record });
  else rows.push({ label: "Race record", value: "Not on file" });
  const earnings = sireEarningsLabel(stallion.raceRecord);
  if (earnings) rows.push({ label: "Lifetime earnings", value: earnings });
  else rows.push({ label: "Lifetime earnings", value: "Not on file" });
  rows.push({ label: "Stud fee", value: sireFeeLabel(stallion) || "Not on file" });
  const standing = sireAvailabilityLabel(stallion.availability);
  if (standing) rows.push({ label: "Standing", value: standing });
  return rows;
}
