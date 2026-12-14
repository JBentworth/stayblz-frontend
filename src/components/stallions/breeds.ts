// Quarter Horses and Thoroughbreds are separate markets. Paths and labels stay in step with
// the backend breed keys (src/lib/stallionInput.ts BREEDS, stallions.breed check constraint).
import { BREEDS, breedLabel } from "./options";

export const isKnownBreed = (value: string) => BREEDS.some((b) => b.value === value);

export const MARKETS = [
  {
    value: "quarter_horse",
    path: "/stallions/quarter-horses",
    short: "QH",
    title: "Quarter Horses",
    singular: "Quarter Horse",
    lead: "Quarter Horse stallions standing at stud. Fees, where they stand, pedigrees, how he is bred (live cover, cooled or frozen semen), and the genetic tests Quarter Horse breeders ask about.",
    card: "Fees, pedigrees, shipped semen and the genetic panel.",
  },
  {
    value: "thoroughbred",
    path: "/stallions/thoroughbreds",
    short: "TB",
    title: "Thoroughbreds",
    singular: "Thoroughbred",
    lead: "Thoroughbred stallions standing at stud. Fees, where they stand and pedigrees. Thoroughbred foals are only registered from live cover.",
    card: "Fees, pedigrees and live cover.",
  },
] as const;

export type MarketValue = (typeof MARKETS)[number]["value"];

export const OTHER_BREEDS = BREEDS.filter((b) => b.value !== "quarter_horse" && b.value !== "thoroughbred");

const DIRECTORY_KEY = "stayblz.stallions.directory";

export const marketOf = (breed: string) => MARKETS.find((m) => m.value === breed) ?? null;

/** Directory for a known breed. Anything else (blank or a value this site does not list) is the fix-up page. */
export function directoryPath(breed: string): string {
  const market = marketOf(breed);
  if (market) return market.path;
  if (OTHER_BREEDS.some((b) => b.value === breed)) return `/stallions/other/${breed}`;
  return "/stallions/needs-breed";
}

export function breedValueFromPath(pathname: string): string {
  const market = MARKETS.find((m) => m.path === pathname);
  if (market) return market.value;
  const other = pathname.match(/^\/stallions\/other\/([a-z_]+)$/);
  if (other && OTHER_BREEDS.some((b) => b.value === other[1])) return other[1];
  return "";
}

/** Breed the visitor is inside: the path, or ?breed= on mating and compare. */
export function breedInView(pathname: string, search: string): string {
  const fromPath = breedValueFromPath(pathname);
  if (fromPath) return fromPath;
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("breed") ?? "";
  return isKnownBreed(query) ? query : "";
}

export function directoryActive(pathname: string): boolean {
  return (
    pathname === "/stallions" ||
    MARKETS.some((m) => m.path === pathname) ||
    pathname === "/stallions/needs-breed" ||
    /^\/stallions\/other(\/[a-z_]+)?$/.test(pathname)
  );
}

export function directoryTitle(breed: string): string {
  return marketOf(breed)?.title ?? `${breedLabel(breed)} stallions`;
}

export function directoryLead(breed: string): string {
  return marketOf(breed)?.lead ?? `${breedLabel(breed)} stallions. Fees, where they stand and pedigrees.`;
}

export function countLabel(breed: string, total: number): string {
  const name = marketOf(breed)?.singular ?? breedLabel(breed);
  return `${total.toLocaleString("en-US")} ${name} ${total === 1 ? "stallion" : "stallions"}`;
}

export function searchWithoutBreed(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.delete("breed");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function registryHint(breed: string): string {
  if (breed === "thoroughbred") return "e.g. The Jockey Club";
  if (breed === "quarter_horse") return "e.g. AQHA";
  if (breed === "standardbred") return "e.g. USTA";
  return "e.g. The Jockey Club, AQHA, USTA";
}

const GROUP_ORDER = ["unset", "quarter_horse", "thoroughbred", ...OTHER_BREEDS.map((b) => b.value)];

export function groupStallions<T extends { breed: string }>(list: T[]) {
  const buckets = new Map<string, T[]>();
  for (const stallion of list) {
    const key = isKnownBreed(stallion.breed) ? stallion.breed : "unset";
    const rows = buckets.get(key) ?? [];
    rows.push(stallion);
    buckets.set(key, rows);
  }
  return GROUP_ORDER.filter((key) => buckets.has(key)).map((key) => ({
    key,
    title: key === "unset" ? "Breed not set" : directoryTitle(key),
    needsBreed: key === "unset",
    items: buckets.get(key) ?? [],
  }));
}

function directoryLabel(path: string): string {
  const breed = breedValueFromPath(path);
  if (breed) return marketOf(breed)?.title ?? breedLabel(breed);
  if (path === "/stallions/needs-breed") return "Breed not set";
  if (path.startsWith("/stallions/other")) return "Other breeds";
  return "Stallions";
}

/** Last breed directory in this browser, so Back and the Directory tab can return to it. */
export function rememberDirectory(pathname: string, search: string) {
  if (!/^\/stallions\/(quarter-horses|thoroughbreds|needs-breed|other(\/[a-z_]+)?)$/.test(pathname)) return;
  try {
    localStorage.setItem(DIRECTORY_KEY, `${pathname}${search}`);
  } catch {
    /* storage blocked: the address still holds the breed */
  }
}

export function rememberedDirectory(): { to: string; label: string } | null {
  try {
    const value = localStorage.getItem(DIRECTORY_KEY) ?? "";
    const split = value.indexOf("?");
    const path = split === -1 ? value : value.slice(0, split);
    const query = split === -1 ? "" : value.slice(split);
    if (!/^\/stallions\/(quarter-horses|thoroughbreds|needs-breed|other(\/[a-z_]+)?)$/.test(path)) return null;
    const safeQuery = query && /^\?[A-Za-z0-9=&_.%,+\-']+$/.test(query) ? query : "";
    return { to: `${path}${safeQuery}`, label: directoryLabel(path) };
  } catch {
    return null;
  }
}
