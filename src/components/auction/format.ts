import { fmtDay } from "../../appTime";
import type { AuctionSale, CatalogBreed, DamProduceRow, HipDetail, HipMedia, SalesHistoryRow } from "./types";

const TB = new Set(["tb", "thoroughbred", "thoroughbreds"]);
const QH = new Set(["qh", "quarter_horse", "quarterhorse", "quarter_horses", "quarter horse"]);

export function catalogBreed(value: unknown): CatalogBreed | null {
  const key = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (TB.has(key) || key === "thoroughbred") return "thoroughbred";
  if (QH.has(key) || key === "quarter_horse") return "quarter_horse";
  return null;
}

export function breedLabel(breed: CatalogBreed | null): string {
  if (breed === "thoroughbred") return "Thoroughbred";
  if (breed === "quarter_horse") return "Quarter Horse";
  return "Breed not recorded";
}

export function horseName(name: unknown): string {
  const text = typeof name === "string" ? name.trim() : "";
  return text || "Unnamed";
}

export function textOf(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.trim();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dateParts(value: unknown) {
  const raw = textOf(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** One clean span: Sep 13–25, 2027, or a single day when the sale does not run longer. */
export function saleSpan(start: unknown, end: unknown): string {
  const from = dateParts(start);
  const to = dateParts(end) ?? from;
  if (!from || !to) return "";
  const left = `${MONTHS[from.month - 1]} ${from.day}`;
  if (from.year === to.year && from.month === to.month && from.day === to.day) return `${left}, ${from.year}`;
  if (from.year === to.year && from.month === to.month) return `${left}–${to.day}, ${from.year}`;
  if (from.year === to.year) return `${left}–${MONTHS[to.month - 1]} ${to.day}, ${from.year}`;
  return `${left}, ${from.year}–${MONTHS[to.month - 1]} ${to.day}, ${to.year}`;
}

export function consignedLabel(count: unknown): string {
  const horses = typeof count === "number" ? count : Number(count);
  if (!Number.isFinite(horses) || horses <= 0) return "Consignments TBD";
  return horses === 1 ? "1 horse consigned" : `${horses.toLocaleString("en-US")} horses consigned`;
}

export function showDate(value: unknown): string {
  const raw = textOf(value);
  if (!raw) return "";
  return fmtDay(raw) || raw;
}

export function money(price: unknown, currency?: unknown): string {
  if (price == null || price === "") return "";
  const amount = typeof price === "number" ? price : Number(price);
  if (!Number.isFinite(amount)) return "";
  const code = textOf(currency).toUpperCase() || "USD";
  const digits = Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code, maximumFractionDigits: digits }).format(amount);
  } catch {
    return `${code} ${amount.toLocaleString("en-US")}`;
  }
}

export function isMare(sex: unknown): boolean {
  const key = textOf(sex).toLowerCase();
  return key === "mare" || key === "broodmare";
}

export function sexLabel(sex: unknown): string {
  const raw = textOf(sex);
  if (!raw) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/_/g, " ");
}

/** Title-case a catalog fact only when the stored value is all lowercase. */
export function displayFact(value: unknown): string {
  const raw = textOf(value);
  if (!raw) return "";
  if (raw !== raw.toLowerCase()) return raw;
  return raw.replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

/** "Sold $250,000 to Example Buyer", "RNA", "Out", or "Private sale …". */
export function resultPhrase(status: unknown, price?: unknown, currency?: unknown, buyer?: unknown): string {
  const key = textOf(status).toLowerCase();
  const amount = money(price, currency);
  const who = textOf(buyer);
  const tail = [amount, who ? `to ${who}` : ""].filter(Boolean).join(" ");
  if (key === "sold") return ["Sold", tail].filter(Boolean).join(" ");
  if (key === "rna") return "RNA";
  if (key === "out") return "Out";
  if (key === "private_sale" || key === "private sale") return ["Private sale", tail].filter(Boolean).join(" ");
  if (!key) return "";
  return [key.replace(/_/g, " "), tail].filter(Boolean).join(" ");
}

export function resultTone(status: unknown): "sold" | "rna" | "out" | "private" | "none" {
  const key = textOf(status).toLowerCase();
  if (key === "sold") return "sold";
  if (key === "rna") return "rna";
  if (key === "out") return "out";
  if (key === "private_sale" || key === "private sale") return "private";
  return "none";
}

/** http(s) only. Auction media is never embedded, so this is just a link target. */
export function safeHttp(value: unknown): string | null {
  const raw = textOf(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function hostName(url: string, host?: unknown): string {
  const given = textOf(host);
  const source = given || (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  const bare = source.replace(/^www\./, "");
  if (/vimeo/i.test(bare)) return "Vimeo";
  if (/youtu/i.test(bare)) return "YouTube";
  return bare || "the source";
}

export function mediaLinkText(item: HipMedia): string {
  const host = hostName(item.url, item.host);
  const type = textOf(item.type).toLowerCase();
  if (type.includes("walk") || type === "video" || type === "video_walk") return `Watch walk video on ${host}`;
  if (type.includes("photo") || type.includes("image") || type === "picture") return `View photo on ${host}`;
  if (type) return `Open ${type.replace(/_/g, " ")} on ${host}`;
  return `Open on ${host}`;
}

export function scoreLabel(score: unknown): string {
  const n = typeof score === "number" ? score : Number(score);
  if (!Number.isFinite(n)) return "";
  const pct = n >= 0 && n <= 1 ? Math.round(n * 100) : Math.round(n);
  return `${pct}%`;
}

export interface PedigreeSlot {
  key: string;
  role: string;
  name: string;
  empty: boolean;
  gen: 1 | 2 | 3;
}

function slot(key: string, role: string, name: string, gen: 1 | 2 | 3): PedigreeSlot {
  const clean = name.trim();
  return { key, role, name: clean || "Not recorded", empty: !clean, gen };
}

/** Three generations from the hip fields. Missing names stay in the tree as "Not recorded". */
export function pedigreeSlots(hip: HipDetail): PedigreeSlot[] {
  return [
    slot("horse", "Horse", horseName(hip.horse_name), 1),
    slot("sire", "Sire", textOf(hip.sire), 2),
    slot("dam", "Dam", textOf(hip.dam), 2),
    slot("ss", "Sire's sire", textOf(hip.sire_sire), 3),
    slot("sd", "Sire's dam", textOf(hip.sire_dam), 3),
    slot("ds", "Dam's sire", textOf(hip.damsire), 3),
    slot("dd", "Second dam", textOf(hip.dam_dam), 3),
  ];
}

const PRODUCE_FIELDS: { key: keyof DamProduceRow; label: string; aliases: string[] }[] = [
  { key: "year", label: "Year", aliases: ["year", "foaled", "yob"] },
  { key: "name", label: "Name", aliases: ["name", "horse", "horse_name"] },
  { key: "sex", label: "Sex", aliases: ["sex"] },
  { key: "sire", label: "Sire", aliases: ["sire"] },
  { key: "record", label: "Record", aliases: ["record", "summary", "notes", "note", "result"] },
];

function produceCell(row: Record<string, unknown>, aliases: string[]): string {
  for (const key of aliases) {
    const value = textOf(row[key]);
    if (value) return value;
  }
  return "";
}

export function produceTable(rows: DamProduceRow[]): { columns: { key: string; label: string }[]; rows: string[][] } {
  const records = rows.map((row) => row as unknown as Record<string, unknown>);
  const columns = PRODUCE_FIELDS.filter((field) => records.some((row) => produceCell(row, field.aliases)));
  const used = columns.length ? columns : [{ key: "record" as const, label: "Detail", aliases: ["record", "name", "summary"] }];
  return {
    columns: used.map((field) => ({ key: field.key, label: field.label })),
    rows: records.map((row) => used.map((field) => produceCell(row, field.aliases) || "—")),
  };
}

export function historyTime(row: SalesHistoryRow): number {
  const dated = textOf(row.sale_date) || textOf(row.sale?.start_date);
  const parsed = Date.parse(dated);
  if (Number.isFinite(parsed)) return parsed;
  const year = row.sale?.year;
  if (typeof year === "number" && Number.isFinite(year)) return Date.UTC(year, 0, 1);
  return 0;
}

export function newestFirst(rows: SalesHistoryRow[] | null | undefined): SalesHistoryRow[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .map((row, index) => ({ row, index }))
    .sort((a, b) => historyTime(b.row) - historyTime(a.row) || a.index - b.index)
    .map((item) => item.row);
}

function saleTitleKey(name: unknown): string {
  return textOf(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(in person|inperson|online|digital)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function saleScore(sale: AuctionSale): number {
  const hips = typeof sale.hip_count === "number" && Number.isFinite(sale.hip_count) ? sale.hip_count : 0;
  return hips * 1000 + textOf(sale.name).length;
}

/** Same house, same dates, and the same sale name after dropping "In Person" are one card. */
export function uniqueSales(sales: AuctionSale[]): AuctionSale[] {
  const best = new Map<string, AuctionSale>();
  const order: string[] = [];
  for (const sale of sales) {
    const title = saleTitleKey(sale.name);
    const key = title
      ? [textOf(sale.house).toLowerCase(), textOf(sale.start_date), textOf(sale.end_date) || textOf(sale.start_date), title].join("|")
      : sale.id;
    const current = best.get(key);
    if (!current) {
      best.set(key, sale);
      order.push(key);
      continue;
    }
    if (saleScore(sale) > saleScore(current)) best.set(key, sale);
  }
  return order.map((key) => best.get(key)).filter((sale): sale is AuctionSale => !!sale);
}

/** Keep only sales of this horse's breed. A Quarter Horse row never stays on a Thoroughbred, or the other way around. */
export function historyForBreed(rows: SalesHistoryRow[], breed: unknown): SalesHistoryRow[] {
  const horse = catalogBreed(breed);
  if (!horse) return [];
  return rows.filter((row) => catalogBreed(row.sale?.breed) === horse);
}
