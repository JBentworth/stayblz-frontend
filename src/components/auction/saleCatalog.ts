import { ApiError, api, apiRaw } from "../../api";
import { catalogBuiltPath } from "./CatalogEntry";
import { auctionExamplesEnabled, auctionMissing } from "./api";
import { catalogBreed, safeHttp, showDate, textOf } from "./format";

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

/** One span of catalog type. Emphasis comes from the data, not from guessing at the words. */
export interface CatalogRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  caps?: boolean;
  strike?: boolean;
  updated?: boolean;
  grade?: boolean;
}

export interface CatalogBlock {
  runs: CatalogRun[];
  indentLevel: number;
  updatedMarker?: boolean;
}

export interface CatalogDam {
  label: string;
  paragraphs: CatalogBlock[];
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
  sireParagraph: CatalogBlock;
  dams: CatalogDam[];
  footerFlags: string[];
  dateCode: string;
  result: { status: string; price: number | null; currency: string; buyer: string } | null;
  officialCatalogUrl: string;
  saleName: string;
  saleDate: string;
  /** Sale company, when the catalog names one. Empty when it does not. */
  saleCompany: string;
  /** When the page was taken from the official catalog. Empty when unknown. */
  sourceDate: string;
  horseId: string | null;
  /** known: render each run's bold and caps. unknown: the catalog has no font data, so the sheet stays plain. */
  emphasis: "known" | "unknown";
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

function listedHorse(bag: Record<string, unknown> | null, key: string, listName: string, index: number, path: string[]): CatalogHorse {
  const direct = bag ? horseFrom(bag[key]) : EMPTY_HORSE;
  if (direct.name) return direct;
  const nested = at(bag, path);
  if (nested.name) return nested;
  const list = bag && Array.isArray(bag[listName]) ? bag[listName] : [];
  return list[index] ? horseFrom(list[index]) : { ...EMPTY_HORSE };
}

function pedigreeFrom(value: unknown, title: string): CatalogPedigree {
  const bag = record(value);
  return {
    subject: str(bag?.subject ?? bag?.name) || title,
    sire: listedHorse(bag, "sire", "grandparents", -1, ["sire"]),
    dam: listedHorse(bag, "dam", "grandparents", -1, ["dam"]),
    ss: listedHorse(bag, "ss", "grandparents", 0, ["sire", "sire"]),
    sd: listedHorse(bag, "sd", "grandparents", 1, ["sire", "dam"]),
    ds: listedHorse(bag, "ds", "grandparents", 2, ["dam", "sire"]),
    dd: listedHorse(bag, "dd", "grandparents", 3, ["dam", "dam"]),
    sss: listedHorse(bag, "sss", "greatGrandparents", 0, ["sire", "sire", "sire"]),
    ssd: listedHorse(bag, "ssd", "greatGrandparents", 1, ["sire", "sire", "dam"]),
    sds: listedHorse(bag, "sds", "greatGrandparents", 2, ["sire", "dam", "sire"]),
    sdd: listedHorse(bag, "sdd", "greatGrandparents", 3, ["sire", "dam", "dam"]),
    dss: listedHorse(bag, "dss", "greatGrandparents", 4, ["dam", "sire", "sire"]),
    dsd: listedHorse(bag, "dsd", "greatGrandparents", 5, ["dam", "sire", "dam"]),
    dds: listedHorse(bag, "dds", "greatGrandparents", 6, ["dam", "dam", "sire"]),
    ddd: listedHorse(bag, "ddd", "greatGrandparents", 7, ["dam", "dam", "dam"]),
  };
}

function emphasisMarks(value: unknown, into: string[]) {
  const bag = record(value);
  if (!bag) return;
  const mark = str(bag.emphasis).toLowerCase();
  if (mark) into.push(mark);
  if (Array.isArray(bag.runs)) bag.runs.forEach((run) => emphasisMarks(run, into));
  if (Array.isArray(bag.paragraphs)) bag.paragraphs.forEach((paragraph) => emphasisMarks(paragraph, into));
}

/** A page is unknown when the catalog sent no font weights, not when every run happens to be plain. */
function emphasisFrom(bag: Record<string, unknown>): "known" | "unknown" {
  const top = str(bag.emphasis).toLowerCase();
  if (top === "unknown") return "unknown";
  if (top === "known") return "known";
  const marks: string[] = [];
  if (Array.isArray(bag.paragraphs)) bag.paragraphs.forEach((paragraph) => emphasisMarks(paragraph, marks));
  emphasisMarks(bag.sireParagraph, marks);
  if (Array.isArray(bag.dams)) bag.dams.forEach((dam) => emphasisMarks(dam, marks));
  if (marks.length > 0 && marks.every((mark) => mark === "unknown")) return "unknown";
  return "known";
}

function plainBlock(block: CatalogBlock): CatalogBlock {
  return { ...block, runs: block.runs.map((run) => ({ ...run, bold: false, caps: false })) };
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

function runFrom(value: unknown): CatalogRun | null {
  const bag = record(value);
  if (!bag) return null;
  const text = str(bag.text);
  if (!text) return null;
  return {
    text,
    bold: bag.bold === true,
    caps: bag.caps === true,
    strike: bag.strike === true,
    updated: bag.updated === true,
    grade: bag.grade === true,
  };
}

function blockFrom(value: unknown): CatalogBlock | null {
  const bag = record(value);
  if (!bag) return null;
  const runs = (Array.isArray(bag.runs) ? bag.runs : []).map(runFrom).filter((run): run is CatalogRun => !!run);
  if (!runs.length) return null;
  return {
    runs,
    indentLevel: Math.max(0, num(bag.indentLevel ?? bag.indent) ?? 0),
    updatedMarker: bag.updatedMarker === true || bag.updated_marker === true,
  };
}

function sireFrom(value: unknown): CatalogBlock {
  if (typeof value === "string" && value.trim()) return { indentLevel: 0, runs: [{ text: value.trim(), bold: true }] };
  return blockFrom(value) ?? { indentLevel: 0, runs: [] };
}

/** Older payloads used a name plus blackType. Caps are not guessed from that flag. */
function legacyBlocks(bag: Record<string, unknown>, entries: CatalogEntry[]): CatalogBlock[] {
  const blocks: CatalogBlock[] = [];
  const name = str(bag.name);
  const by = str(bag.by ?? bag.sire);
  const detail = str(bag.detail ?? bag.text ?? bag.summary);
  const winner = bag.blackType === true || bag.black_type === true;
  if (name || detail) {
    const runs: CatalogRun[] = [];
    if (name) runs.push({ text: name, caps: true, bold: winner });
    if (by) runs.push({ text: `, by ${by}` });
    if (detail) runs.push({ text: `${name || by ? ". " : ""}${detail}` });
    blocks.push({ indentLevel: 0, runs });
  }
  for (const entry of entries) {
    const runs: CatalogRun[] = [{ text: entry.name, bold: entry.blackType }];
    if (entry.sexSire) runs.push({ text: ` (${entry.sexSire})` });
    if (entry.detail) runs.push({ text: `. ${entry.detail}` });
    if (entry.updated) {
      runs.push({ text: " " }, { text: entry.updated.old, strike: true }, { text: " " }, { text: entry.updated.new, updated: true });
    } else if (entry.earnings) runs.push({ text: `, ${entry.earnings}` });
    blocks.push({ indentLevel: entry.indent, updatedMarker: !!entry.updated, runs });
  }
  return blocks;
}

function damFrom(value: unknown, index: number): CatalogDam | null {
  const bag = record(value);
  if (!bag) return null;
  const paragraphs = Array.isArray(bag.paragraphs)
    ? bag.paragraphs.map(blockFrom).filter((block): block is CatalogBlock => !!block)
    : legacyBlocks(bag, (Array.isArray(bag.entries) ? bag.entries : []).map(entryFrom).filter((entry): entry is CatalogEntry => !!entry));
  if (!paragraphs.length) return null;
  return {
    label: str(bag.label) || `${index + 1}${index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"} dam`,
    paragraphs,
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
  const emphasis = emphasisFrom(bag);
  const dams = (Array.isArray(bag.dams) ? bag.dams : []).map(damFrom).filter((dam): dam is CatalogDam => !!dam);
  const sireParagraph = sireFrom(bag.sireParagraph ?? bag.sire_paragraph ?? bag.sireSummary);
  const page: SaleCatalogPage = {
    id,
    hip: str(bag.hip ?? bag.hipNo ?? bag.hip_no) || "—",
    barn: str(bag.barn),
    consignor: str(bag.consignor),
    title,
    foalingDate: str(bag.foalingDate ?? bag.foaling_date),
    pedigree: pedigreeFrom(bag.pedigree, title),
    sireParagraph: emphasis === "unknown" ? plainBlock(sireParagraph) : sireParagraph,
    dams: emphasis === "unknown" ? dams.map((dam) => ({ ...dam, paragraphs: dam.paragraphs.map(plainBlock) })) : dams,
    footerFlags: flagsFrom(bag.footerFlags ?? bag.footer_flags ?? bag.flags ?? bag.footer),
    dateCode: str(bag.dateCode ?? bag.date_code ?? bag.pageCode),
    result: resultFrom(bag.result ?? bag.saleResult ?? bag.sale_result),
    officialCatalogUrl: safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url ?? bag.catalogUrl) ?? "",
    saleName: str(bag.saleName ?? bag.sale_name ?? sale?.name),
    saleDate: str(bag.saleDate ?? bag.sale_date ?? sale?.date ?? sale?.start_date),
    saleCompany: str(bag.saleCompany ?? bag.sale_company ?? bag.company ?? bag.house ?? sale?.company ?? sale?.house ?? sale?.saleCompany ?? sale?.sale_company),
    sourceDate: str(bag.sourceDate ?? bag.source_date ?? bag.fetchedAt ?? bag.fetched_at ?? bag.asOf ?? bag.as_of ?? sale?.fetchedAt ?? sale?.fetched_at ?? sale?.sourceDate ?? sale?.source_date),
    horseId: str(bag.horseId ?? bag.horse_id) || null,
    emphasis,
    racingAs: racing && str(racing.name)
      ? {
          name: str(racing.name),
          href: racingHref.startsWith("/") && !racingHref.startsWith("//") ? racingHref : racingHorse ? `/racing/horses/${racingHorse}` : undefined,
          record: recordFrom(racing.record),
        }
        : null,
  };
  return withProvenance(page, outer, bag);
}

/** Company, sale, hip, source date, and official link from any catalog payload shape. */
export function readProvenance(value: unknown): { company: string; sale: string; hip: string; sourceDate: string; url: string } {
  const bag = record(value);
  const empty = { company: "", sale: "", hip: "", sourceDate: "", url: "" };
  if (!bag) return empty;
  const nested = [record(bag.provenance), record(bag.catalogSource), record(bag.catalog_source), record(bag.source)].filter((item): item is Record<string, unknown> => !!item);
  const roots = [...nested, bag];
  const pick = (read: (root: Record<string, unknown>) => string) => {
    for (const root of roots) {
      const found = read(root);
      if (found) return found;
    }
    return "";
  };
  const saleOf = (root: Record<string, unknown>) => record(root.sale);
  const url = pick((root) => safeHttp(root.url ?? root.sourceUrl ?? root.source_url ?? root.officialCatalogUrl ?? root.official_catalog_url ?? root.catalogUrl ?? root.href) ?? "");
  const company = pick((root) => str(root.company ?? root.house ?? root.saleCompany ?? root.sale_company ?? saleOf(root)?.company ?? saleOf(root)?.house ?? saleOf(root)?.saleCompany)) || catalogCompanyFromUrl(url);
  const sale = pick((root) => str(root.saleName ?? root.sale_name) || (typeof root.sale === "string" ? root.sale.trim() : "") || str(saleOf(root)?.name ?? saleOf(root)?.saleName));
  const hip = pick((root) => str(root.hip ?? root.hipNo ?? root.hip_no ?? saleOf(root)?.hip));
  const sourceDate = pick((root) => str(root.sourceDate ?? root.source_date ?? root.fetchedAt ?? root.fetched_at ?? root.asOf ?? root.as_of ?? root.date ?? saleOf(root)?.fetchedAt ?? saleOf(root)?.fetched_at ?? saleOf(root)?.date ?? saleOf(root)?.saleDate));
  return { company, sale, hip, sourceDate, url };
}

function withProvenance(page: SaleCatalogPage, ...sources: unknown[]): SaleCatalogPage {
  const bits = sources.map(readProvenance);
  const first = (key: keyof ReturnType<typeof readProvenance>, current: string) => bits.map((bit) => bit[key]).find(Boolean) || current;
  return {
    ...page,
    saleCompany: first("company", page.saleCompany),
    saleName: first("sale", page.saleName),
    sourceDate: first("sourceDate", page.sourceDate || page.saleDate) || page.sourceDate,
    officialCatalogUrl: first("url", page.officialCatalogUrl),
    hip: page.hip && page.hip !== "—" ? page.hip : first("hip", page.hip),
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

function run(text: string, flags: Partial<CatalogRun> = {}): CatalogRun {
  return { text, ...flags };
}
const win = (name: string) => run(name, { bold: true, caps: true });
const placed = (name: string) => run(name, { bold: true });
const grade = (mark: "1" | "2" | "3") => run(`[G${mark}]`, { bold: true, grade: true });
const listed = () => run("[L]");

function fixtureSire(): CatalogBlock {
  const b = (text: string) => run(text, { bold: true });
  return {
    indentLevel: 0,
    runs: [
      b("By "),
      run("Omaha Beach", { bold: true, caps: true }),
      b(" (2016), black type winner of 5 races, $1,651,800, Arkansas Derby "),
      run("[G1]", { bold: true, grade: true }),
      b(", Santa Anita Sprint Championship S. "),
      run("[G1]", { bold: true, grade: true }),
      b(", Malibu S. "),
      run("[G1]", { bold: true, grade: true }),
      b(", Rebel S. "),
      run("[G2]", { bold: true, grade: true }),
      b(", 2nd Breeders' Cup Dirt Mile "),
      run("[G1]", { bold: true, grade: true }),
      b(". His first foals are 2-year-olds of 2023. Sire of 8 wnrs, $636,018, including Hot Beach ($103,920, Ellis Park Debutante S.), black type-placed Pirate "),
      run("[G1]", { bold: true, grade: true }),
      b(", Launch "),
      run("[G3]", { bold: true, grade: true }),
      b(", etc."),
    ],
  };
}

function fixtureDams(): CatalogDam[] {
  return [
    {
      label: "1st dam",
      paragraphs: [{
        indentLevel: 0,
        runs: [
          run("Blenheim Palace", { caps: true }),
          run(", by Medaglia d'Oro. Winner at 4, $106,410. Sister to "),
          placed("Hereditary"),
          run(". Dam of 2 foals of racing age, including a 2-year-old of 2023, one to race, which is unplaced."),
        ],
      }],
    },
    {
      label: "2nd dam",
      paragraphs: [
        {
          indentLevel: 0,
          runs: [
            win("Pleasant Home"),
            run(", by Seeking the Gold. 5 wins at 3 and 4, $1,378,070, Breeders' Cup Distaff "),
            grade("1"),
            run(" (BEL, $1,040,000), Bed o' Roses Breeders' Cup H. "),
            grade("3"),
            run(" (AQU, $95,220), 2nd Spinster S. "),
            grade("1"),
            run(" (KEE, $100,000), Ballerina S. "),
            grade("1"),
            run(" (SAR, $50,000). Sister to "),
            win("Country Hideaway"),
            run(". Dam of 9 foals to race, 8 winners, including--"),
          ],
        },
        {
          indentLevel: 1,
          runs: [
            placed("Pleasant Orb"),
            run(" (f. by Orb). Winner at 3, $122,865, 2nd Longines Acorn S. "),
            grade("1"),
            run(" (BEL, $60,000), 3rd Hollywood Wildcat S. (GP, $7,425)."),
          ],
        },
        {
          indentLevel: 1,
          runs: [
            placed("Hereditary"),
            run(" (g. by Medaglia d'Oro). 9 wins, 4 to 11, $302,005, 2nd Downs At Albuquerque H. (ALB, $40,000), Veterans S. (ZIA, $11,000), etc."),
          ],
        },
        {
          indentLevel: 1,
          runs: [run("Magical World. Winner, $39,141. Dam of 4 foals to race, all winners, incl.--")],
        },
        {
          indentLevel: 2,
          runs: [
            win("Guarana"),
            run(" (f. by Ghostzapper). 5 wins in 6 starts to 4, $1,078,268, Acorn S. "),
            grade("1"),
            run(" (BEL, $375,000), CCA Oaks "),
            grade("1"),
            run(" (SAR, $275,000), Madison S. "),
            grade("1"),
            run(" (KEE, $150,000), 2nd Cotillion S. "),
            grade("1"),
            run(" (PRX, $182,000)."),
          ],
        },
        {
          indentLevel: 2,
          updatedMarker: true,
          runs: [
            win("Beatbox"),
            run(" (c. by Pioneerof the Nile). 5 wins, 3 to 5, 2023, "),
            run("$244,536", { strike: true }),
            run(" "),
            run("$254,248", { updated: true }),
            run(", Dust Commander S. (TP, $60,608), etc."),
          ],
        },
        {
          indentLevel: 2,
          runs: [
            win("Magic Dance"),
            run(" (f. by More Than Ready). 3 wins at 2 and 4, $191,083, Debutante S. "),
            listed(),
            run(" (CD, $75,175), 3rd Adirondack S. "),
            grade("2"),
            run(" (SAR, $24,000)."),
          ],
        },
        {
          indentLevel: 1,
          runs: [run("Trophy Wife. 3 wins at 3 and 4, $184,460. Dam of 4 winners, including--")],
        },
        {
          indentLevel: 2,
          runs: [
            placed("High Tech"),
            run(" (f. by Data Link). Winner at 2 and 3, $93,974, 2nd Indiana Grand S. "),
            listed(),
            run(" (IND, $37,600)."),
          ],
        },
        {
          indentLevel: 2,
          runs: [
            placed("Power Move"),
            run(" (f. by More Than Ready). Winner at 2, $73,455, 2nd Tempted S. "),
            listed(),
            run(" (AQU, $30,000)."),
          ],
        },
        {
          indentLevel: 1,
          runs: [
            run("S' Avall. Unraced. Dam of "),
            placed("Tale of S'avall"),
            run(" (c. by Tale of Ekati) 4 wins, $364,517; "),
            placed("Pleasant Tales"),
            run(" (f. by Tale of Ekati) $216,818. Granddam of--"),
          ],
        },
        {
          indentLevel: 2,
          updatedMarker: true,
          runs: [
            placed("Fortyfiveseventy"),
            run(" (f. by Perfect Timber). to 3, 2023, "),
            run("$145,349", { strike: true }),
            run(" "),
            run("$149,070", { updated: true }),
            run("."),
          ],
        },
      ],
    },
    {
      label: "3rd dam",
      paragraphs: [{
        indentLevel: 0,
        runs: [
          run("Our Country Place", { caps: true }),
          run(", by Pleasant Colony. Unraced. Half-sister to "),
          win("Sky Beauty"),
          run(" "),
          grade("1"),
          run(" ($1,336,000, champion, Filly Triple Crown, dam of "),
          win("Hurricane Cat"),
          run(" "),
          grade("3"),
          run("; granddam of "),
          win("Growl"),
          run("; great-granddam of "),
          win("Quasar"),
          run(", horse of the year, champion; "),
          win("Violence"),
          run(" "),
          grade("1"),
          run(", $623,000; etc.), Silence Beauty (JPN) (dam of "),
          win("Tale of Ekati"),
          run(" "),
          grade("1"),
          run(", $1,182,992, sire; etc.), etc. Dam of "),
          win("Pleasant Home"),
          run(" (above), "),
          win("Country Hideaway"),
          run(" "),
          grade("2"),
          run(" ($762,568, dam of "),
          win("Boca Grande"),
          run(" "),
          grade("2"),
          run(", $515,570; "),
          win("Vacation"),
          run(" "),
          grade("3"),
          run("), Matlacha Pass (2 wins, dam of "),
          win("Point of Entry"),
          run(" "),
          grade("1"),
          run(", $2,494,490; etc.)."),
        ],
      }],
    },
  ];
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
    saleCompany: "Fasig-Tipton",
    sourceDate: "2023-10-23",
    officialCatalogUrl: "https://www.fasigtipton.com/catalogs/2023/1023/155.pdf",
    dateCode: "7-23",
    footerFlags: ["Breeders' Cup nominated.", "KTDF."],
    result: { status: "sold", price: 240000, currency: "USD", buyer: "Kindred Stables" },
    horseId: null,
    emphasis: "known",
    racingAs: {
      name: "Fixture Palace",
      record: { starts: 4, wins: 1, places: 1, shows: 0, earnings: 86400, currency: "USD" },
    },
    sireParagraph: fixtureSire(),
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
    dams: fixtureDams(),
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
    const page = pageFrom(body);
    if (page) return { page, example: false, missing: false, error: "" };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (!(error instanceof ApiError) || !auctionMissing(error)) {
      return { page: null, example: false, missing: false, error: error instanceof Error ? error.message : "This catalog page could not be loaded." };
    }
  }
  return { page: null, example: false, missing: true, error: "" };
}

export type CatalogMatchReason = "name" | "sire_dam" | "family" | "hip" | "title" | "consignor" | "sale";

export type CatalogSource = "stayblz" | "index" | "catalog";

export type CatalogLine = { label: string; value: string; sourceUrl: string; fetchedAt: string };

export type StayblzSource = { sourceUrl: string; fetchedAt: string; from: string; citation?: string; date?: string };

export type CatalogPageStatus = "ok" | "emphasis-unknown" | "blocked";

export type OfficialCatalogLink = { url: string; sale: string; hip: string };

export const EMPHASIS_UNKNOWN_NOTE = "Black type not verified, see official catalog.";

/** A catalog page Stayblz built from catalog words. Sales are not part of the pedigree. */
export type StayblzBuiltPage = {
  identity: "exact" | "suggested";
  note: string;
  title: string;
  header: { name: string; sex: string; color: string; foaled: string; state: string; printed?: string[]; bookTitle?: string; registration?: string; breed?: "TB" | "QH"; sire?: string; dam?: string; source: StayblzSource };
  bracket: { role: string; name: string; year?: string }[];
  sections: { id: string; label: string; text: string; lines?: { text: string; caps: boolean; kind?: "lead" | "entry" | "footer"; spans?: { text: string; bold: boolean; italic?: boolean }[]; runs?: { text: string; bold?: boolean; italic?: boolean }[] }[]; paragraphs?: { indentLevel?: number; runs?: { text: string; bold?: boolean; italic?: boolean }[] }[]; missing?: string; asOf?: string; asOfLabel?: string; dates?: string[]; source: StayblzSource }[];
  /** Dam prose from the book. Each run's bold is black type. */
  dams?: { label: string; paragraphs: { indentLevel?: number; runs?: { text: string; bold?: boolean; italic?: boolean }[] }[] }[];
  sireParagraph?: { runs?: { text: string; bold?: boolean; italic?: boolean }[] };
  profiles?: { sire?: string; dam?: string };
  sectionSources: { section: string; relative: string; sourceUrl: string }[];
  sales: { sale: string; hip: string; date: string; price: string; buyer: string; consignor: string; inFoalTo: string; sourceUrl: string; fetchedAt: string; hipId?: string }[];
  /** Hip index id for this page, when the catalog sent one. */
  hipId?: string;
  /** ok, a visible emphasis note, or blocked with the official catalog only. Missing means the classic sheet. */
  status?: CatalogPageStatus;
  emphasisKnown?: boolean;
  chargeable?: boolean;
  blockedReason?: "" | "conflict" | "undated" | "shifted-index";
  official?: OfficialCatalogLink[];
  officialCatalogUrl?: string;
};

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
  /** TB or QH when the search row named a breed. */
  breed?: "TB" | "QH";
  /** "index" is a past-sale hip that is not a Stayblz catalog page yet. */
  source: CatalogSource;
  /** Set when the only saved id is the hip index row. An empty catalogPageId must not drop the hit. */
  hipIndexId?: string;
  officialCatalogUrl?: string;
  /** exact: the catalog page is this horse. suggested: a relative's page. */
  identity?: "exact" | "suggested";
  /** Shown when the page is this foal but sold him unnamed. */
  note?: string;
  lines?: CatalogLine[];
  page?: SaleCatalogPage;
  built?: StayblzBuiltPage;
  priceCents?: number;
  currency?: string;
  cardFeeCents?: number;
  purchased?: boolean;
  /** When this page was last opened, when the recent list sent one. */
  openedAt?: string;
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
    source: "stayblz",
  },
];

function centsOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Math.round(Number(value));
  return null;
}

function reasonOf(value: unknown): CatalogMatchReason {
  const raw = str(value).toLowerCase().replace(/&/g, "and").replace(/[\s-]+/g, "_");
  if (raw === "sire_dam" || raw === "sire_and_dam" || raw === "sireanddam") return "sire_dam";
  if (raw === "family" || raw === "hip" || raw === "title" || raw === "consignor" || raw === "sale" || raw === "name") return raw;
  return "name";
}

function statusOf(value: unknown): CatalogPageStatus | undefined {
  const raw = str(value).toLowerCase();
  if (raw === "ok" || raw === "emphasis-unknown" || raw === "blocked") return raw;
  return undefined;
}

function blockedReasonOf(value: unknown): "" | "conflict" | "undated" | "shifted-index" {
  const raw = str(value);
  if (raw === "conflict" || raw === "undated" || raw === "shifted-index") return raw;
  return "";
}

function officialFrom(value: unknown): OfficialCatalogLink[] {
  if (!Array.isArray(value)) return [];
  const links: OfficialCatalogLink[] = [];
  for (const item of value) {
    const bag = record(item);
    if (!bag) continue;
    const url = safeHttp(bag.url);
    if (!url) continue;
    links.push({ url, sale: str(bag.sale), hip: str(bag.hip) });
  }
  return links;
}

function headerOf(bag: Record<string, unknown>, title: string): StayblzBuiltPage["header"] {
  const header = record(bag.header);
  const source = record(header?.source) ?? {};
  const breed = header?.breed === "QH" ? "QH" : header?.breed === "TB" ? "TB" : undefined;
  return {
    name: str(header?.name) || title,
    sex: str(header?.sex),
    color: str(header?.color),
    foaled: str(header?.foaled),
    state: str(header?.state),
    printed: Array.isArray(header?.printed) ? header.printed.map((line) => str(line)).filter(Boolean) : undefined,
    bookTitle: str(header?.bookTitle) || undefined,
    registration: str(header?.registration) || undefined,
    breed,
    sire: str(header?.sire),
    dam: str(header?.dam),
    source: {
      sourceUrl: safeHttp(source.sourceUrl ?? source.source_url) ?? "",
      fetchedAt: str(source.fetchedAt ?? source.fetched_at),
      from: str(source.from),
      citation: str(source.citation) || undefined,
      date: str(source.date) || undefined,
    },
  };
}

/** A blocked page is the note and the official catalog. Pedigree fields are dropped here. */
function blockedPage(bag: Record<string, unknown>): StayblzBuiltPage {
  const title = str(bag.title) || "Catalog page";
  return {
    identity: bag.identity === "suggested" ? "suggested" : "exact",
    note: str(bag.note),
    title,
    header: headerOf(bag, title),
    bracket: [],
    sections: [],
    sectionSources: [],
    sales: [],
    status: "blocked",
    emphasisKnown: false,
    chargeable: false,
    blockedReason: blockedReasonOf(bag.blockedReason),
    official: officialFrom(bag.official),
    officialCatalogUrl: safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url) ?? "",
    hipId: catalogRecordId(bag.hipId ?? bag.hip_id ?? bag.hipIndexId ?? bag.hip_index_id) || undefined,
  };
}

function builtFrom(value: unknown): StayblzBuiltPage | undefined {
  const bag = record(value);
  if (!bag) return undefined;
  const status = statusOf(bag.status);
  if (status === "blocked") return blockedPage(bag);
  if ((bag.identity !== "exact" && bag.identity !== "suggested") || !str(bag.title)) return undefined;
  if (!Array.isArray(bag.sections) || !Array.isArray(bag.sales)) return undefined;
  const page = bag as unknown as StayblzBuiltPage;
  if (!Array.isArray(page.bracket)) page.bracket = [];
  const header = record(bag.header);
  if (header) {
    page.header = { ...page.header, sire: str(header.sire), dam: str(header.dam) };
  }
  if (status) page.status = status;
  if (bag.emphasisKnown === true || bag.emphasisKnown === false) page.emphasisKnown = bag.emphasisKnown === true;
  page.chargeable = bag.chargeable === true;
  page.blockedReason = blockedReasonOf(bag.blockedReason);
  page.official = officialFrom(bag.official);
  const officialUrl = safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url);
  if (officialUrl) page.officialCatalogUrl = officialUrl;
  if ((status === "emphasis-unknown" || page.emphasisKnown === false) && !str(page.note)) page.note = EMPHASIS_UNKNOWN_NOTE;
  const hipId = catalogRecordId(bag.hipId ?? bag.hip_id ?? bag.hipIndexId ?? bag.hip_index_id);
  if (hipId) page.hipId = hipId;
  page.sales = catalogSalesFrom(bag, page.sales);
  return page;
}

function saleStamp(value: string): number {
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function saleRowFrom(value: unknown): StayblzBuiltPage["sales"][number] | null {
  const bag = record(value);
  if (!bag) return null;
  const sale = str(bag.sale ?? bag.saleName ?? bag.sale_name);
  const hip = str(bag.hip ?? bag.hipNo ?? bag.hip_no);
  const sourceUrl = safeHttp(bag.sourceUrl ?? bag.source_url ?? bag.officialCatalogUrl ?? bag.official_catalog_url ?? bag.catalogUrl ?? bag.catalog_url) ?? "";
  const hipId = catalogRecordId(bag.hipId ?? bag.hip_id ?? bag.hipIndexId ?? bag.hip_index_id ?? bag.id);
  if (!sale && !hip && !sourceUrl && !hipId) return null;
  return {
    sale,
    hip,
    date: str(bag.date ?? bag.saleDate ?? bag.sale_date),
    price: str(bag.price),
    buyer: str(bag.buyer),
    consignor: str(bag.consignor),
    inFoalTo: str(bag.inFoalTo ?? bag.in_foal_to),
    sourceUrl,
    fetchedAt: str(bag.fetchedAt ?? bag.fetched_at),
    hipId: hipId || undefined,
  };
}

/** Sales on this page, plus otherSales when the catalog sent that list. The opened sale stays first. */
function catalogSalesFrom(bag: Record<string, unknown>, existing: StayblzBuiltPage["sales"]): StayblzBuiltPage["sales"] {
  const rows = [
    ...(Array.isArray(bag.sales) ? bag.sales : existing),
    ...(Array.isArray(bag.otherSales) ? bag.otherSales : []),
    ...(Array.isArray(bag.other_sales) ? bag.other_sales : []),
  ];
  const sales: StayblzBuiltPage["sales"] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const sale = saleRowFrom(row);
    if (!sale) continue;
    const key = sale.hipId || `${sale.sale}|${sale.hip}|${sale.date}|${sale.sourceUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sales.push(sale);
  }
  return sales.length ? sales : existing;
}

/** Sale switcher rows, newest first. The opened page stays `built.sales[0]`. */
export function catalogSaleChoices(built: StayblzBuiltPage): StayblzBuiltPage["sales"] {
  return [...built.sales].sort((a, b) => saleStamp(b.date) - saleStamp(a.date) || a.sale.localeCompare(b.sale) || a.hip.localeCompare(b.hip));
}

export function catalogSaleLabel(sale: StayblzBuiltPage["sales"][number]): string {
  const year = /^\d{4}/.test(sale.date) ? sale.date.slice(0, 4) : "";
  const name = year && sale.sale && !sale.sale.includes(year) ? `${sale.sale} ${year}` : sale.sale;
  const hip = sale.hip && sale.hip !== "—" ? `Hip ${sale.hip}` : "";
  return [name, hip].filter(Boolean).join(" · ") || "Sale";
}

export function catalogPdfPath(hipId: string): string {
  return `/api/catalog/built/pdf?hipId=${encodeURIComponent(hipId)}`;
}

/** Official catalog PDF for one hip. A missing proxy is not a thrown catalog error. */
export async function loadBuiltCatalogPdf(hipId: string, signal?: AbortSignal): Promise<Uint8Array> {
  const response = await apiRaw(catalogPdfPath(hipId), { signal });
  return new Uint8Array(await response.arrayBuffer());
}

/** The links a reader can open when Stayblz will not print the pedigree. */
export function officialCatalogLinks(built: StayblzBuiltPage): OfficialCatalogLink[] {
  const links: OfficialCatalogLink[] = [];
  const seen = new Set<string>();
  const add = (url: string, sale = "", hip = "") => {
    const safe = safeHttp(url);
    if (!safe || seen.has(safe)) return;
    seen.add(safe);
    links.push({ url: safe, sale: sale.trim(), hip: hip.trim() });
  };
  for (const link of built.official ?? []) add(link.url, link.sale, link.hip);
  if (built.status !== "blocked") {
    for (const sale of built.sales ?? []) add(sale.sourceUrl, sale.sale, sale.hip);
  }
  add(built.officialCatalogUrl || "");
  add(built.header?.source?.sourceUrl || "");
  return links;
}

export function officialLinkLabel(link: OfficialCatalogLink): string {
  const hip = link.hip && link.hip !== "—" ? `Hip ${link.hip}` : "";
  const bits = [link.sale, hip].filter(Boolean);
  return bits.join(" · ") || "Official catalog";
}

function linesFrom(value: unknown): CatalogLine[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const lines: CatalogLine[] = [];
  for (const row of value) {
    const bag = record(row);
    if (!bag) continue;
    const label = str(bag.label);
    const text = str(bag.value);
    const sourceUrl = safeHttp(bag.sourceUrl ?? bag.source_url);
    if (!label || !text || !sourceUrl) continue;
    lines.push({ label, value: text, sourceUrl, fetchedAt: str(bag.fetchedAt ?? bag.fetched_at) });
  }
  return lines.length ? lines : undefined;
}

export function catalogHitFrom(value: unknown): CatalogSearchHit | null {
  const bag = record(value);
  if (!bag) return null;
  const sire = str(bag.sire);
  const dam = str(bag.dam);
  const pageId = catalogRecordId(bag.catalogPageId ?? bag.catalog_page_id);
  const indexId = catalogRecordId(bag.hipIndexId ?? bag.hip_index_id ?? bag.hipIndex ?? bag.indexId ?? bag.index_id);
  const otherId = catalogRecordId(bag.hipId ?? bag.hip_id ?? bag.id);
  const official = safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url) || "";
  const prov = readProvenance(bag);
  const catalogPageId = pageId || otherId;
  const source: CatalogSource = bag.source === "catalog"
    ? "catalog"
    : bag.source === "index" || (!pageId && !!indexId)
      ? "index"
      : "stayblz";
  const displayName = str(bag.displayName ?? bag.display_name ?? bag.name) || (sire && dam ? `${sire} – ${dam}` : "");
  if (!displayName || (!catalogPageId && !indexId && !official && !prov.url)) return null;
  const horseId = str(bag.horseId ?? bag.horse_id);
  const price = centsOf(bag.priceCents ?? bag.price_cents);
  const fee = centsOf(bag.cardFeeCents ?? bag.card_fee_cents);
  const saleRec = record(bag.sale);
  return {
    catalogPageId: catalogPageId || indexId || "",
    horseId: horseId || null,
    displayName,
    hip: str(bag.hip ?? bag.hipNo ?? bag.hip_no ?? prov.hip) || "—",
    sale: str(typeof bag.sale === "string" ? bag.sale : "") || str(bag.saleName ?? bag.sale_name ?? saleRec?.name) || prov.sale,
    saleDate: str(bag.saleDate ?? bag.sale_date ?? saleRec?.date) || prov.sourceDate,
    sire,
    dam,
    matchReason: reasonOf(bag.matchReason ?? bag.match_reason),
    foalingYear: str(bag.foalingYear ?? bag.foaling_year) || undefined,
    breed: breedCode(bag.breed),
    source,
    hipIndexId: indexId || undefined,
    officialCatalogUrl: official || prov.url || undefined,
    identity: bag.identity === "exact" ? "exact" : "suggested",
    note: str(bag.note) || undefined,
    lines: linesFrom(bag.lines),
    page: pageFrom(bag.page) ?? undefined,
    built: builtFrom(bag.built),
    priceCents: price ?? undefined,
    currency: str(bag.currency) || undefined,
    cardFeeCents: fee ?? undefined,
    purchased: bag.purchased === true,
    openedAt: str(bag.openedAt ?? bag.opened_at ?? bag.lastOpened ?? bag.last_opened ?? bag.viewedAt ?? bag.viewed_at ?? bag.fetchedAt ?? bag.fetched_at) || undefined,
  };
}

function isCatalogUrl(value: string): boolean {
  let text = value.trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    /* Keep the raw value when it is not percent-encoded. */
  }
  return /^https?:\/\//i.test(text.trim());
}

/** A hip or page id. An official catalog URL is not an id. */
function catalogRecordId(value: unknown): string {
  const text = str(value);
  return text && !isCatalogUrl(text) ? text : "";
}

/** Our generated page. hipIndexId, then catalogPageId. An official catalog URL is never the route. */
export function catalogHitPath(hit: CatalogSearchHit, from = "/"): string {
  const hip = hit.hipIndexId && !isCatalogUrl(hit.hipIndexId) ? hit.hipIndexId : "";
  const page = hit.catalogPageId && !isCatalogUrl(hit.catalogPageId) ? hit.catalogPageId : "";
  const id = hip || page;
  if (id) return `/auction/catalog/hip/${encodeURIComponent(id)}`;
  if (hit.built) return catalogBuiltPath({ name: hit.displayName, sire: hit.sire, dam: hit.dam, year: hit.foalingYear }, from);
  return "/auction/catalog/built";
}

export function catalogHitLine(hit: CatalogSearchHit): string {
  const year = /^\d{4}/.test(hit.saleDate) ? hit.saleDate.slice(0, 4) : "";
  const sale = year && !hit.sale.includes(year) ? `${hit.sale} ${year}` : hit.sale;
  const hip = hit.hip && hit.hip !== "—" ? `Hip ${hit.hip}` : "";
  const parents = [hit.sire, hit.dam].filter(Boolean).join(" × ");
  const foal = hit.foalingYear && /^\d{4}/.test(hit.foalingYear) ? `foaled ${hit.foalingYear.slice(0, 4)}` : "";
  const breed = hit.breed === "QH" ? "Quarter Horse" : hit.breed === "TB" ? "Thoroughbred" : "";
  return [hip, sale, parents, foal, breed].filter(Boolean).join(" · ");
}

function breedCode(value: unknown): "TB" | "QH" | undefined {
  const raw = str(value).toLowerCase().replace(/[^a-z]/g, "");
  if (raw === "qh" || raw === "quarterhorse") return "QH";
  if (raw === "tb" || raw === "thoroughbred") return "TB";
  return undefined;
}

/** Some sale lists print only one parent. The line shows what is known. */
export function catalogPedigreeLine(hit: CatalogSearchHit): string {
  if (!hit.sire) return hit.dam ? `out of ${hit.dam}` : "";
  return hit.dam ? `by ${hit.sire} – ${hit.dam}` : `by ${hit.sire}`;
}

const UNNAMED_TITLE = /^(?:dark |light )?(?:bay or brown |bay\/br\.? )?(?:filly|colt|mare|gelding|horse|ridgling)$|^(?:bay|brown|chestnut|gray|grey|black|roan|sorrel)\s+(?:filly|colt|mare|gelding)$/i;

/** Registered name when the catalog has one. A color-and-sex title becomes "Sire – Dam filly, 2022". */
export function catalogDisplayTitle(hit: CatalogSearchHit): string {
  const given = hit.displayName.trim();
  if (given && !UNNAMED_TITLE.test(given)) return given;
  const sex = (/\b(filly|colt|mare|gelding|ridgling)\b/i.exec(given)?.[1] ?? "horse").toLowerCase();
  const year = hit.foalingYear && /^\d{4}$/.test(hit.foalingYear) ? hit.foalingYear : "";
  const titled = `${[hit.sire, hit.dam].filter(Boolean).join(" – ")} ${sex}`.trim();
  return year ? `${titled}, ${year}` : titled;
}

/** A sire–dam title is not a registered name. Prefer the profile horse, else "Unnamed (sire – dam)". */
export function catalogMatchTitle(hit: CatalogSearchHit, horseName?: string): string {
  const given = hit.displayName.trim();
  const sire = hit.sire.trim();
  const dam = hit.dam.trim();
  const rest = given.toLowerCase().replace(sire.toLowerCase(), "").replace(dam.toLowerCase(), "").replace(/[^a-z0-9]+/g, "");
  const crossTitle = !!(sire && dam && given.toLowerCase().includes(sire.toLowerCase()) && given.toLowerCase().includes(dam.toLowerCase()) && rest.length <= 4);
  const unnamed = !given || UNNAMED_TITLE.test(given) || crossTitle;
  if (/^unnamed, by /i.test(given)) return horseName?.trim() || given;
  if (!unnamed) return given;
  if (horseName?.trim()) return horseName.trim();
  const cross = [sire, dam].filter(Boolean).join(" – ");
  return cross ? `Unnamed (${cross})` : given || "Unnamed";
}

export function catalogReasonLabel(reason: CatalogMatchReason): string {
  if (reason === "sire_dam") return "Sire & dam";
  if (reason === "family") return "Family";
  if (reason === "hip") return "Hip";
  if (reason === "title") return "Title";
  if (reason === "consignor") return "Consignor";
  if (reason === "sale") return "Sale";
  return "Name";
}

export type CatalogResolve = "pending" | "ready" | "miss" | "error" | "off" | "";

/** pending: still looking. miss: the lookup finished with nothing. ready: results are final. */
export function catalogResolveStatus(body: unknown): CatalogResolve {
  const bag = record(body);
  const raw = str(bag?.resolveStatus ?? bag?.resolve_status ?? record(bag?.resolve)?.status ?? record(bag?.resolve)?.state).toLowerCase();
  if (raw === "pending" || raw === "resolving" || raw === "working" || raw === "queued") return "pending";
  if (raw === "miss" || raw === "none" || raw === "empty" || raw === "not_found") return "miss";
  if (raw === "ready" || raw === "done" || raw === "complete" || raw === "ok") return "ready";
  if (raw === "off" || raw === "disabled") return "off";
  return "";
}

export type CatalogConflict = { name: string; sources: OfficialCatalogLink[] };

/** A Quarter Horse conflict uses the same `{ url, sale, hip }` links as a Thoroughbred official list. */
export function catalogConflictFrom(body: unknown): CatalogConflict | null {
  const bag = record(body);
  const conflict = record(bag?.conflict);
  if (!conflict) return null;
  const sources = officialFrom(conflict.sources ?? conflict.official);
  if (!sources.length) return null;
  return { name: str(conflict.name), sources };
}

export type CatalogSearchAnswer = {
  results: CatalogSearchHit[];
  suggestions: string[];
  resolveStatus: CatalogResolve;
  conflict: CatalogConflict | null;
};

/** GET /api/search/catalog answers { q, results, suggestions, resolveStatus, conflict? }. Older lists are still read. */
export function catalogSearchFrom(body: unknown): CatalogSearchAnswer {
  const bag = record(body);
  const nested = record(bag?.catalog);
  const list = Array.isArray(body)
    ? body
    : Array.isArray(bag?.results)
      ? bag.results
      : Array.isArray(bag?.hits)
        ? bag.hits
        : Array.isArray(bag?.matches)
          ? bag.matches
          : Array.isArray(bag?.catalog)
            ? bag.catalog
            : Array.isArray(nested?.results)
              ? nested.results
              : [];
  const suggestions = (Array.isArray(bag?.suggestions) ? bag.suggestions : [])
    .map((item) => (typeof item === "string" ? item.trim() : str(record(item)?.name ?? record(item)?.label)))
    .filter(Boolean);
  return {
    results: list.map(catalogHitFrom).filter((hit): hit is CatalogSearchHit => !!hit),
    suggestions,
    resolveStatus: catalogResolveStatus(body),
    conflict: catalogConflictFrom(body),
  };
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
  const found = await searchCatalogQuery({ q }, signal);
  return found.results;
}

export type CatalogQuery = { q?: string; name?: string; sire?: string; dam?: string; year?: string };

/** Name, sire, and dam travel as their own fields. A mashed line matches nothing useful. */
export async function searchCatalogQuery(fields: CatalogQuery, signal?: AbortSignal): Promise<CatalogSearchAnswer> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    const text = value?.trim() ?? "";
    if (text) params.set(key, text);
  }
  const phrase = [fields.name, fields.sire, fields.dam, fields.q].map((part) => part?.trim() ?? "").filter(Boolean).join(" ");
  try {
    const body = await api.get<unknown>(`/api/search/catalog?${params.toString()}`, { signal, timeoutMs: 8_000 });
    const parsed = catalogSearchFrom(body);
    if (parsed.resolveStatus === "pending" || parsed.results.length || parsed.conflict || !auctionExamplesEnabled()) return parsed;
    return { results: fixtureCatalogSearch(phrase), suggestions: parsed.suggestions, resolveStatus: parsed.resolveStatus, conflict: parsed.conflict };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (auctionExamplesEnabled() && auctionMissing(error)) return { results: fixtureCatalogSearch(phrase), suggestions: [], resolveStatus: "", conflict: null };
    const missed = error instanceof ApiError && error.status === 404;
    return { results: [], suggestions: [], resolveStatus: missed ? "miss" : "error", conflict: null };
  }
}

/** Asks again while the catalog search is still resolving. Stops on ready, miss, or the time limit. */
export async function followCatalogSearch(
  fields: CatalogQuery,
  signal: AbortSignal | undefined,
  onUpdate: (found: CatalogSearchAnswer) => void,
  deadlineMs = 12_000,
): Promise<CatalogSearchAnswer> {
  const deadline = Date.now() + deadlineMs;
  for (;;) {
    const found = await searchCatalogQuery(fields, signal);
    const stalled = found.resolveStatus === "pending" || found.resolveStatus === "error";
    const status: CatalogResolve = stalled ? (Date.now() >= deadline ? "error" : "pending") : found.resolveStatus;
    const next = { ...found, resolveStatus: status };
    onUpdate(next);
    if (next.resolveStatus !== "pending") return next;
    await waitFor(1500, signal);
  }
}

export type CatalogMatchStatus = "suggested" | "confirmed";

/** A past-sale hip matched to a horse by sire, dam, and foaling year. */
export interface CatalogSuggestion {
  id: string;
  status: CatalogMatchStatus;
  saleName: string;
  saleDate: string;
  hip: string;
  horseName: string;
  sire: string;
  dam: string;
  year: string;
  officialCatalogUrl: string;
  priceCents: number | null;
  currency: string;
  cardFeeCents: number | null;
  purchased: boolean;
  canConfirm: boolean;
}

export interface UnlockQuote {
  clientSecret: string;
  publishableKey: string;
  priceCents: number;
  currency: string;
  cardFeeCents: number;
}

export type HipPageResult =
  | { ok: true; page: SaleCatalogPage | null; built: StayblzBuiltPage | null }
  | { ok: false; pending?: boolean; withheld?: boolean; officialUrl?: string; waitMs?: number; message: string; charged: boolean };

const PENDING_STATES = new Set(["pending", "resolving", "working", "queued", "background", "building", "generating"]);

/** Milliseconds to wait before asking again, or null when this body is not a background resolve. */
export function pendingWait(body: unknown): number | null {
  const bag = record(body);
  if (!bag) return null;
  const job = record(bag.resolve) ?? record(bag.background) ?? record(bag.job);
  const status = str(bag.status ?? bag.resolveStatus ?? bag.resolve_status ?? bag.state ?? job?.status ?? job?.state).toLowerCase();
  if (!PENDING_STATES.has(status)) return null;
  const ms = num(bag.retryAfterMs ?? bag.retry_after_ms ?? job?.retryAfterMs ?? job?.retry_after_ms);
  if (ms != null && ms > 0) return Math.min(8000, Math.max(400, ms));
  const sec = num(bag.retryAfter ?? bag.retry_after ?? job?.retryAfter ?? job?.retry_after);
  if (sec != null && sec > 0) return Math.min(8000, Math.max(400, sec * 1000));
  return 1500;
}

function waitFor(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Sale company from an official catalog link, when the payload did not name one. */
export function catalogCompanyFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes("digital.fasigtipton")) return "Fasig-Tipton Digital";
    if (host.includes("fasigtipton")) return "Fasig-Tipton";
    if (host.includes("keeneland")) return "Keeneland";
    if (host.includes("obssales") || host === "www.obs.com" || host.endsWith(".obs.com")) return "OBS";
    if (host.includes("heritageplace")) return "Heritage Place";
    if (host.includes("ruidoso")) return "Ruidoso";
    return "";
  } catch {
    return "";
  }
}

export type CatalogHouse = { name: string; href: string };

export const THOROUGHBRED_HOUSES: CatalogHouse[] = [
  { name: "Fasig-Tipton", href: "https://www.fasigtipton.com/catalogs" },
  { name: "Keeneland", href: "https://www.keeneland.com/sales" },
  { name: "OBS", href: "https://obssales.com/catalogs" },
];

export const QUARTER_HORSE_HOUSES: CatalogHouse[] = [
  { name: "Heritage Place", href: "https://www.heritageplace.com/" },
  { name: "Ruidoso Select", href: "https://www.ruidosodowns.com/" },
];

/** Thoroughbred sales, or Quarter Horse sales when this horse is a Quarter Horse. */
export function catalogHousesForBreed(breed: string): CatalogHouse[] {
  return catalogBreed(breed) === "quarter_horse" ? QUARTER_HORSE_HOUSES : THOROUGHBRED_HOUSES;
}

/** One provenance line: company, sale, hip, and the date the page was taken. Missing parts are left out. */
export function catalogProvenance(input: {
  company?: string;
  sale?: string;
  hip?: string;
  sourceDate?: string;
  url?: string;
}): { line: string; url: string } | null {
  const url = safeHttp(input.url) ?? "";
  const company = (input.company ?? "").trim() || catalogCompanyFromUrl(url);
  const sale = (input.sale ?? "").trim();
  const saleShown = sale && company && sale.toLowerCase().includes(company.toLowerCase()) ? "" : sale;
  const hip = (input.hip ?? "").trim();
  const when = showDate(input.sourceDate);
  const parts = [company, saleShown, hip && hip !== "—" ? `Hip ${hip}` : "", when].filter(Boolean);
  if (!company && !saleShown && !when && !url) return null;
  return { line: parts.join(" · "), url };
}

/** A suggested match needs both parents. A hip the reader opened needs only one (some sale lists print no dam). */
function suggestionFrom(value: unknown, canConfirm: boolean, needsBoth = true): CatalogSuggestion | null {
  const bag = record(value);
  if (!bag) return null;
  if (bag.status === "rejected" || bag.match === "rejected") return null;
  const id = catalogRecordId(bag.hipIndexId ?? bag.hip_index_id) || catalogRecordId(bag.id) || catalogRecordId(bag.hipId ?? bag.hip_id);
  const sire = str(bag.sire);
  const dam = str(bag.dam);
  if (!id || (needsBoth ? !sire || !dam : !sire && !dam)) return null;
  const sale = record(bag.sale);
  return {
    id,
    status: bag.status === "confirmed" || bag.match === "confirmed" ? "confirmed" : "suggested",
    saleName: str(bag.saleName ?? bag.sale_name ?? sale?.name) || "Sale",
    saleDate: str(bag.saleDate ?? bag.sale_date ?? sale?.date),
    hip: str(bag.hip ?? bag.hipNo ?? bag.hip_no) || "—",
    horseName: str(bag.title) || str(record(bag.header)?.name),
    sire,
    dam,
    year: str(bag.year ?? bag.foalingYear ?? bag.foaling_year),
    officialCatalogUrl: safeHttp(bag.officialCatalogUrl ?? bag.official_catalog_url ?? bag.officialUrl ?? bag.official_url) ?? "",
    priceCents: centsOf(bag.priceCents ?? bag.price_cents),
    currency: (str(bag.currency) || "USD").toUpperCase(),
    cardFeeCents: centsOf(bag.cardFeeCents ?? bag.card_fee_cents),
    purchased: bag.purchased === true,
    canConfirm: bag.canConfirm === true || bag.can_confirm === true || canConfirm,
  };
}

export function suggestionsFrom(body: unknown): CatalogSuggestion[] {
  const bag = record(body);
  const list = Array.isArray(bag?.suggested) ? bag.suggested : [];
  const canConfirm = bag?.canConfirm === true || bag?.can_confirm === true;
  return list.map((item) => suggestionFrom(item, canConfirm)).filter((item): item is CatalogSuggestion => !!item);
}

/** Stayblz card fee: 3.9% of the page price plus 30¢, rounded to the nearest cent. */
export function catalogCardFeeCents(priceCents: number): number {
  return Math.round(priceCents * 0.039) + 30;
}

export function dollars(cents: number | null, currency = "USD"): string {
  if (cents == null) return "";
  const amount = cents / 100;
  const whole = Number.isInteger(amount);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    return whole ? `$${amount.toFixed(0)}` : `$${amount.toFixed(2)}`;
  }
}

/** A hip is not a match for the horse when the horse is the sire or the dam on that page. */
export function catalogNamesSelf(horseName: string, sire: string, dam: string): boolean {
  const horse = catalogNameKey(horseName);
  if (!horse) return false;
  return catalogNameKey(sire) === horse || catalogNameKey(dam) === horse;
}

function catalogNameKey(value: string): string {
  return value.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/** Catalog pages plus suggested index matches. Suggested rows are ignored when the lookup flag is off. */
export async function loadHorseCatalog(
  horseId: string,
  signal?: AbortSignal,
): Promise<{ pages: SaleCatalogPage[]; suggested: CatalogSuggestion[]; example: boolean }> {
  try {
    const body = await api.get<unknown>(`/api/horses/${encodeURIComponent(horseId)}/catalog-pages`, { signal });
    const pages = newest(pagesFrom(body));
    const suggested = suggestionsFrom(body);
    if (pages.length || suggested.length) return { pages, suggested, example: false };
    if (auctionExamplesEnabled()) return { pages: [fixtureCatalogPage()], suggested: [], example: true };
    return { pages: [], suggested: [], example: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (auctionExamplesEnabled() && auctionMissing(error)) return { pages: [fixtureCatalogPage()], suggested: [], example: true };
    return { pages: [], suggested: [], example: false };
  }
}

export async function loadCatalogHip(id: string, signal?: AbortSignal): Promise<CatalogSuggestion | null> {
  if (!id || isCatalogUrl(id)) return null;
  const body = await api.get<unknown>(`/api/catalog-hips/${encodeURIComponent(id)}`, { signal });
  const bag = record(body);
  return suggestionFrom(record(bag?.hip) ?? record(bag?.preview) ?? body, false, false);
}

export async function confirmCatalogHip(id: string, accept: boolean): Promise<void> {
  await api.post(`/api/catalog-hips/${encodeURIComponent(id)}/confirm`, { accept });
}

export function unlockQuoteFrom(body: unknown): UnlockQuote | null {
  const bag = record(body);
  if (!bag) return null;
  const priceCents = centsOf(bag.priceCents ?? bag.price_cents);
  const cardFeeCents = centsOf(bag.cardFeeCents ?? bag.card_fee_cents);
  if (priceCents == null || cardFeeCents == null) return null;
  return {
    clientSecret: str(bag.clientSecret ?? bag.client_secret),
    publishableKey: str(bag.publishableKey ?? bag.publishable_key),
    priceCents,
    currency: (str(bag.currency) || "USD").toUpperCase(),
    cardFeeCents,
  };
}

export async function unlockCatalogHip(id: string): Promise<UnlockQuote> {
  const body = await api.post<unknown>(`/api/catalog-hips/${encodeURIComponent(id)}/unlock`, {});
  const quote = unlockQuoteFrom(body);
  if (!quote) throw new Error("Stayblz could not start this unlock.");
  return quote;
}

/** Optional pause while a test-mode payment authorizes. A missing route is not an error. */
export async function settleCatalogHip(id: string): Promise<void> {
  try {
    await api.post(`/api/catalog-hips/${encodeURIComponent(id)}/settle`, {});
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return;
    throw error;
  }
}

/** Fetches our generated page for one hip or catalog page id. A building payload is polled, not replaced with the auction-house site. */
export async function fetchCatalogHipPage(id: string, signal?: AbortSignal): Promise<HipPageResult> {
  try {
    if (!id || isCatalogUrl(id)) return { ok: false, message: "This catalog page didn't open.", charged: false };
    const body = await api.get<unknown>(`/api/catalog-hips/${encodeURIComponent(id)}/page`, { signal, timeoutMs: 40_000 });
    const bag = record(body);
    const state = str(bag?.state).toLowerCase();
    if (state === "unavailable") {
      const warnings = Array.isArray(bag?.warnings) ? bag.warnings.map((item) => str(item)).filter(Boolean).join(" ") : "";
      return {
        ok: false,
        withheld: true,
        officialUrl: safeHttp(bag?.officialUrl ?? bag?.officialCatalogUrl ?? bag?.official_url) ?? "",
        message: warnings || "This catalog page can't be shown accurately.",
        charged: bag?.charged === true,
      };
    }
    const blackTypeNote = str(bag?.blackTypeNote ?? bag?.black_type_note);
    const pageBag = record(bag?.page);
    // A blocked page is official links only. Check it before builtFrom or pageFrom, which would draw a pedigree.
    if (statusOf(pageBag?.status) === "blocked" || statusOf(bag?.status) === "blocked") {
      const source = pageBag && statusOf(pageBag.status) === "blocked" ? pageBag : (bag ?? {});
      let blocked = blockedPage(source);
      if (blackTypeNote && !blocked.note.includes(blackTypeNote)) {
        blocked = { ...blocked, note: [blocked.note, blackTypeNote].filter(Boolean).join(" ") };
      }
      return { ok: true, page: null, built: blocked };
    }
    let built = builtFrom(bag?.built) ?? builtFrom(pageBag) ?? builtFrom(bag?.identity === "exact" || bag?.identity === "suggested" ? body : undefined);
    if (built && blackTypeNote && !built.note.includes(blackTypeNote)) {
      built = { ...built, note: [built.note, blackTypeNote].filter(Boolean).join(" ") };
    }
    if (built?.status === "blocked") return { ok: true, page: null, built: blockedPage(pageBag ?? bag ?? {}) };
    if (built) return { ok: true, page: null, built };
    const page = pageFrom(body);
    if (page) return { ok: true, page, built: null };
    const wait = pendingWait(body);
    if (wait != null) return { ok: false, pending: true, waitMs: wait, message: "", charged: false };
    const warnings = Array.isArray(bag?.warnings) ? bag.warnings.map((item) => str(item)).filter(Boolean).join(" ") : "";
    return { ok: false, message: warnings || "We couldn't open this catalog page.", charged: bag?.charged === true };
  } catch (error) {
    if (signal?.aborted) throw error;
    const timedOut = error instanceof ApiError && error.code === "timeout";
    return {
      ok: false,
      message: timedOut ? "This catalog page is taking too long to open." : error instanceof Error && error.message ? error.message : "We couldn't open this catalog page.",
      charged: error instanceof ApiError && error.details.charged === true,
    };
  }
}

/** Asks again while the server says the page is still being resolved. Stops at the deadline. */
export async function openCatalogHipPage(id: string, signal?: AbortSignal, deadlineMs = 15_000): Promise<HipPageResult> {
  const deadline = Date.now() + deadlineMs;
  for (;;) {
    const result = await fetchCatalogHipPage(id, signal);
    if (result.ok || !result.pending) return result;
    if (Date.now() >= deadline) {
      return { ok: false, pending: true, waitMs: result.waitMs, message: "", charged: false };
    }
    await waitFor(result.waitMs ?? 1500, signal);
  }
}

export type CatalogChoice = {
  name: string;
  sire: string;
  dam: string;
  /** Foal year from `foalYear`. Empty when the catalog sent null. */
  foalYear: string;
  breed: "TB" | "QH";
  hipId: string;
  saleDate?: string;
};

type CatalogHorseBits = {
  name: string;
  sire: string;
  dam: string;
  year: string;
  breed: "" | "TB" | "QH";
};

function horseBits(input: { name?: string; displayName?: string; sire?: string; dam?: string; foalYear?: string; foalingYear?: string; breed?: string }): CatalogHorseBits {
  const year = (input.foalYear || input.foalingYear || "").trim();
  return {
    name: catalogNameKey(input.name || input.displayName || ""),
    sire: catalogNameKey(input.sire || ""),
    dam: catalogNameKey(input.dam || ""),
    year: /^\d{4}/.test(year) ? year.slice(0, 4) : "",
    breed: input.breed === "QH" ? "QH" : input.breed === "TB" ? "TB" : "",
  };
}

/** Same registered name, and no conflicting sire, dam, foal year, or breed. */
export function sameCatalogHorse(
  left: { name?: string; displayName?: string; sire?: string; dam?: string; foalYear?: string; foalingYear?: string; breed?: string },
  right: { name?: string; displayName?: string; sire?: string; dam?: string; foalYear?: string; foalingYear?: string; breed?: string },
): boolean {
  const a = horseBits(left);
  const b = horseBits(right);
  if (!a.name || a.name !== b.name) return false;
  if (a.breed && b.breed && a.breed !== b.breed) return false;
  if (a.sire && b.sire && a.sire !== b.sire) return false;
  if (a.dam && b.dam && a.dam !== b.dam) return false;
  if (a.year && b.year && a.year !== b.year) return false;
  return true;
}

function newestFirst<T extends { saleDate?: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => saleStamp(b.saleDate || "") - saleStamp(a.saleDate || ""));
}

/** Hits grouped by horse. Each group is newest sale first. */
export function catalogHitsByHorse(hits: CatalogSearchHit[]): CatalogSearchHit[][] {
  const groups: CatalogSearchHit[][] = [];
  for (const hit of hits) {
    const group = groups.find((rows) => sameCatalogHorse(rows[0], hit));
    if (group) group.push(hit);
    else groups.push([hit]);
  }
  return groups.map((rows) => newestFirst(rows));
}

export function newestCatalogHit(hits: CatalogSearchHit[]): CatalogSearchHit | null {
  return newestFirst(hits)[0] ?? null;
}

export function sameCatalogChoices(choices: CatalogChoice[]): boolean {
  if (choices.length < 2) return choices.length === 1;
  return choices.every((choice) => sameCatalogHorse(choices[0], choice));
}

export function newestCatalogChoice(choices: CatalogChoice[]): CatalogChoice | null {
  return newestFirst(choices)[0] ?? null;
}

/** Opens the built catalog for one search hit. A hip id stays on the address so the original PDF can load. */
export function catalogBuiltHitPath(hit: CatalogSearchHit, from = "/auction/catalog/built"): string {
  const query = new URLSearchParams();
  if (hit.displayName) query.set("name", hit.displayName);
  const indexId = hit.hipIndexId && !isCatalogUrl(hit.hipIndexId) ? hit.hipIndexId : "";
  const pageId = hit.catalogPageId && !isCatalogUrl(hit.catalogPageId) ? hit.catalogPageId : "";
  const hipId = indexId || pageId;
  if (hipId) query.set("hipId", hipId);
  else {
    if (hit.sire) query.set("sire", hit.sire);
    if (hit.dam) query.set("dam", hit.dam);
    if (hit.foalingYear) query.set("year", hit.foalingYear);
  }
  if (from) query.set("from", from);
  return `/auction/catalog/built?${query}`;
}

const CHOICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function catalogChoicesFrom(body: unknown): CatalogChoice[] {
  const bag = record(body);
  const list = Array.isArray(bag?.choose) ? bag.choose : [];
  const choices: CatalogChoice[] = [];
  for (const item of list) {
    const row = record(item);
    if (!row) continue;
    const name = str(row.name);
    const hipId = str(row.hipId);
    const sire = str(row.sire);
    const dam = str(row.dam);
    if (!name || !hipId) continue;
    const year = row.foalYear == null ? "" : str(row.foalYear);
    const saleDate = str(row.saleDate ?? row.sale_date);
    choices.push({
      name,
      sire,
      dam,
      foalYear: /^\d{4}/.test(year) ? year.slice(0, 4) : "",
      breed: breedCode(row.breed) ?? "TB",
      hipId,
      saleDate: saleDate || undefined,
    });
  }
  return choices;
}

/** Search rows become chooser cards. A missing breed stays Thoroughbred, which is what a catalog row is unless it says Quarter Horse. */
export function choicesFromHits(hits: CatalogSearchHit[]): CatalogChoice[] {
  const choices: CatalogChoice[] = [];
  for (const hit of hits) {
    const indexId = hit.hipIndexId && !isCatalogUrl(hit.hipIndexId) ? hit.hipIndexId : "";
    const pageId = hit.catalogPageId && !isCatalogUrl(hit.catalogPageId) ? hit.catalogPageId : "";
    const hipId = indexId || pageId;
    if (!hit.displayName || !hipId) continue;
    const year = hit.foalingYear && /^\d{4}/.test(hit.foalingYear) ? hit.foalingYear.slice(0, 4) : "";
    choices.push({
      name: hit.displayName,
      sire: hit.sire,
      dam: hit.dam,
      foalYear: year,
      breed: hit.breed === "QH" ? "QH" : "TB",
      hipId,
      saleDate: hit.saleDate || undefined,
    });
  }
  return choices;
}

/** Opens one horse on the built catalog. A hip id, or sire, dam, and year. */
export function catalogChoicePath(choice: CatalogChoice, from = "/auction/catalog/built"): string {
  const query = new URLSearchParams();
  if (choice.name) query.set("name", choice.name);
  if (CHOICE_ID.test(choice.hipId)) query.set("hipId", choice.hipId);
  else {
    if (choice.sire) query.set("sire", choice.sire);
    if (choice.dam) query.set("dam", choice.dam);
    if (choice.foalYear) query.set("year", choice.foalYear);
  }
  if (from) query.set("from", from);
  return `/auction/catalog/built?${query}`;
}

/** A Quarter Horse conflict is the same official links as a blocked Thoroughbred page, and no pedigree. */
function conflictBuilt(body: unknown): StayblzBuiltPage | undefined {
  const conflict = catalogConflictFrom(body);
  if (!conflict) return undefined;
  return blockedPage({
    title: conflict.name || "Catalog page",
    status: "blocked",
    blockedReason: "conflict",
    note: "Two catalogs disagree on this page. See the official catalog.",
    official: conflict.sources,
  });
}

export async function loadBuiltCatalog(query: URLSearchParams, signal?: AbortSignal): Promise<{ built: StayblzBuiltPage | null; missing: boolean; error: string; choose: CatalogChoice[] }> {
  const deadline = Date.now() + 15_000;
  const params = new URLSearchParams(query);
  for (;;) {
    let body: unknown;
    try {
      body = await api.get<unknown>(`/api/catalog/built?${params}`, { signal, timeoutMs: 12_000 });
    } catch (error) {
      if (signal?.aborted) throw error;
      const timedOut = error instanceof ApiError && error.code === "timeout";
      return {
        built: null,
        missing: false,
        error: timedOut ? "This catalog page is taking too long to open." : error instanceof Error && error.message ? error.message : "This catalog page could not be loaded.",
        choose: [],
      };
    }
    const choose = catalogChoicesFrom(body);
    if (choose.length > 1 && sameCatalogChoices(choose) && !params.get("hipId")) {
      const newest = newestCatalogChoice(choose);
      if (newest?.hipId) {
        params.set("hipId", newest.hipId);
        continue;
      }
    }
    if (choose.length > 1) return { built: null, missing: false, error: "", choose };
    const conflict = conflictBuilt(body);
    if (conflict) return { built: conflict, missing: false, error: "", choose: [] };
    const bag = record(body);
    const inner = record(bag?.built);
    const built = builtFrom(inner ?? body);
    if (built) {
      built.sales = catalogSalesFrom({
        sales: built.sales,
        otherSales: inner?.otherSales ?? inner?.other_sales ?? bag?.otherSales ?? bag?.other_sales,
      }, built.sales);
      const hipId = catalogRecordId(params.get("hipId") || inner?.hipId || inner?.hip_id || bag?.hipId || bag?.hip_id || built.hipId);
      if (hipId) built.hipId = hipId;
      return { built, missing: false, error: "", choose: [] };
    }
    const wait = pendingWait(body);
    if (wait != null && Date.now() + wait < deadline) {
      await waitFor(wait, signal);
      continue;
    }
    if (wait != null) return { built: null, missing: false, error: "This catalog page is taking too long to open.", choose: [] };
    return { built: null, missing: true, error: "", choose: [] };
  }
}

/**
 * Recent catalog pages for the signed-in member.
 * Only rows the server returns. A missing route, an error, or an empty list stays empty.
 * Sample catalog pages are never filled in, including on a preview build.
 */
export async function loadRecentCatalogs(signal?: AbortSignal): Promise<{ hits: CatalogSearchHit[]; unavailable: boolean }> {
  try {
    const body = await api.get<unknown>("/api/catalog/recent", { signal, timeoutMs: 12_000, background: true });
    const bag = record(body);
    const list = Array.isArray(body)
      ? body
      : Array.isArray(bag?.recent)
        ? bag.recent
        : Array.isArray(bag?.pages)
          ? bag.pages
          : Array.isArray(bag?.results)
            ? bag.results
            : [];
    const hits = list.map(catalogHitFrom).filter((hit): hit is CatalogSearchHit => !!hit);
    const stamp = (hit: CatalogSearchHit) => {
      const time = Date.parse(hit.openedAt || hit.saleDate || "");
      return Number.isNaN(time) ? 0 : time;
    };
    hits.sort((a, b) => stamp(b) - stamp(a) || a.displayName.localeCompare(b.displayName) || a.hip.localeCompare(b.hip));
    return { hits, unavailable: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { hits: [], unavailable: error instanceof ApiError && error.status === 404 };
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
