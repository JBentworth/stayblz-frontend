import { ApiError, api } from "../../api";
import { auctionExamplesEnabled, auctionMissing } from "./api";
import { safeHttp, textOf } from "./format";

/** Fixture id for the labelled Hip 155 page (Omaha Beach x Blenheim Palace). */
export const FIXTURE_CATALOG_ID = "fixture-ft-155";

export interface CatalogHorse {
  name: string;
  href?: string;
  year?: string;
}

export interface CatalogPedigree {
  subject: string;
  sire: CatalogHorse;
  dam: CatalogHorse;
  ss: CatalogHorse;
  sd: CatalogHorse;
  ds: CatalogHorse;
  dd: CatalogHorse;
  sss: CatalogHorse;
  ssd: CatalogHorse;
  sds: CatalogHorse;
  sdd: CatalogHorse;
  dss: CatalogHorse;
  dsd: CatalogHorse;
  dds: CatalogHorse;
  ddd: CatalogHorse;
}

export interface CatalogEntry {
  name: string;
  sexSire: string;
  blackType: boolean;
  grades: string[];
  indent: number;
  earnings: string;
  updated: { old: string; new: string } | null;
  detail: string;
  href?: string;
}

export interface CatalogDam {
  label: string;
  name: string;
  by: string;
  blackType: boolean;
  detail: string;
  entries: CatalogEntry[];
}

export interface CatalogRecord {
  starts: number | null;
  wins: number | null;
  places: number | null;
  shows: number | null;
  earnings: number | null;
  currency: string;
}

export interface SaleCatalogPage {
  id: string;
  hip: string;
  barn: string;
  consignor: string;
  title: string;
  foalingDate: string;
  pedigree: CatalogPedigree;
  sireParagraph: string;
  dams: CatalogDam[];
  footerFlags: string[];
  dateCode: string;
  result: { status: string; price: number | null; currency: string; buyer: string } | null;
  officialCatalogUrl: string;
  saleName: string;
  saleDate: string;
  horseId: string | null;
  racingAs: { name: string; href?: string; record: CatalogRecord | null } | null;
}

const EMPTY_HORSE: CatalogHorse = { name: "" };

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function str(value: unknown): string {
  return textOf(value);
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function horseFrom(value: unknown): CatalogHorse {
  if (typeof value === "string") return { name: value.trim() };
  const bag = record(value);
  if (!bag) return { ...EMPTY_HORSE };
  const horseId = str(bag.horseId ?? bag.horse_id);
  const href = str(bag.href);
  const safe = href.startsWith("/") && !href.startsWith("//") ? href : horseId ? `/racing/horses/${horseId}` : "";
  return {
    name: str(bag.name ?? bag.horseName) || "",
    year: str(bag.year ?? bag.yob) || undefined,
    href: safe || undefined,
  };
}

function at(root: Record<string, unknown> | null, path: string[]): CatalogHorse {
  let cur: unknown = root;
  for (const key of path) {
    const bag = record(cur);
    if (!bag) return { ...EMPTY_HORSE };
    cur = bag[key];
  }
  return horseFrom(cur);
}

function pedigreeFrom(value: unknown, title: string): CatalogPedigree {
  const bag = record(value);
  const flat = (key: string, path: string[]) => {
    const direct = bag ? horseFrom(bag[key]) : EMPTY_HORSE;
    if (direct.name) return direct;
    return at(bag, path);
  };
  return {
    subject: str(bag?.subject ?? bag?.name) || title,
    sire: flat("sire", ["sire"]),
    dam: flat("dam", ["dam"]),
    ss: flat("ss", ["sire", "sire"]),
    sd: flat("sd", ["sire", "dam"]),
    ds: flat("ds", ["dam", "sire"]),
    dd: flat("dd", ["dam", "dam"]),
    sss: flat("sss", ["sire", "sire", "sire"]),
    ssd: flat("ssd", ["sire", "sire", "dam"]),
    sds: flat("sds", ["sire", "dam", "sire"]),
    sdd: flat("sdd", ["sire", "dam", "dam"]),
    dss: flat("dss", ["dam", "sire", "sire"]),
    dsd: flat("dsd", ["dam", "sire", "dam"]),
    dds: flat("dds", ["dam", "dam", "sire"]),
    ddd: flat("ddd", ["dam", "dam", "dam"]),
  };
}

function entryFrom(value: unknown): CatalogEntry | null {
  const bag = record(value);
  if (!bag) return null;
  const name = str(bag.name);
  if (!name) return null;
  const updatedBag = record(bag.updated);
  const oldValue = str(updatedBag?.old);
  const newValue = str(updatedBag?.new);
  const href = str(bag.href);
  const horseId = str(bag.horseId ?? bag.horse_id);
  const safe = href.startsWith("/") && !href.startsWith("//") ? href : horseId ? `/racing/horses/${horseId}` : "";
  const grades = Array.isArray(bag.grades) ? bag.grades.map((item) => str(item)).filter(Boolean) : [];
  return {
    name,
    sexSire: str(bag.sexSire ?? bag.sex_sire ?? bag.by),
    blackType: bag.blackType === true || bag.black_type === true,
    grades,
    indent: Math.max(0, Math.min(4, num(bag.indent) ?? 0)),
    earnings: str(bag.earnings),
    updated: oldValue && newValue ? { old: oldValue, new: newValue } : null,
    detail: str(bag.detail ?? bag.text ?? bag.record),
    href: safe || undefined,
  };
}

function damFrom(value: unknown, index: number): CatalogDam | null {
  const bag = record(value);
  if (!bag) return null;
  const entries = (Array.isArray(bag.entries) ? bag.entries : []).map(entryFrom).filter((entry): entry is CatalogEntry => !!entry);
  const name = str(bag.name);
  if (!name && entries.length === 0) return null;
  return {
    label: str(bag.label) || `${index + 1}${index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"} dam`,
    name,
    by: str(bag.by ?? bag.sire),
    blackType: bag.blackType === true || bag.black_type === true,
    detail: str(bag.detail ?? bag.text ?? bag.summary),
    entries,
  };
}

function resultFrom(value: unknown): SaleCatalogPage["result"] {
  const bag = record(value);
  if (!bag) return null;
  const status = str(bag.status);
  if (!status && num(bag.price) == null) return null;
  return {
    status,
    price: num(bag.price),
    currency: str(bag.currency) || "USD",
    buyer: str(bag.buyer),
  };
}

function recordFrom(value: unknown): CatalogRecord | null {
  const bag = record(value);
  if (!bag) return null;
  const starts = num(bag.starts);
  const wins = num(bag.wins);
  const places = num(bag.places);
  const shows = num(bag.shows);
  const earnings = num(bag.earnings);
  if (starts == null && wins == null && places == null && shows == null && earnings == null) return null;
  return {
    starts,
    wins,
    places,
    shows,
    earnings,
    currency: str(bag.currency) || "USD",
  };
}

function flagsFrom(value: unknown): string[] {
  if (!Array.isArray(value)) {
    const one = str(value);
    return one ? [one] : [];
  }
  return value.map((item) => str(item)).filter(Boolean);
}

export function pageFrom(value: unknown): SaleCatalogPage | null {
  const outer = record(value);
  if (!outer) return null;
  const bag = record(outer.page) ?? record(outer.catalogPage) ?? outer;
  const id = str(bag.id);
  if (!id) return null;
  const title = str(bag.title) || "Catalog page";
  const sale = record(bag.sale);
  const racing = record(bag.racingAs ?? bag.racing_as ?? bag.nowRacingAs);
  const racingHref = str(racing?.href);
  const racingHorse = str(racing?.horseId ?? racing?.horse_id);
  const dams = (Array.isArray(bag.dams) ? bag.dams : []).map(damFrom).filter((dam): dam is CatalogDam => !!dam);
  return {
    id,
    hip: str(bag.hip ?? bag.hipNo ?? bag.hip_no) || "—",
    barn: str(bag.barn),
    consignor: str(bag.consignor),
    title,
    foalingDate: str(bag.foalingDate ?? bag.foaling_date),
    pedigree: pedigreeFrom(bag.pedigree, title),
    sireParagraph: str(bag.sireParagraph ?? bag.sire_paragraph ?? bag.sireSummary),
    dams,
    footerFlags: flagsFrom(bag.footerFlags ?? bag.footer_flags ?? bag.footer),
    dateCode: str(bag.dateCode ?? bag.date_code),
    result: resultFrom(bag.result ?? bag.saleResult ?? bag.sale_result),
    officialCatalogUrl: safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url ?? bag.catalogUrl) ?? "",
    saleName: str(bag.saleName ?? bag.sale_name ?? sale?.name),
    saleDate: str(bag.saleDate ?? bag.sale_date ?? sale?.date ?? sale?.start_date),
    horseId: str(bag.horseId ?? bag.horse_id) || null,
    racingAs: racing && str(racing.name)
      ? {
          name: str(racing.name),
          href: racingHref.startsWith("/") && !racingHref.startsWith("//") ? racingHref : racingHorse ? `/racing/horses/${racingHorse}` : undefined,
          record: recordFrom(racing.record),
        }
      : null,
  };
}

export function pagesFrom(body: unknown): SaleCatalogPage[] {
  const list = Array.isArray(body)
    ? body
    : Array.isArray(record(body)?.pages)
      ? (record(body)?.pages as unknown[])
      : Array.isArray(record(body)?.catalogPages)
        ? (record(body)?.catalogPages as unknown[])
        : record(body)?.page
          ? [record(body)?.page]
          : [];
  return list.map(pageFrom).filter((page): page is SaleCatalogPage => !!page);
}

function horse(name: string, year?: string, href?: string): CatalogHorse {
  return { name, year, href };
}

/** Hip 155 from the October 23, 2023 yearling catalog: Barn 2, Indian Creek, Omaha Beach x Blenheim Palace. */
export function fixtureCatalogPage(): SaleCatalogPage {
  const here = `/auction/catalog/fixture/${FIXTURE_CATALOG_ID}`;
  return {
    id: FIXTURE_CATALOG_ID,
    hip: "155",
    barn: "Barn 2",
    consignor: "Consigned by Indian Creek, Agent",
    title: "Dark Bay or Brown Filly",
    foalingDate: "2022-04-26",
    saleName: "Kentucky October Yearlings",
    saleDate: "2023-10-23",
    officialCatalogUrl: "https://www.fasigtipton.com/catalogs/2023/1023/155.pdf",
    dateCode: "7-23",
    footerFlags: ["Breeders' Cup nominated.", "KTDF."],
    result: { status: "sold", price: 240000, currency: "USD", buyer: "Kindred Stables" },
    horseId: null,
    racingAs: {
      name: "Fixture Palace",
      record: { starts: 4, wins: 1, places: 1, shows: 0, earnings: 86400, currency: "USD" },
    },
    sireParagraph:
      "By OMAHA BEACH (2016), black type winner of 5 races, $1,651,800, Arkansas Derby [G1], Santa Anita Sprint Championship S. [G1], Malibu S. [G1], Rebel S. [G2], 2nd Breeders' Cup Dirt Mile [G1]. His first foals are 2-year-olds of 2023. Sire of 8 wnrs, $636,018, including Hot Beach ($103,920, Ellis Park Debutante S.), black type-placed Pirate [G1], Launch [G3], etc.",
    pedigree: {
      subject: "Dark Bay/Br. Filly",
      sire: horse("Omaha Beach", undefined, `${here}#omaha-beach`),
      dam: horse("Blenheim Palace", "2013"),
      ss: horse("War Front", undefined, `${here}#war-front`),
      sd: horse("Charming"),
      ds: horse("Medaglia d'Oro"),
      dd: horse("Pleasant Home", undefined, `${here}#pleasant-home`),
      sss: horse("Danzig"),
      ssd: horse("Starry Dreamer"),
      sds: horse("Seeking the Gold"),
      sdd: horse("Take Charge Lady"),
      dss: horse("El Prado (IRE)"),
      dsd: horse("Cappucino Bay"),
      dds: horse("Seeking the Gold"),
      ddd: horse("Our Country Place"),
    },
    dams: [
      {
        label: "1st dam",
        name: "Blenheim Palace",
        by: "Medaglia d'Oro",
        blackType: false,
        detail: "Winner at 4, $106,410. Sister to Hereditary. Dam of 2 foals of racing age, including a 2-year-old of 2023, one to race, which is unplaced.",
        entries: [],
      },
      {
        label: "2nd dam",
        name: "Pleasant Home",
        by: "Seeking the Gold",
        blackType: true,
        detail: "5 wins at 3 and 4, $1,378,070, Breeders' Cup Distaff [G1] (BEL, $1,040,000), Bed o' Roses Breeders' Cup H. [G3] (AQU, $95,220), 2nd Spinster S. [G1] (KEE, $100,000), Ballerina S. [G1] (SAR, $50,000). Sister to COUNTRY HIDEAWAY. Dam of 9 foals to race, 8 winners, including--",
        entries: [
          {
            name: "Pleasant Orb",
            sexSire: "f. by Orb",
            blackType: true,
            grades: ["G1"],
            indent: 1,
            earnings: "$122,865",
            updated: null,
            detail: "Winner at 3, 2nd Longines Acorn S. [G1] (BEL, $60,000), 3rd Hollywood Wildcat S. (GP, $7,425).",
          },
          {
            name: "Hereditary",
            sexSire: "g. by Medaglia d'Oro",
            blackType: true,
            grades: [],
            indent: 1,
            earnings: "$302,005",
            updated: null,
            detail: "9 wins, 4 to 11, 2nd Downs At Albuquerque H. (ALB, $40,000), Veterans S. (ZIA, $11,000), etc.",
          },
          {
            name: "Magical World",
            sexSire: "",
            blackType: false,
            grades: [],
            indent: 1,
            earnings: "$39,141",
            updated: null,
            detail: "Winner. Dam of 4 foals to race, all winners, incl.--",
          },
          {
            name: "Guarana",
            sexSire: "f. by Ghostzapper",
            blackType: true,
            grades: ["G1"],
            indent: 2,
            earnings: "$1,078,268",
            updated: null,
            detail: "5 wins in 6 starts to 4, Acorn S. [G1] (BEL, $375,000), CCA Oaks [G1] (SAR, $275,000), Madison S. [G1] (KEE, $150,000), 2nd Cotillion S. [G1] (PRX, $182,000).",
            href: `${here}#guarana`,
          },
          {
            name: "Beatbox",
            sexSire: "c. by Pioneerof the Nile",
            blackType: true,
            grades: [],
            indent: 2,
            earnings: "$254,248",
            updated: { old: "$244,536", new: "$254,248" },
            detail: "5 wins, 3 to 5, 2023, Dust Commander S. (TP, $60,608), etc.",
          },
          {
            name: "Magic Dance",
            sexSire: "f. by More Than Ready",
            blackType: true,
            grades: ["G2"],
            indent: 2,
            earnings: "$191,083",
            updated: null,
            detail: "3 wins at 2 and 4, Debutante S. [L] (CD, $75,175), 3rd Adirondack S. [G2] (SAR, $24,000).",
          },
          {
            name: "Trophy Wife",
            sexSire: "",
            blackType: false,
            grades: [],
            indent: 1,
            earnings: "$184,460",
            updated: null,
            detail: "3 wins at 3 and 4. Dam of 4 winners, including--",
          },
          {
            name: "High Tech",
            sexSire: "f. by Data Link",
            blackType: true,
            grades: ["L"],
            indent: 2,
            earnings: "$93,974",
            updated: null,
            detail: "Winner at 2 and 3, 2nd Indiana Grand S. [L] (IND, $37,600).",
          },
          {
            name: "Power Move",
            sexSire: "f. by More Than Ready",
            blackType: true,
            grades: ["L"],
            indent: 2,
            earnings: "$73,455",
            updated: null,
            detail: "Winner at 2, 2nd Tempted S. [L] (AQU, $30,000).",
          },
          {
            name: "S' Avall",
            sexSire: "",
            blackType: false,
            grades: [],
            indent: 1,
            earnings: "",
            updated: null,
            detail: "Unraced. Dam of Tale of S'avall (c. by Tale of Ekati) 4 wins, $364,517; Pleasant Tales (f. by Tale of Ekati) $216,818. Granddam of--",
          },
          {
            name: "Fortyfiveseventy",
            sexSire: "f. by Perfect Timber",
            blackType: false,
            grades: [],
            indent: 2,
            earnings: "$149,070",
            updated: { old: "$145,349", new: "$149,070" },
            detail: "to 3, 2023.",
          },
        ],
      },
      {
        label: "3rd dam",
        name: "Our Country Place",
        by: "Pleasant Colony",
        blackType: false,
        detail: "Unraced. Half-sister to SKY BEAUTY [G1] ($1,336,000, champion, Filly Triple Crown, dam of HURRICANE CAT [G3]; granddam of GROWL; great-granddam of QUASAR, horse of the year, champion; VIOLENCE [G1], $623,000; etc.), Silence Beauty (JPN) (dam of TALE OF EKATI [G1], $1,182,992, sire; etc.), etc. Dam of PLEASANT HOME (above), COUNTRY HIDEAWAY [G2] ($762,568, dam of BOCA GRANDE [G2], $515,570; VACATION [G3]), Matlacha Pass (2 wins, dam of POINT OF ENTRY [G1], $2,494,490; etc.).",
        entries: [],
      },
    ],
  };
}

function newest(pages: SaleCatalogPage[]): SaleCatalogPage[] {
  return [...pages].sort((a, b) => Date.parse(b.saleDate || "") - Date.parse(a.saleDate || ""));
}

export async function loadCatalogPages(horseId: string, signal?: AbortSignal): Promise<{ pages: SaleCatalogPage[]; example: boolean }> {
  try {
    const body = await api.get<unknown>(`/api/horses/${encodeURIComponent(horseId)}/catalog-pages`, { signal });
    const pages = newest(pagesFrom(body));
    if (pages.length) return { pages, example: false };
    if (auctionExamplesEnabled()) return { pages: [fixtureCatalogPage()], example: true };
    return { pages: [], example: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (auctionExamplesEnabled() && auctionMissing(error)) return { pages: [fixtureCatalogPage()], example: true };
    return { pages: [], example: false };
  }
}

export async function loadCatalogPage(
  horseId: string,
  pageId: string,
  signal?: AbortSignal,
): Promise<{ page: SaleCatalogPage | null; example: boolean; missing: boolean; error: string }> {
  const list = await loadCatalogPages(horseId, signal);
  const found = list.pages.find((page) => page.id === pageId);
  if (found) return { page: found, example: list.example, missing: false, error: "" };
  try {
    const body = await api.get<unknown>(`/api/auction/catalog-pages/${encodeURIComponent(pageId)}`, { signal });
    const page = pageFrom(record(body)?.page ?? body);
    if (page) return { page, example: false, missing: false, error: "" };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (!(error instanceof ApiError) || !auctionMissing(error)) {
      return { page: null, example: false, missing: false, error: error instanceof Error ? error.message : "This catalog page could not be loaded." };
    }
  }
  return { page: null, example: false, missing: true, error: "" };
}

export type CatalogMatchReason = "name" | "sire_dam" | "family";

export interface CatalogSearchHit {
  catalogPageId: string;
  horseId: string | null;
  displayName: string;
  hip: string;
  sale: string;
  saleDate: string;
  sire: string;
  dam: string;
  matchReason: CatalogMatchReason;
  foalingYear?: string;
}

const FIXTURE_HITS: CatalogSearchHit[] = [
  {
    catalogPageId: FIXTURE_CATALOG_ID,
    horseId: null,
    displayName: "Omaha Beach – Blenheim Palace filly, 2022",
    hip: "155",
    sale: "Kentucky October Yearlings",
    saleDate: "2023-10-23",
    sire: "Omaha Beach",
    dam: "Blenheim Palace",
    matchReason: "sire_dam",
  },
];

function reasonOf(value: unknown): CatalogMatchReason {
  const raw = str(value).toLowerCase().replace(/&/g, "and").replace(/[\s-]+/g, "_");
  if (raw === "sire_dam" || raw === "sire_and_dam" || raw === "sireanddam") return "sire_dam";
  if (raw === "family") return "family";
  return "name";
}

export function catalogHitFrom(value: unknown): CatalogSearchHit | null {
  const bag = record(value);
  if (!bag) return null;
  const catalogPageId = str(bag.catalogPageId ?? bag.catalog_page_id ?? bag.id);
  const displayName = str(bag.displayName ?? bag.display_name ?? bag.name);
  if (!catalogPageId || !displayName) return null;
  const horseId = str(bag.horseId ?? bag.horse_id);
  return {
    catalogPageId,
    horseId: horseId || null,
    displayName,
    hip: str(bag.hip) || "—",
    sale: str(bag.sale ?? bag.saleName ?? bag.sale_name),
    saleDate: str(bag.saleDate ?? bag.sale_date),
    sire: str(bag.sire),
    dam: str(bag.dam),
    matchReason: reasonOf(bag.matchReason ?? bag.match_reason),
    foalingYear: str(bag.foalingYear ?? bag.foaling_year ?? bag.year) || undefined,
  };
}

export function catalogHitPath(hit: CatalogSearchHit): string {
  const horse = hit.horseId || "catalog";
  return `/auction/catalog/${encodeURIComponent(horse)}/${encodeURIComponent(hit.catalogPageId)}`;
}

export function catalogHitLine(hit: CatalogSearchHit): string {
  const year = /^\d{4}/.test(hit.saleDate) ? hit.saleDate.slice(0, 4) : "";
  const sale = year && !hit.sale.includes(year) ? `${hit.sale} ${year}` : hit.sale;
  return `Hip ${hit.hip}${sale ? ` · ${sale}` : ""}`;
}

export function catalogPedigreeLine(hit: CatalogSearchHit): string {
  return `by ${hit.sire} – ${hit.dam}`;
}

const UNNAMED_TITLE = /^(?:dark |light )?(?:bay or brown |bay\/br\.? )?(?:filly|colt|mare|gelding|horse|ridgling)$|^(?:bay|brown|chestnut|gray|grey|black|roan|sorrel)\s+(?:filly|colt|mare|gelding)$/i;

/** Registered name when the catalog has one. A color-and-sex title becomes "Sire – Dam filly, 2022". */
export function catalogDisplayTitle(hit: CatalogSearchHit): string {
  const given = hit.displayName.trim();
  if (given && !UNNAMED_TITLE.test(given)) return given;
  const sex = (/\b(filly|colt|mare|gelding|ridgling)\b/i.exec(given)?.[1] ?? "horse").toLowerCase();
  const year = hit.foalingYear && /^\d{4}$/.test(hit.foalingYear) ? hit.foalingYear : "";
  const titled = `${hit.sire} – ${hit.dam} ${sex}`;
  return year ? `${titled}, ${year}` : titled;
}

export function catalogReasonLabel(reason: CatalogMatchReason): string {
  if (reason === "sire_dam") return "Sire & dam";
  if (reason === "family") return "Family";
  return "Name";
}

export function fixtureCatalogSearch(q: string): CatalogSearchHit[] {
  const tokens = q.toLowerCase().split(/\s+/).filter((token) => token.length > 1);
  if (!tokens.length) return [];
  return FIXTURE_HITS.filter((hit) => {
    const hay = `${hit.displayName} ${hit.sire} ${hit.dam} ${hit.hip} ${hit.sale}`.toLowerCase();
    return tokens.every((token) => hay.includes(token));
  });
}

export async function searchCatalog(q: string, signal?: AbortSignal): Promise<CatalogSearchHit[]> {
  try {
    const body = await api.get<unknown>(`/api/search/catalog?q=${encodeURIComponent(q)}`, { signal });
    const bag = record(body);
    const list = Array.isArray(body) ? body : Array.isArray(bag?.hits) ? bag.hits : Array.isArray(bag?.results) ? bag.results : Array.isArray(bag?.catalog) ? bag.catalog : [];
    const hits = list.map(catalogHitFrom).filter((hit): hit is CatalogSearchHit => !!hit);
    if (hits.length) return hits;
    if (auctionExamplesEnabled()) return fixtureCatalogSearch(q);
    return [];
  } catch (error) {
    if (signal?.aborted) throw error;
    if (auctionExamplesEnabled() && auctionMissing(error)) return fixtureCatalogSearch(q);
    return [];
  }
}

/** Opens an unclaimed horse for a catalog page that is not linked yet. */
export async function createCatalogHorse(pageId: string): Promise<string> {
  const body = await api.post<unknown>(`/api/catalog-pages/${encodeURIComponent(pageId)}/horse`, {});
  const bag = record(body);
  const id = str(bag?.horseId ?? bag?.horse_id ?? record(bag?.horse)?.id ?? bag?.id);
  if (!id) throw new Error("Stayblz could not open a horse for this catalog page.");
  return id;
}
