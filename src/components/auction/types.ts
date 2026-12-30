/** Shapes for the auction archive. Every field is optional at the boundary except ids we need to route. */

export type CatalogBreed = "thoroughbred" | "quarter_horse";

export type SaleStatus = "sold" | "rna" | "out" | "private_sale";

export interface SaleRef {
  id?: string;
  name?: string;
  house?: string;
  breed?: string;
  year?: number | null;
  start_date?: string | null;
}

export interface SalesHistoryRow {
  id: string;
  sale?: SaleRef | null;
  sale_date?: string | null;
  hip?: string | number | null;
  status?: string | null;
  price?: number | null;
  currency?: string | null;
  buyer?: string | null;
  consignor?: string | null;
  source_url?: string | null;
  hip_id?: string | null;
  horse_name?: string | null;
  sire?: string | null;
  dam?: string | null;
  /** True only when a Stayblz catalog page exists for this sale. */
  catalog?: boolean;
}

export interface DamProduceRow {
  year?: string;
  name?: string;
  sex?: string;
  sire?: string;
  record?: string;
}

export interface HipMedia {
  type?: string | null;
  url: string;
  host?: string | null;
  credit?: string | null;
}

export interface HipDetail {
  id: string;
  example?: boolean;
  sale?: SaleRef | null;
  hip?: string | number | null;
  horse_name?: string | null;
  registration_number?: string | null;
  sex?: string | null;
  color?: string | null;
  foaling_date?: string | null;
  sire?: string | null;
  dam?: string | null;
  damsire?: string | null;
  sire_sire?: string | null;
  sire_dam?: string | null;
  dam_dam?: string | null;
  state_bred?: string | null;
  consignor?: string | null;
  barn?: string | null;
  in_foal_to?: string | null;
  cover_date?: string | null;
  sire_summary?: string | null;
  dam_produce?: DamProduceRow[];
  family_black_type?: string[];
  result?: { status?: string | null; price?: number | null; buyer?: string | null; currency?: string | null } | null;
  media?: HipMedia[];
  source_url?: string | null;
  horse_id?: string | null;
  catalog_page_id?: string | null;
}

export interface AuctionSale {
  id: string;
  name?: string;
  house?: string;
  breed?: string;
  year?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  location?: string | null;
  hip_count?: number | null;
  catalog_url?: string | null;
  results_url?: string | null;
  country?: string | null;
  when?: string | null;
  houseContact?: {
    name?: string | null;
    websiteUrl?: string | null;
    phone?: string | null;
    email?: string | null;
    fax?: string | null;
    address?: string | null;
    mailingAddress?: string | null;
    consignmentUrl?: string | null;
    contactNotes?: string | null;
  } | null;
  example?: boolean;
}

export interface SaleHip {
  id: string;
  hip?: string | number | null;
  horse_name?: string | null;
  sex?: string | null;
  color?: string | null;
  sire?: string | null;
  dam?: string | null;
  damsire?: string | null;
  covering_sire?: string | null;
  consignor?: string | null;
  barn?: string | null;
  session?: string | null;
  catalog_url?: string | null;
  status?: string | null;
  price?: number | null;
  currency?: string | null;
  buyer?: string | null;
  /** True only when this hip has a Stayblz catalog page. */
  catalog?: boolean;
  catalogPage?: { ready?: boolean; url?: string | null; kind?: "official_recreation" | "stayblz_generated" | null } | null;
  horse_id?: string | null;
  foaling_year?: number | null;
  media?: HipMedia[];
  catalog_page_number?: string | number | null;
}

export interface HipMatch {
  id: string;
  score?: number | null;
  status?: string | null;
  hipId?: string | null;
  hip?: string | number | null;
  horseName?: string | null;
  saleName?: string | null;
  house?: string | null;
  breed?: string | null;
  candidateName?: string | null;
  candidateHref?: string | null;
  registration?: string | null;
  note?: string | null;
}

export interface IngestInput {
  house: string;
  breed: CatalogBreed;
  name: string;
  year?: number;
  source_url?: string;
  note?: string;
}
