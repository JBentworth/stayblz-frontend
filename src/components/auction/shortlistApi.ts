import { API_BASE, ApiError, api, getToken } from "../../api";

export const PROFILES = [
  { id: "tb_racing", label: "Thoroughbred Racing" },
  { id: "qh_racing", label: "Quarter Horse Racing" },
  { id: "pinhook", label: "Yearling / 2YO Pinhook" },
  { id: "broodmare", label: "Broodmare / Breeding" },
  { id: "barrel_performance", label: "Barrel / Performance" },
] as const;

export const BUDGETS = [
  { id: "under_15", label: "Under $15k" },
  { id: "15_30", label: "$15k–$30k" },
  { id: "30_50", label: "$30k–$50k" },
  { id: "50_plus", label: "$50k+" },
  { id: "custom", label: "Custom" },
] as const;

export const INCENTIVES = ["Pink Buckle", "Ruby Buckle", "Breeders' Cup", "AQHA Challenge", "State-Bred", "Future Fortunes"];
export const SEXES = ["Colt", "Filly", "Mare", "Gelding", "Stallion", "Ridgling"];
export const STATUSES = [
  { id: "must_see", label: "Must See" },
  { id: "shortlist", label: "Shortlist" },
  { id: "watch", label: "Watch" },
  { id: "bid", label: "Bid" },
  { id: "bought", label: "Bought" },
  { id: "pass", label: "Pass" },
] as const;

export type ItemStatus = (typeof STATUSES)[number]["id"];

export type Pricing = {
  priceCents: number;
  priceDisplay: string;
  featureKey: string;
  termsVersion: string;
  hasPaymentMethod: boolean;
  paymentMethodSetupUrl: string;
  consent: { id: string; priceSummary: string; acceptedAt: string } | null;
};

export type WorkbookKpis = {
  totalPicks: number;
  mustSeeCount: number;
  bidCount: number;
  boughtCount: number;
  sumEstLowCents?: number;
  sumEstHighCents?: number;
  totalHammerSpentCents: number;
  tierBreakdown?: { tier: string; count: number }[];
  sessionCounts?: { session: string; count: number }[];
  incentiveCounts?: { name: string; count: number }[];
};

export type WorkbookSummary = {
  id: string;
  auctionId: string;
  title: string;
  buyerProfile: string;
  buyerProfileLabel: string;
  priceCents: number;
  priceDisplay: string;
  status: string;
  kpis: Pick<WorkbookKpis, "totalPicks" | "mustSeeCount" | "bidCount" | "boughtCount" | "totalHammerSpentCents">;
};

export type ShortlistItem = {
  id: string;
  hipId: string | null;
  rank: number;
  status: ItemStatus;
  hipNumber: string;
  sessionLabel: string;
  horseName: string;
  sire: string;
  dam: string;
  damSire: string;
  ageSexColor: string;
  prospectType: string;
  consignorBarn: string;
  catalogPageUrl: string;
  equibaseUrl: string;
  incentiveBadges: string[];
  performanceRecord: string;
  fitSummary: string;
  vetDisclosures: string;
  estPriceLowCents: number | null;
  estPriceHighCents: number | null;
  estPriceTier: string;
  pricingRationale: string;
  maxBidCents: number | null;
  actualHammerCents: number | null;
  saleDayNotes: string;
};

export type WorkbookDetail = {
  workbook: WorkbookSummary & {
    budgetMinCents: number | null;
    budgetMaxCents: number | null;
    incentiveFilters: { tags?: string[] };
    ageSexFilters: { sexes?: string[]; ageMin?: number | null; ageMax?: number | null };
  };
  items: ShortlistItem[];
  kpis: WorkbookKpis;
};

const headersFor = (stableId?: string) => (stableId ? { "X-Stayblz-Stable": stableId } : undefined);

export const shortlistApi = {
  pricing: (stableId?: string) => api.get<Pricing>("/api/shortlist-workbooks/pricing", { headers: headersFor(stableId) }),
  list: (auctionId?: string, stableId?: string, signal?: AbortSignal) =>
    api.get<{ workbooks: WorkbookSummary[] }>(
      auctionId ? `/api/auctions/${encodeURIComponent(auctionId)}/shortlist-workbooks` : "/api/shortlist-workbooks",
      { headers: headersFor(stableId), signal },
    ),
  create: (auctionId: string, body: Record<string, unknown>, stableId?: string) =>
    api.post<WorkbookDetail & { catalogNote: string }>(`/api/auctions/${encodeURIComponent(auctionId)}/shortlist-workbooks`, body, { headers: headersFor(stableId) }),
  get: (id: string, stableId?: string) => api.get<WorkbookDetail>(`/api/shortlist-workbooks/${encodeURIComponent(id)}`, { headers: headersFor(stableId) }),
  addItem: (id: string, body: Record<string, unknown>, stableId?: string) =>
    api.post<{ item: ShortlistItem }>(`/api/shortlist-workbooks/${encodeURIComponent(id)}/items`, body, { headers: headersFor(stableId) }),
  patchItem: (id: string, itemId: string, body: Record<string, unknown>, stableId?: string) =>
    api.patch<{ item: ShortlistItem }>(`/api/shortlist-workbooks/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`, body, { headers: headersFor(stableId) }),
  removeItem: (id: string, itemId: string, stableId?: string) =>
    api.delete<{ ok: true }>(`/api/shortlist-workbooks/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`, { headers: headersFor(stableId) }),
};

export function dollars(cents: number | null | undefined) {
  if (cents == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);
}

export async function downloadWorkbook(id: string, stableId?: string) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/api/shortlist-workbooks/${encodeURIComponent(id)}/export.xlsx`, {
    credentials: "include",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(stableId ? { "X-Stayblz-Stable": stableId } : {}),
    },
  });
  if (!response.ok) throw new ApiError(response.status, "The workbook file didn't download. Try again.");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sale-shortlist.xlsx";
  link.click();
  URL.revokeObjectURL(url);
}
