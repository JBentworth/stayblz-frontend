import type { AuctionSale, HipDetail, HipMatch, SaleHip, SalesHistoryRow } from "./types";

/**
 * Sample rows for preview and local review. Names, prices, and links are invented.
 * They are not a real sale, and they are not shown in production.
 */

export const EXAMPLE_TB_HIP = "example-tb-hip";
export const EXAMPLE_QH_HIP = "example-qh-hip";
export const EXAMPLE_TB_SALE = "example-tb-sale";
export const EXAMPLE_QH_SALE = "example-qh-sale";

const tbSale = {
  id: EXAMPLE_TB_SALE,
  name: "Example September Yearling Sale",
  house: "Example Thoroughbred House",
  breed: "thoroughbred",
  year: 2026,
  start_date: "2026-09-12",
};

const qhSale = {
  id: EXAMPLE_QH_SALE,
  name: "Example Western Yearling Sale",
  house: "Example Quarter Horse House",
  breed: "quarter_horse",
  year: 2026,
  start_date: "2026-08-20",
};

export const exampleSales: AuctionSale[] = [
  { ...tbSale, end_date: "2026-09-20", location: "Example Park", hip_count: 2 },
  { ...qhSale, end_date: "2026-08-22", location: "Example Arena", hip_count: 1 },
];

export const exampleHips: Record<string, HipDetail> = {
  [EXAMPLE_TB_HIP]: {
    id: EXAMPLE_TB_HIP,
    example: true,
    sale: tbSale,
    hip: 214,
    horse_name: "Example Star",
    registration_number: "EX-TB-0001",
    sex: "colt",
    color: "Bay",
    foaling_date: "2025-03-18",
    sire: "Example Sire",
    dam: "Example Dam",
    damsire: "Example Damsire",
    sire_sire: "Example Grandsire",
    sire_dam: "Example Granddam",
    dam_dam: "Example Second Dam",
    state_bred: "Kentucky",
    consignor: "Example Consignor",
    barn: "7",
    sire_summary: "Example Sire is a sample stallion on this preview page. He has no real runners, and this paragraph is not a stud record.",
    dam_produce: [
      { year: "2023", name: "Example Full Sister", sex: "filly", sire: "Example Sire", record: "Unraced sample" },
      { year: "2022", name: "Example Older Colt", sex: "colt", sire: "Example Damsire", record: "Sample line only" },
    ],
    family_black_type: [
      "Example Family is a made-up broodmare line, written so this preview has something to read.",
      "No graded wins are claimed for these sample names.",
    ],
    result: { status: "sold", price: 250000, currency: "USD", buyer: "Example Buyer" },
    media: [{ type: "walk_video", url: "https://vimeo.com/example-walk", host: "vimeo", credit: "Example Films" }],
    source_url: "https://example.test/thoroughbred-sale/hip/214",
  },
  "example-tb-hip-2": {
    id: "example-tb-hip-2",
    example: true,
    sale: tbSale,
    hip: 215,
    horse_name: "Example Moon",
    sex: "filly",
    color: "Gray",
    foaling_date: "2025-02-02",
    sire: "Example Sire",
    dam: "Example Moon Dam",
    damsire: "Example Moon Damsire",
    state_bred: "New York",
    consignor: "Example Consignor",
    barn: "8",
    result: { status: "out", price: null, buyer: null },
    media: [],
    source_url: "https://example.test/thoroughbred-sale/hip/215",
  },
  [EXAMPLE_QH_HIP]: {
    id: EXAMPLE_QH_HIP,
    example: true,
    sale: qhSale,
    hip: 88,
    horse_name: "",
    registration_number: "EX-QH-0002",
    sex: "filly",
    color: "Sorrel",
    foaling_date: "2025-04-02",
    sire: "Example Dash",
    dam: "Example Melody",
    damsire: "Example Dutch",
    sire_sire: "Example Jet",
    sire_dam: "Example Fancy",
    dam_dam: "Example Song",
    state_bred: "Texas",
    consignor: "Example Ranch",
    barn: "B",
    sire_summary: "Example Dash is a sample Quarter Horse sire for this preview. The sentence is not a race or produce record.",
    dam_produce: [{ year: "2024", name: "Example Full Brother", sex: "colt", sire: "Example Dash", record: "Yearling sample" }],
    family_black_type: ["Example Melody's family notes are sample text for the Quarter Horse catalog page."],
    result: { status: "rna", price: null, buyer: null },
    media: [
      { type: "walk_video", url: "https://vimeo.com/example-qh-walk", host: "vimeo", credit: "Example Films" },
      { type: "photo", url: "https://example.test/qh-photo", host: "example.test", credit: "Example Ranch" },
    ],
    source_url: "https://example.test/quarter-horse-sale/hip/88",
  },
};

export const exampleSaleHips: Record<string, SaleHip[]> = {
  [EXAMPLE_TB_SALE]: [
    { id: EXAMPLE_TB_HIP, hip: 214, horse_name: "Example Star", sex: "colt", sire: "Example Sire", dam: "Example Dam", status: "sold", price: 250000, currency: "USD", buyer: "Example Buyer" },
    { id: "example-tb-hip-2", hip: 215, horse_name: "Example Moon", sex: "filly", sire: "Example Sire", dam: "Example Moon Dam", status: "out" },
  ],
  [EXAMPLE_QH_SALE]: [
    { id: EXAMPLE_QH_HIP, hip: 88, horse_name: "", sex: "filly", sire: "Example Dash", dam: "Example Melody", status: "rna" },
  ],
};

export const exampleHistory: SalesHistoryRow[] = [
  {
    id: "example-history-tb",
    sale: tbSale,
    sale_date: "2026-09-14",
    hip: 214,
    status: "sold",
    price: 250000,
    currency: "USD",
    buyer: "Example Buyer",
    consignor: "Example Consignor",
    source_url: "https://example.test/thoroughbred-sale/hip/214",
    hip_id: EXAMPLE_TB_HIP,
  },
  {
    id: "example-history-qh",
    sale: qhSale,
    sale_date: "2026-08-21",
    hip: 88,
    status: "rna",
    price: null,
    currency: "USD",
    buyer: "",
    consignor: "Example Ranch",
    source_url: "https://example.test/quarter-horse-sale/hip/88",
    hip_id: EXAMPLE_QH_HIP,
  },
];

export const exampleMatches: HipMatch[] = [
  {
    id: "example-match-tb",
    score: 0.86,
    status: "pending",
    hipId: EXAMPLE_TB_HIP,
    hip: 214,
    horseName: "Example Star",
    saleName: "Example September Yearling Sale",
    house: "Example Thoroughbred House",
    breed: "thoroughbred",
    candidateName: "Example Star (sample horse)",
    candidateHref: null,
    registration: "EX-TB-0001",
    note: "Sample match. The names agree, and this score is not from a real horse.",
  },
  {
    id: "example-match-qh",
    score: 0.54,
    status: "pending",
    hipId: EXAMPLE_QH_HIP,
    hip: 88,
    horseName: "Unnamed",
    saleName: "Example Western Yearling Sale",
    house: "Example Quarter Horse House",
    breed: "quarter_horse",
    candidateName: "Example Melody filly (sample horse)",
    candidateHref: null,
    registration: "EX-QH-0002",
    note: "Sample match with a lower score, so the queue can show a weaker suggestion.",
  },
];

export function exampleHip(id: string): HipDetail | null {
  return exampleHips[id] ?? null;
}

export function exampleHipsForSale(saleId: string, query: string): SaleHip[] {
  const rows = exampleSaleHips[saleId] ?? [];
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) =>
    [row.hip, row.horse_name, row.sire, row.dam, row.sex, row.buyer]
      .map((part) => String(part ?? "").toLowerCase())
      .some((part) => part.includes(q)),
  );
}
