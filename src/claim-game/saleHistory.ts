/**
 * Claim Game auction / sales history.
 * Stored prices arrive as integers, "$45,000", "25k", or catalog lines such as
 * "KEESEP'24 hip 12 $90,000". RNA, withdrawn, and unsold prices are not comps.
 */

export type SaleComp = {
  priceUsd: number;
  text: string;
  saleName: string;
  hip: string;
};

const MAX_USD = 2_000_000_000;
const RNA = /\b(?:rna|r\.n\.a\.|withdrawn|out of sale|not sold|passed|unsold)\b/i;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function pythonishObject(text: string): Record<string, unknown> | null {
  const raw = text.trim();
  if (!raw.startsWith("{") || !raw.endsWith("}")) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return record(parsed);
  } catch {
    /* Python dicts use single quotes. */
  }
  try {
    const jsonish = raw
      .replace(/\bNone\b/g, "null")
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/'/g, "\"");
    return record(JSON.parse(jsonish) as unknown);
  } catch {
    return null;
  }
}

function catalogSaleBits(obj: Record<string, unknown>): string {
  const sale = str(obj.sale ?? obj.saleName ?? obj.sale_name ?? obj.name ?? obj.auction);
  const hip = str(obj.hip ?? obj.hipNumber ?? obj.hip_number);
  const date = str(obj.date ?? obj.saleDate ?? obj.sale_date);
  const priceRaw = obj.price ?? obj.priceUsd ?? obj.price_usd ?? obj.amount;
  const priceNum = parseSaleUsd(priceRaw);
  const priceText = str(priceRaw);
  const price = priceNum != null
    ? moneyLabel(priceNum)
    : priceText && !/^not shown$/i.test(priceText)
      ? priceText
      : priceText
        ? "price not shown"
        : "";
  return [sale, hip ? `Hip ${hip}` : "", date, price].filter(Boolean).join(" · ");
}

/** Turn a stored catalog sale, including a raw Python/JSON dict, into readable card text. */
export function formatSaleHistoryText(value: unknown): string {
  if (value == null) return "";
  const obj = record(value);
  if (obj) return catalogSaleBits(obj);
  const text = str(value);
  if (!text) return "";
  const dictMatch = /\{[^{}]+\}/.exec(text);
  if (!dictMatch) return text;
  const parsed = pythonishObject(dictMatch[0]);
  if (!parsed) return text.replace(dictMatch[0], "").replace(/\s*[·•|-]\s*$/, "").trim() || text;
  const readable = catalogSaleBits(parsed);
  const prefix = text.slice(0, dictMatch.index).replace(/\s*[·•|-]\s*$/, "").trim();
  if (prefix && readable) {
    if (prefix.toLowerCase().includes(readable.toLowerCase())) return prefix;
    return `${prefix} · ${readable}`;
  }
  return readable || prefix || text;
}

function finiteUsd(value: number, allowZero = false): number | null {
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < 0 || rounded > MAX_USD) return null;
  if (!allowZero && rounded === 0) return null;
  return rounded;
}

function amountsInText(text: string): number[] {
  const found: number[] = [];
  const pattern = /\$\s*(\d{1,3}(?:,\d{3})+|\d{3,7})(?:\.\d+)?|\b(\d+(?:\.\d+)?)\s*k\b/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const before = text.slice(Math.max(0, match.index - 18), match.index);
    if (RNA.test(before)) continue;
    const amount = match[1]
      ? finiteUsd(Number(match[1].replace(/,/g, "")))
      : finiteUsd(Number(match[2]) * 1000);
    if (amount != null) found.push(amount);
  }
  return found;
}

/** Parse a stored money field: 25000, "25000", "$25,000", "25k". RNA strings stay blank. */
export function parseSaleMoney(value: unknown): number | null {
  if (typeof value === "number") return finiteUsd(value, true);
  if (typeof value !== "string") return null;
  const raw = value.replace(/\s+/g, " ").trim();
  if (!raw || RNA.test(raw) && amountsInText(raw).length === 0) return null;
  const compact = raw.replace(/[$,\s]/g, "");
  const thousands = compact.match(/^(-?\d+(?:\.\d+)?)k$/i);
  if (thousands) return finiteUsd(Number(thousands[1]) * 1000, true);
  if (/^-?\d+(?:\.\d+)?$/.test(compact)) return finiteUsd(Number(compact), true);
  const amounts = amountsInText(raw);
  return amounts.length ? Math.max(...amounts) : null;
}

/** Highest sold price written in a real-world sale string. RNA-only lines stay blank. */
export function parseSaleUsd(value: unknown): number | null {
  if (typeof value === "number") return finiteUsd(value);
  if (typeof value !== "string") return parseSaleMoney(value);
  const raw = value.replace(/\s+/g, " ").trim();
  if (!raw) return null;
  if (RNA.test(raw) && amountsInText(raw).length === 0) return null;
  const compact = raw.replace(/[$,\s]/g, "");
  if (/^-?\d+(?:\.\d+)?k?$/i.test(compact)) {
    const parsed = parseSaleMoney(raw);
    return parsed != null && parsed > 0 ? parsed : null;
  }
  const amounts = amountsInText(raw);
  return amounts.length ? Math.max(...amounts) : null;
}

function hipFromText(text: string): string {
  const match = /\bhip\s*#?\s*(\d+[A-Za-z]?)\b/i.exec(text);
  return match?.[1] ?? "";
}

function saleNameFromText(text: string): string {
  const cleaned = text
    .replace(/\bhip\s*#?\s*\d+[A-Za-z]?\b/gi, " ")
    .replace(/\$\s*\d[\d,]*(?:\.\d+)?/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*k\b/gi, " ")
    .replace(/\b(?:sold|sale|auction)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || /^sold$/i.test(cleaned)) return "";
  return cleaned.slice(0, 48);
}

function moneyLabel(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function formatSaleComp(comp: SaleComp): string {
  const text = formatSaleHistoryText(comp.text);
  if (text && !/^sold\s+\$/i.test(text) && (comp.saleName || comp.hip || /hip/i.test(text))) {
    return text;
  }
  const bits = [
    comp.saleName,
    comp.hip ? `Hip ${comp.hip}` : "",
    moneyLabel(comp.priceUsd),
  ].filter(Boolean);
  return bits.join(" · ") || moneyLabel(comp.priceUsd);
}

function pushComp(into: SaleComp[], priceUsd: number | null, text: string) {
  if (priceUsd == null || priceUsd <= 0) return;
  const line = text.replace(/\s+/g, " ").trim().slice(0, 240);
  if (into.some((item) => item.priceUsd === priceUsd && item.text === line)) return;
  into.push({
    priceUsd,
    text: line || `Sold ${moneyLabel(priceUsd)}`,
    saleName: saleNameFromText(line),
    hip: hipFromText(line),
  });
}

function compsFromUnknown(value: unknown, into: SaleComp[]) {
  if (value == null) return;
  if (typeof value === "string" || typeof value === "number") {
    pushComp(into, parseSaleUsd(value), str(value));
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => compsFromUnknown(item, into));
    return;
  }
  const obj = record(value);
  if (!obj) return;
  const nested = obj.comps ?? obj.saleComps ?? obj.sale_comps ?? obj.items ?? obj.sales;
  if (nested != null && nested !== value) compsFromUnknown(nested, into);
  const price = parseSaleUsd(
    obj.priceUsd ?? obj.price_usd ?? obj.salePriceUsd ?? obj.sale_price_usd ?? obj.price ?? obj.amountUsd ?? obj.amount_usd ?? obj.amount ?? obj.maxSalePriceUsd ?? obj.max_sale_price_usd,
  ) ?? (typeof obj.priceCents === "number" ? finiteUsd(obj.priceCents / 100) : null);
  const text = formatSaleHistoryText(obj.text ?? obj.label ?? obj.summary ?? obj.line ?? obj.saleName ?? obj.sale_name ?? obj.sale ?? obj.name);
  const saleName = str(obj.saleName ?? obj.sale_name ?? obj.sale ?? obj.auction ?? obj.venue);
  const hip = str(obj.hip ?? obj.hipNumber ?? obj.hip_number);
  if (price != null) {
    const line = text || [saleName, hip ? `Hip ${hip}` : "", moneyLabel(price)].filter(Boolean).join(" ");
    pushComp(into, price, line);
    const last = into[into.length - 1];
    if (last && saleName && !last.saleName) last.saleName = saleName;
    if (last && hip && !last.hip) last.hip = hip;
  } else if (text) {
    pushComp(into, parseSaleUsd(text), text);
  }
}

function salesHistoryBag(value: unknown): Record<string, unknown> | null {
  return record(value);
}

/** Collect sold comps from picks, board, watchlist, and targets payloads. */
export function collectSaleComps(source: unknown): SaleComp[] {
  const into: SaleComp[] = [];
  const root = record(source);
  const bags = root
    ? [root, record(root.value), record(root.pickCard) ?? record(root.pick_card), record(root.horse)]
    : [];
  const seen = new Set<Record<string, unknown>>();
  for (const bag of bags) {
    if (!bag || seen.has(bag)) continue;
    seen.add(bag);
    compsFromUnknown(bag.comps, into);
    compsFromUnknown(bag.saleComps ?? bag.sale_comps, into);
    const sales = salesHistoryBag(bag.salesHistory) ?? salesHistoryBag(bag.sales_history);
    if (sales) {
      const pq = formatSaleHistoryText(sales.salesPq ?? sales.sales_pq);
      const catalog = formatSaleHistoryText(sales.catalogSales ?? sales.catalog_sales);
      if (pq) pushComp(into, parseSaleUsd(pq), pq);
      if (catalog) pushComp(into, parseSaleUsd(catalog) ?? parseSaleUsd(sales.maxSalePriceUsd ?? sales.max_sale_price_usd), catalog);
      const max = parseSaleUsd(sales.maxSalePriceUsd ?? sales.max_sale_price_usd);
      if (max != null) pushComp(into, max, pq || catalog || `Sold ${moneyLabel(max)}`);
    } else if (typeof bag.salesHistory === "string" || typeof bag.sales_history === "string") {
      const line = formatSaleHistoryText(bag.salesHistory ?? bag.sales_history);
      pushComp(into, parseSaleUsd(line), line);
    }
    const salePrice = parseSaleUsd(bag.salePriceUsd ?? bag.sale_price_usd ?? bag.maxSalePriceUsd ?? bag.max_sale_price_usd);
    if (salePrice != null) {
      const historyText = str(bag.salesHistoryText ?? bag.sales_history_text);
      pushComp(into, salePrice, historyText || `Sold ${moneyLabel(salePrice)}`);
    }
    const historyText = formatSaleHistoryText(bag.salesHistoryText ?? bag.sales_history_text);
    if (historyText) pushComp(into, parseSaleUsd(historyText), historyText);
  }
  return into.sort((left, right) => right.priceUsd - left.priceUsd);
}

function bareMoneyLine(line: string): boolean {
  return /^(?:sold\s+)?\$[\d,.]+k?$/i.test(line.trim());
}

function saleLineKey(line: string): string {
  return line.replace(/\s+/g, " ").trim().toLowerCase();
}

function saleLinesRepeat(left: string, right: string): boolean {
  const a = saleLineKey(left);
  const b = saleLineKey(right);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const hipA = /\bhip\s*#?\s*(\d+[a-z]?)/i.exec(a)?.[1];
  const hipB = /\bhip\s*#?\s*(\d+[a-z]?)/i.exec(b)?.[1];
  return Boolean(hipA && hipB && hipA === hipB);
}

export function saleHistoryLines(comps: SaleComp[], limit = 3): string[] {
  const ranked = comps.slice().sort((left, right) => {
    const leftBare = bareMoneyLine(formatSaleComp(left)) ? 1 : 0;
    const rightBare = bareMoneyLine(formatSaleComp(right)) ? 1 : 0;
    return leftBare - rightBare || right.priceUsd - left.priceUsd;
  });
  const lines: string[] = [];
  const prices = new Set<number>();
  for (const comp of ranked) {
    const line = formatSaleComp(comp);
    if (!line) continue;
    const repeatAt = lines.findIndex((held) => saleLinesRepeat(held, line));
    if (repeatAt >= 0) {
      if (line.length > lines[repeatAt].length) lines[repeatAt] = line;
      continue;
    }
    if (bareMoneyLine(line) && prices.has(comp.priceUsd)) continue;
    prices.add(comp.priceUsd);
    lines.push(line);
    if (lines.length >= limit) break;
  }
  return lines;
}

export function hasSaleHistory(comps: SaleComp[] | null | undefined, salePriceUsd: number | null | undefined): boolean {
  return Boolean((comps && comps.length) || (salePriceUsd != null && salePriceUsd > 0));
}

export function maxSaleUsd(comps: SaleComp[], salePriceUsd: number | null): number | null {
  const prices = [
    ...(salePriceUsd != null && salePriceUsd > 0 ? [salePriceUsd] : []),
    ...comps.map((comp) => comp.priceUsd),
  ];
  return prices.length ? Math.max(...prices) : null;
}
