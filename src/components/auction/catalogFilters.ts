import { sexLabel, textOf } from "./format";
import type { SaleHip } from "./types";

export type CatalogSort = "hip" | "sire" | "dam" | "price-desc" | "price-asc";
export type SaleStatusFilter = "" | "upcoming" | "sold" | "rna" | "withdrawn";

export type CatalogFilterState = {
  q: string;
  sires: string[];
  dams: string[];
  damsires: string[];
  coveringSires: string[];
  consignors: string[];
  sexes: string[];
  years: number[];
  sessions: string[];
  status: SaleStatusFilter;
};

export const EMPTY_CATALOG_FILTERS: CatalogFilterState = {
  q: "",
  sires: [],
  dams: [],
  damsires: [],
  coveringSires: [],
  consignors: [],
  sexes: [],
  years: [],
  sessions: [],
  status: "",
};

export const SEX_ORDER = ["mare", "filly", "colt", "gelding", "horse"] as const;
export const SALE_STATUS_OPTIONS: { id: SaleStatusFilter; label: string }[] = [
  { id: "", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "sold", label: "Sold" },
  { id: "rna", label: "RNA" },
  { id: "withdrawn", label: "Withdrawn" },
];

export const CATALOG_SORTS: { id: CatalogSort; label: string }[] = [
  { id: "hip", label: "Hip #" },
  { id: "sire", label: "Sire" },
  { id: "dam", label: "Dam" },
  { id: "price-desc", label: "Hammer Price high-to-low" },
  { id: "price-asc", label: "Hammer Price low-to-high" },
];

export type FacetOption = { value: string; label: string; count: number };

export type CatalogFacets = {
  sires: FacetOption[];
  dams: FacetOption[];
  damsires: FacetOption[];
  coveringSires: FacetOption[];
  consignors: FacetOption[];
  sexes: FacetOption[];
  years: FacetOption[];
  sessions: FacetOption[];
  hasDamsire: boolean;
  hasCoveringSire: boolean;
  hasSession: boolean;
};

export function coveringSireOf(hip: SaleHip): string {
  return textOf(hip.covering_sire);
}

export function sexKey(value: unknown): string {
  const raw = textOf(value).toLowerCase().replace(/[_-]+/g, " ");
  if (!raw) return "";
  if (raw === "mare" || raw === "broodmare" || raw === "m") return "mare";
  if (raw === "filly" || raw === "f") return "filly";
  if (raw === "colt" || raw === "c") return "colt";
  if (raw === "gelding" || raw === "g") return "gelding";
  if (raw === "horse" || raw === "stallion" || raw === "ridgling" || raw === "h") return "horse";
  return raw;
}

export function sexFilterLabel(value: string): string {
  if (value === "mare") return "Mare";
  if (value === "filly") return "Filly";
  if (value === "colt") return "Colt";
  if (value === "gelding") return "Gelding";
  if (value === "horse") return "Horse";
  return sexLabel(value);
}

export function saleStatusKey(hip: SaleHip): Exclude<SaleStatusFilter, ""> {
  const key = textOf(hip.status).toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "sold" || key === "private_sale" || key === "private") return "sold";
  if (key === "rna") return "rna";
  if (key === "out" || key === "withdrawn" || key === "scratched" || key === "out_of_sale") return "withdrawn";
  return "upcoming";
}

export function saleStatusLabel(status: SaleStatusFilter): string {
  return SALE_STATUS_OPTIONS.find((item) => item.id === status)?.label ?? "All";
}

function nameKey(value: unknown): string {
  return textOf(value);
}

function countNames(hips: SaleHip[], read: (hip: SaleHip) => string): FacetOption[] {
  const counts = new Map<string, number>();
  for (const hip of hips) {
    const value = read(hip);
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: "base" }))
    .map(([value, count]) => ({ value, label: value, count }));
}

export function catalogFacets(hips: SaleHip[]): CatalogFacets {
  const sexes = new Map<string, number>();
  const years = new Map<number, number>();
  for (const hip of hips) {
    const sex = sexKey(hip.sex);
    if (sex) sexes.set(sex, (sexes.get(sex) ?? 0) + 1);
    if (hip.foaling_year && Number.isFinite(hip.foaling_year)) {
      years.set(hip.foaling_year, (years.get(hip.foaling_year) ?? 0) + 1);
    }
  }
  const sexOptions = [...sexes.entries()]
    .sort((a, b) => {
      const ai = SEX_ORDER.indexOf(a[0] as (typeof SEX_ORDER)[number]);
      const bi = SEX_ORDER.indexOf(b[0] as (typeof SEX_ORDER)[number]);
      if (ai === -1 && bi === -1) return a[0].localeCompare(b[0]);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    })
    .map(([value, count]) => ({ value, label: sexFilterLabel(value), count }));
  const yearOptions = [...years.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, count]) => ({ value: String(year), label: String(year), count }));
  const damsires = countNames(hips, (hip) => nameKey(hip.damsire));
  const coveringSires = countNames(hips, coveringSireOf);
  const sessions = countNames(hips, (hip) => nameKey(hip.session));
  return {
    sires: countNames(hips, (hip) => nameKey(hip.sire)),
    dams: countNames(hips, (hip) => nameKey(hip.dam)),
    damsires,
    coveringSires,
    consignors: countNames(hips, (hip) => nameKey(hip.consignor)),
    sexes: sexOptions,
    years: yearOptions,
    sessions,
    hasDamsire: damsires.length > 0,
    hasCoveringSire: coveringSires.length > 0,
    hasSession: sessions.length > 0,
  };
}

function matchesQuery(hip: SaleHip, q: string): boolean {
  if (!q) return true;
  const hay = [
    hip.hip,
    hip.horse_name,
    hip.sire,
    hip.dam,
    hip.damsire,
    coveringSireOf(hip),
    hip.consignor,
    hip.sex,
    hip.session,
    hip.foaling_year,
    hip.color,
  ]
    .map((part) => textOf(part).toLowerCase())
    .join(" ");
  return q.split(/\s+/).filter(Boolean).every((token) => hay.includes(token));
}

function inList(selected: string[], value: string): boolean {
  if (!selected.length) return true;
  const key = value.toLowerCase();
  return selected.some((item) => item.toLowerCase() === key);
}

export function hipMatchesFilters(hip: SaleHip, filters: CatalogFilterState): boolean {
  if (!matchesQuery(hip, filters.q.trim().toLowerCase())) return false;
  if (!inList(filters.sires, nameKey(hip.sire))) return false;
  if (!inList(filters.dams, nameKey(hip.dam))) return false;
  if (!inList(filters.damsires, nameKey(hip.damsire))) return false;
  if (!inList(filters.coveringSires, coveringSireOf(hip))) return false;
  if (!inList(filters.consignors, nameKey(hip.consignor))) return false;
  if (filters.sexes.length && !filters.sexes.includes(sexKey(hip.sex))) return false;
  if (filters.years.length && (hip.foaling_year == null || !filters.years.includes(hip.foaling_year))) return false;
  if (!inList(filters.sessions, nameKey(hip.session))) return false;
  if (filters.status && saleStatusKey(hip) !== filters.status) return false;
  return true;
}

export function filterCatalogHips(hips: SaleHip[], filters: CatalogFilterState): SaleHip[] {
  return hips.filter((hip) => hipMatchesFilters(hip, filters));
}

export function sortCatalogHips(hips: SaleHip[], sort: CatalogSort): SaleHip[] {
  return [...hips].sort((a, b) => {
    if (sort === "sire") return textOf(a.sire).localeCompare(textOf(b.sire), undefined, { sensitivity: "base" }) || hipOrder(a, b);
    if (sort === "dam") return textOf(a.dam).localeCompare(textOf(b.dam), undefined, { sensitivity: "base" }) || hipOrder(a, b);
    if (sort === "price-desc") return (b.price ?? -1) - (a.price ?? -1) || hipOrder(a, b);
    if (sort === "price-asc") {
      const left = a.price == null ? Number.POSITIVE_INFINITY : a.price;
      const right = b.price == null ? Number.POSITIVE_INFINITY : b.price;
      return left - right || hipOrder(a, b);
    }
    return hipOrder(a, b);
  });
}

function hipOrder(a: SaleHip, b: SaleHip): number {
  return textOf(a.hip).localeCompare(textOf(b.hip), undefined, { numeric: true });
}

export function activeFilterCount(filters: CatalogFilterState): number {
  return (
    filters.sires.length +
    filters.dams.length +
    filters.damsires.length +
    filters.coveringSires.length +
    filters.consignors.length +
    filters.sexes.length +
    filters.years.length +
    filters.sessions.length +
    (filters.status ? 1 : 0)
  );
}

export type FilterChip = { key: string; label: string; clear: (filters: CatalogFilterState) => CatalogFilterState };

export function catalogFilterChips(filters: CatalogFilterState): FilterChip[] {
  const chips: FilterChip[] = [];
  for (const value of filters.sires) {
    chips.push({ key: `sire:${value}`, label: `Sire: ${value}`, clear: (current) => ({ ...current, sires: current.sires.filter((item) => item !== value) }) });
  }
  for (const value of filters.dams) {
    chips.push({ key: `dam:${value}`, label: `Dam: ${value}`, clear: (current) => ({ ...current, dams: current.dams.filter((item) => item !== value) }) });
  }
  for (const value of filters.damsires) {
    chips.push({ key: `damsire:${value}`, label: `Broodmare Sire: ${value}`, clear: (current) => ({ ...current, damsires: current.damsires.filter((item) => item !== value) }) });
  }
  for (const value of filters.coveringSires) {
    chips.push({ key: `cover:${value}`, label: `Covering Sire: ${value}`, clear: (current) => ({ ...current, coveringSires: current.coveringSires.filter((item) => item !== value) }) });
  }
  for (const value of filters.consignors) {
    chips.push({ key: `consignor:${value}`, label: `Consignor: ${value}`, clear: (current) => ({ ...current, consignors: current.consignors.filter((item) => item !== value) }) });
  }
  for (const value of filters.sexes) {
    chips.push({ key: `sex:${value}`, label: `Sex: ${sexFilterLabel(value)}`, clear: (current) => ({ ...current, sexes: current.sexes.filter((item) => item !== value) }) });
  }
  for (const year of filters.years) {
    chips.push({ key: `year:${year}`, label: `Foaling Year: ${year}`, clear: (current) => ({ ...current, years: current.years.filter((item) => item !== year) }) });
  }
  for (const value of filters.sessions) {
    chips.push({ key: `session:${value}`, label: `Session: ${value}`, clear: (current) => ({ ...current, sessions: current.sessions.filter((item) => item !== value) }) });
  }
  if (filters.status) {
    chips.push({ key: `status:${filters.status}`, label: `Sale Status: ${saleStatusLabel(filters.status)}`, clear: (current) => ({ ...current, status: "" }) });
  }
  return chips;
}

export function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function toggleYear(list: number[], year: number): number[] {
  return list.includes(year) ? list.filter((item) => item !== year) : [...list, year];
}

export function clearCatalogFilters(filters: CatalogFilterState): CatalogFilterState {
  return { ...EMPTY_CATALOG_FILTERS, q: filters.q };
}
