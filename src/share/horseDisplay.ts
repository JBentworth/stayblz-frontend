/**
 * User-facing labels for race-data horse popup and /h/ff_… pages.
 * Breed comes from the race or a stored breed. Gallops is never printed as Thoroughbred.
 */
import { usDistance } from "../components/stayblz-data/usDistance";

const MONTHS: Record<string, string> = {
  JAN: "January",
  FEB: "February",
  MAR: "March",
  APR: "April",
  MAY: "May",
  JUN: "June",
  JUL: "July",
  AUG: "August",
  SEP: "September",
  OCT: "October",
  NOV: "November",
  DEC: "December",
};

const SALE_CODE = /\b([A-Z]{2,8}?)(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)'?(\d{2}|\d{4})\b/gi;
const SALE_MONEY = /\$\s*([\d,.]+)\s*([KMB])?/gi;

function fold(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function titleCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

/** "320m" → "350y", "905m" → "4½f". Already-US distances stay as they are. */
export function displayDistance(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  return usDistance(raw) || raw;
}

export function raceKey(date: string | null | undefined, track: string | null | undefined, raceNumber: number | null | undefined): string {
  return `${(date ?? "").slice(0, 10)}|${fold(track ?? "")}|${raceNumber ?? ""}`;
}

/**
 * A Quarter Horse yard sprint: 440 yards or shorter. A 1,000 y race can be a
 * Thoroughbred race, so longer yard distances do not decide the breed.
 */
function yardSprint(distance: string): boolean {
  const shown = displayDistance(distance).trim();
  const match = /^(\d[\d,]*)\s*(?:y|yds?|yards?)$/i.exec(shown);
  if (!match) return false;
  const yards = Number(match[1].replace(/,/g, ""));
  return yards > 0 && yards <= 440;
}

function furlongOrMile(distance: string): boolean {
  const shown = displayDistance(distance);
  return /\d+(?:½)?\s*f(?:urlongs?)?$/i.test(shown) || /\d(?:\s+\d+\/\d+)?\s*m(?:iles?)?(?:\s+\d+\s*y)?$/i.test(shown);
}

function mentionsQuarterHorse(text: string): boolean {
  return /\b(quarter[\s-]?horses?|qh|aqha)\b/i.test(text);
}

function mentionsThoroughbred(text: string): boolean {
  return /\bthoroughbreds?\b/i.test(text);
}

function namedBreed(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  if (/^harness$/i.test(raw) || /standardbred/i.test(raw)) return "Harness";
  if (mentionsQuarterHorse(raw) || /^qh$/i.test(raw)) return "Quarter Horse";
  if (mentionsThoroughbred(raw) || /^tb$/i.test(raw)) return "Thoroughbred";
  return raw;
}

/**
 * Resolve breed from the race first, then a stored breed.
 * A yard sprint or quarter-horse conditions win over a gallops default of Thoroughbred.
 * Unknown gallops horses stay unlabeled.
 */
export function resolveBreed(input: {
  code?: string | null;
  storedBreed?: string | null;
  distance?: string | null;
  raceClass?: string | null;
  conditions?: string | null;
  track?: string | null;
  sire?: string | null;
}): string {
  if ((input.code ?? "").toLowerCase() === "harness") return "Harness";
  const stored = namedBreed(input.storedBreed ?? "");
  if (stored === "Harness") return "Harness";
  const raceText = [input.raceClass, input.conditions, input.track, input.sire].filter(Boolean).join(" ");
  const distance = (input.distance ?? "").trim();
  if (yardSprint(distance) || mentionsQuarterHorse(raceText)) return "Quarter Horse";
  if (stored === "Quarter Horse") return "Quarter Horse";
  if (furlongOrMile(distance) || mentionsThoroughbred(raceText)) return "Thoroughbred";
  if (stored === "Thoroughbred") return "";
  return stored;
}

/** Prefer the spelling that keeps a registered apostrophe, such as Bolt d'Oro over Bolt Doro. */
export function registeredPedigreeName(...candidates: Array<string | null | undefined>): string {
  const names = candidates.map((value) => (value ?? "").trim()).filter(Boolean);
  const key = (value: string) => value.toLowerCase().replace(/['’]/g, "");
  const marked = names.find((value) => /['’]/.test(value));
  if (!marked) return names[0] ?? "";
  return names.find((value) => key(value) === key(marked) && /['’]/.test(value)) ?? marked;
}

/** "Sex: GELDING — NO BREEDING FUTURE." → "Gelding". */
export function displaySex(value: string | null | undefined): string {
  const raw = (value ?? "").replace(/^sex:\s*/i, "").trim();
  if (!raw) return "";
  if (/gelding/i.test(raw)) return "Gelding";
  if (/\bfilly\b/i.test(raw)) return "Filly";
  if (/\bmare\b/i.test(raw)) return "Mare";
  if (/\bcolt\b/i.test(raw)) return "Colt";
  if (/\bhorse\b/i.test(raw) && !/quarter|thoroughbred|race/i.test(raw)) return "Horse";
  if (/\bridging\b/i.test(raw)) return "Ridgling";
  const first = raw.split(/[—,.(]/)[0]?.trim() ?? "";
  return first ? titleCase(first) : "";
}

const HORSE_SEXES = ["Colt", "Filly", "Gelding", "Mare", "Stallion", "Ridgling"] as const;

/**
 * Racing sex for the horse-page header. Keeps Stallion instead of collapsing an older intact male to Horse.
 * Unknown or empty values stay blank so the header can hide the chip.
 */
export function horseSexLabel(value: string | null | undefined): string {
  const raw = (value ?? "").replace(/^sex:\s*/i, "").trim();
  if (!raw) return "";
  if (/\bridging\b/i.test(raw)) return "Ridgling";
  if (/gelding/i.test(raw)) return "Gelding";
  if (/\bfilly\b/i.test(raw)) return "Filly";
  if (/\bmare\b/i.test(raw)) return "Mare";
  if (/\bcolt\b/i.test(raw)) return "Colt";
  if (/\bstallion\b/i.test(raw) || /entire horse|ungelded/i.test(raw)) return "Stallion";
  if (/^horse$/i.test(raw.split(/[—,.(]/)[0]?.trim() ?? "")) return "Stallion";
  const shown = displaySex(raw);
  return (HORSE_SEXES as readonly string[]).includes(shown) ? shown : shown === "Horse" ? "Stallion" : "";
}

function saleYear(value: string): string {
  if (value.length === 4) return value;
  const year = Number(value);
  if (!Number.isFinite(year)) return value;
  return String(year >= 70 ? 1900 + year : 2000 + year);
}

function saleMoney(amount: string, suffix?: string): string {
  const n = Number(amount.replace(/,/g, ""));
  if (!Number.isFinite(n)) return "";
  const scale = suffix?.toUpperCase() === "K" ? 1_000 : suffix?.toUpperCase() === "M" ? 1_000_000 : suffix?.toUpperCase() === "B" ? 1_000_000_000 : 1;
  return (n * scale).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function formatSaleChunk(chunk: string): string {
  const text = chunk.trim();
  if (!text) return "";
  const coded = SALE_CODE.exec(text);
  SALE_CODE.lastIndex = 0;
  const prices = [...text.matchAll(SALE_MONEY)].map((match) => saleMoney(match[1], match[2])).filter(Boolean);
  if (coded) {
    const house = coded[1].toUpperCase();
    const month = MONTHS[coded[2].toUpperCase()] ?? coded[2];
    const label = `${house} ${month} ${saleYear(coded[3])}`;
    return [label, prices[0]].filter(Boolean).join(" · ");
  }
  if (prices.length === 1 && /^\$/.test(text)) return prices[0];
  return text;
}

/** "OBSAPR'20 $550K · $550,000" → "OBS April 2020 · $550,000". */
export function formatSales(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const chunks = raw.split(/\s*·\s*/).map(formatSaleChunk).filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const chunk of chunks) {
    const key = fold(chunk);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(chunk);
  }
  const prices = unique.filter((chunk) => /^\$/.test(chunk));
  const labels = unique.filter((chunk) => !/^\$/.test(chunk));
  if (labels.length === 1 && prices.length === 1 && !labels[0].includes(prices[0])) {
    return `${labels[0]} · ${prices[0]}`;
  }
  if (labels.length && prices.length) {
    const price = prices[0];
    return labels.map((label) => (label.includes(price) ? label : `${label} · ${price}`)).join(" · ");
  }
  return unique.join(" · ");
}
