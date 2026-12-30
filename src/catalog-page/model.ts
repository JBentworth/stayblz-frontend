/** Saved Thoroughbred sales-catalog pedigree page from GET/POST /api/horses/:id/catalog-page. */

import type { StayblzBuiltPage } from "../components/auction/saleCatalog";

export type CatalogAncestor = {
  name: string;
  year: string;
  sex: string;
  color: string;
};

export type CatalogPedigree = {
  sire: CatalogAncestor;
  dam: CatalogAncestor;
  ss: CatalogAncestor;
  sd: CatalogAncestor;
  ds: CatalogAncestor;
  dd: CatalogAncestor;
  sss: CatalogAncestor;
  ssd: CatalogAncestor;
  sds: CatalogAncestor;
  sdd: CatalogAncestor;
  dss: CatalogAncestor;
  dsd: CatalogAncestor;
  dds: CatalogAncestor;
  ddd: CatalogAncestor;
};

export type CatalogRaceRecord = {
  starts: number | null;
  wins: number | null;
  seconds: number | null;
  thirds: number | null;
  earnings: string;
};

export type CatalogProduce = {
  name: string;
  year: string;
  sex: string;
  sire: string;
  record: string;
  earnings: string;
  note: string;
};

export type CatalogSale = {
  sale: string;
  hip: string;
  date: string;
  price: string;
  rna: boolean;
  buyer: string;
  consignor: string;
  status: string;
};

export type HorseCatalogPage = {
  horseId: string;
  name: string;
  foalingYear: string;
  color: string;
  sex: string;
  bred: string;
  breeder: string;
  owner: string;
  generatedAt: string;
  officialPdfUrl: string;
  pedigree: CatalogPedigree;
  raceRecord: CatalogRaceRecord | null;
  sireSummary: string;
  firstDamName: string;
  produce: CatalogProduce[];
  sales: CatalogSale[];
  /** Printed-book page for StayblzCatalogSheet. Null only when the payload has no horse facts. */
  built: StayblzBuiltPage | null;
};

export type HorseCatalogLookup = {
  exists: boolean;
  page: HorseCatalogPage | null;
};

const EMPTY_ANCESTOR: CatalogAncestor = { name: "", year: "", sex: "", color: "" };

export function emptyPedigree(): CatalogPedigree {
  return {
    sire: { ...EMPTY_ANCESTOR },
    dam: { ...EMPTY_ANCESTOR },
    ss: { ...EMPTY_ANCESTOR },
    sd: { ...EMPTY_ANCESTOR },
    ds: { ...EMPTY_ANCESTOR },
    dd: { ...EMPTY_ANCESTOR },
    sss: { ...EMPTY_ANCESTOR },
    ssd: { ...EMPTY_ANCESTOR },
    sds: { ...EMPTY_ANCESTOR },
    sdd: { ...EMPTY_ANCESTOR },
    dss: { ...EMPTY_ANCESTOR },
    dsd: { ...EMPTY_ANCESTOR },
    dds: { ...EMPTY_ANCESTOR },
    ddd: { ...EMPTY_ANCESTOR },
  };
}

export function pedigreeHasNames(pedigree: CatalogPedigree): boolean {
  return Object.values(pedigree).some((horse) => horse.name);
}

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.trim();
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const next = text(value);
    if (next) return next;
  }
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.replace(/[$,]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function moneyLabel(value: unknown, cents = false): string {
  if (typeof value === "string" && value.trim() && /[$A-Za-z]/.test(value)) return value.trim();
  const amount = num(value);
  if (amount == null) return "";
  const dollars = cents ? amount / 100 : amount;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: Number.isInteger(dollars) ? 0 : 2 }).format(dollars);
}

function safeHttp(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  try {
    const url = new URL(raw, "https://stayblz-app.com");
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    /* Ignore a value that is not a URL. */
  }
  return "";
}

function ancestor(value: unknown): CatalogAncestor {
  if (typeof value === "string") return { name: value.trim(), year: "", sex: "", color: "" };
  const row = rec(value);
  if (!row) return { ...EMPTY_ANCESTOR };
  return {
    name: firstText(row.name, row.horseName, row.horse),
    year: firstText(row.year, row.foalingYear, row.foaledYear, row.foaled, row.yob),
    sex: firstText(row.sex, row.sexLabel),
    color: firstText(row.color, row.colour),
  };
}

function nested(root: Record<string, unknown> | null, ...keys: string[]): unknown {
  let current: unknown = root;
  for (const key of keys) {
    const row = rec(current);
    if (!row) return undefined;
    current = row[key];
  }
  return current;
}

function parsePedigree(source: Record<string, unknown>): CatalogPedigree {
  const ped = rec(source.pedigree) ?? rec(source.tree) ?? source;
  const sireNode = rec(ped.sire) ?? rec(source.sire);
  const damNode = rec(ped.dam) ?? rec(source.dam);
  const pick = (...candidates: unknown[]) => {
    for (const candidate of candidates) {
      const horse = ancestor(candidate);
      if (horse.name) return horse;
    }
    return { ...EMPTY_ANCESTOR };
  };
  return {
    sire: pick(ped.sire, source.sire, source.sireName),
    dam: pick(ped.dam, source.dam, source.damName),
    ss: pick(ped.ss, ped.sireSire, ped.grandsire, source.sireSire, nested(sireNode, "sire"), nested(rec(ped.generations), "ss")),
    sd: pick(ped.sd, ped.sireDam, source.sireDam, nested(sireNode, "dam"), nested(rec(ped.generations), "sd")),
    ds: pick(ped.ds, ped.damSire, ped.broodmareSire, source.damSire, nested(damNode, "sire"), nested(rec(ped.generations), "ds")),
    dd: pick(ped.dd, ped.damDam, source.damDam, nested(damNode, "dam"), nested(rec(ped.generations), "dd")),
    sss: pick(ped.sss, ped.sireSireSire, nested(sireNode, "sire", "sire"), nested(rec(ped.ss), "sire"), nested(rec(ped.generations), "sss")),
    ssd: pick(ped.ssd, ped.sireSireDam, nested(sireNode, "sire", "dam"), nested(rec(ped.ss), "dam"), nested(rec(ped.generations), "ssd")),
    sds: pick(ped.sds, ped.sireDamSire, nested(sireNode, "dam", "sire"), nested(rec(ped.sd), "sire"), nested(rec(ped.generations), "sds")),
    sdd: pick(ped.sdd, ped.sireDamDam, nested(sireNode, "dam", "dam"), nested(rec(ped.sd), "dam"), nested(rec(ped.generations), "sdd")),
    dss: pick(ped.dss, ped.damSireSire, nested(damNode, "sire", "sire"), nested(rec(ped.ds), "sire"), nested(rec(ped.generations), "dss")),
    dsd: pick(ped.dsd, ped.damSireDam, nested(damNode, "sire", "dam"), nested(rec(ped.ds), "dam"), nested(rec(ped.generations), "dsd")),
    dds: pick(ped.dds, ped.damDamSire, nested(damNode, "dam", "sire"), nested(rec(ped.dd), "sire"), nested(rec(ped.generations), "dds")),
    ddd: pick(ped.ddd, ped.damDamDam, nested(damNode, "dam", "dam"), nested(rec(ped.dd), "dam"), nested(rec(ped.generations), "ddd")),
  };
}

function parseRaceRecord(source: Record<string, unknown>): CatalogRaceRecord | null {
  const row = rec(source.raceRecord) ?? rec(source.record) ?? rec(source.race) ?? rec(source.stats);
  if (!row) return null;
  const starts = num(row.starts ?? row.startsCount);
  const wins = num(row.wins);
  const seconds = num(row.seconds ?? row.places ?? row.secondsCount ?? row["2nds"]);
  const thirds = num(row.thirds ?? row.shows ?? row.thirdsCount ?? row["3rds"]);
  const earnings =
    moneyLabel(row.earningsCents, true) ||
    moneyLabel(row.earningsUsd) ||
    moneyLabel(row.earnings) ||
    moneyLabel(row.earningsAmount);
  if (starts == null && wins == null && seconds == null && thirds == null && !earnings) return null;
  return { starts, wins, seconds, thirds, earnings };
}

function parseSireSummary(source: Record<string, unknown>): string {
  const family = rec(source.catalogFamily);
  const stallion = rec(source.stallion);
  const raw = source.sireSummary ?? source.sireNote ?? source.sireParagraph ?? family?.sireSummary;
  if (typeof raw === "string") return raw.trim();
  const row = rec(raw) ?? stallion ?? rec(source.sire);
  if (!row) return "";
  return firstText(row.summary, row.text, row.note, row.paragraph, row.record);
}

function produceRow(value: unknown): CatalogProduce | null {
  if (typeof value === "string" && value.trim()) {
    return { name: value.trim(), year: "", sex: "", sire: "", record: "", earnings: "", note: "" };
  }
  const row = rec(value);
  if (!row) return null;
  const name = firstText(row.name, row.horseName, row.horse);
  if (!name) return null;
  const starts = num(row.starts);
  const wins = num(row.wins);
  const record =
    firstText(row.record, row.raceRecord) ||
    (starts != null || wins != null ? `${starts ?? "—"} starts, ${wins ?? "—"} wins` : "");
  return {
    name,
    year: firstText(row.year, row.foalingYear, row.foaledYear, row.foaled),
    sex: firstText(row.sex, row.sexLabel),
    sire: firstText(row.sire, row.sireName),
    record,
    earnings: moneyLabel(row.earningsCents, true) || moneyLabel(row.earningsUsd) || moneyLabel(row.earnings) || firstText(row.earningsLabel),
    note: firstText(row.note, row.detail, row.blackType),
  };
}

function parseProduce(source: Record<string, unknown>): { firstDamName: string; produce: CatalogProduce[] } {
  const dam = rec(source.firstDam) ?? rec(source.damProduce) ?? rec(source.firstDamProduce) ?? rec(source.produce);
  const family = rec(source.catalogFamily);
  const list = Array.isArray(source.produce) && source.produce.length
    ? source.produce
    : Array.isArray(source.siblings) && source.siblings.length
      ? source.siblings
      : Array.isArray(family?.damProduce)
        ? family!.damProduce
        : Array.isArray(dam?.produce)
          ? dam!.produce
          : Array.isArray(dam?.foals)
            ? dam!.foals
            : Array.isArray(dam?.siblings)
              ? dam!.siblings
              : Array.isArray(source.produce)
                ? source.produce
                : [];
  return {
    firstDamName: firstText(dam?.name, dam?.dam, source.dam, rec(source.pedigree)?.dam, source.firstDamName),
    produce: list.map(produceRow).filter((row): row is CatalogProduce => !!row),
  };
}

function saleRow(value: unknown): CatalogSale | null {
  const row = rec(value);
  if (!row) return null;
  const sale = firstText(row.sale, row.saleName, row.auction, row.house);
  const hip = firstText(row.hip, row.hipNumber, row.hipNo);
  const price =
    moneyLabel(row.priceCents, true) ||
    moneyLabel(row.priceUsd) ||
    moneyLabel(row.price) ||
    firstText(row.priceLabel, row.result);
  const rna = row.rna === true || row.RNA === true || /^rna$/i.test(text(row.status)) || /^rna$/i.test(price);
  const status = firstText(row.status, row.result, rna ? "RNA" : "");
  if (!sale && !hip && !price && !status) return null;
  return {
    sale,
    hip,
    date: firstText(row.date, row.saleDate, row.soldAt),
    price: rna && !price ? "RNA" : price,
    rna,
    buyer: firstText(row.buyer, row.buyerName, row.purchaser),
    consignor: firstText(row.consignor, row.consignorName),
    status,
  };
}

function parseSales(source: Record<string, unknown>): CatalogSale[] {
  const list = Array.isArray(source.sales)
    ? source.sales
    : Array.isArray(source.salesHistory)
      ? source.salesHistory
      : Array.isArray(source.auctionHistory)
        ? source.auctionHistory
        : Array.isArray(source.history)
          ? source.history
          : [];
  return list.map(saleRow).filter((row): row is CatalogSale => !!row);
}

function pageSource(body: unknown): Record<string, unknown> | null {
  const root = rec(body);
  if (!root) return null;
  const page = rec(root.page) ?? rec(root.catalogPage) ?? rec(root.catalog) ?? rec(root.data) ?? root;
  const data = rec(page.catalogData) ?? rec(page.catalog_data);
  if (!data) return page;
  return {
    ...data,
    horseId: firstText(data.horseId, page.horseKey, page.horseId, root.horseId),
    horseName: firstText(data.horseName, page.horseName, data.name),
    name: firstText(data.name, data.horseName, page.horseName),
    officialPdfUrl: data.officialPdfUrl ?? page.officialPdfUrl ?? root.officialPdfUrl,
    generatedAt: firstText(data.generatedAt, page.generatedAt, page.updatedAt),
  };
}

function looksLikePage(source: Record<string, unknown>): boolean {
  return !!(
    firstText(source.name, source.horseName, nested(rec(source.horse), "name")) ||
    source.pedigree ||
    source.raceRecord ||
    source.sireSummary ||
    source.firstDam ||
    source.sales ||
    source.salesHistory ||
    source.generatedAt ||
    asBuiltPage(source.built) ||
    asBuiltPage(source)
  );
}

function asBuiltPage(value: unknown): StayblzBuiltPage | undefined {
  const bag = rec(value);
  if (!bag) return undefined;
  if (bag.status === "blocked" && firstText(bag.title)) return bag as unknown as StayblzBuiltPage;
  if ((bag.identity !== "exact" && bag.identity !== "suggested") || !firstText(bag.title)) return undefined;
  if (!Array.isArray(bag.sections) || !Array.isArray(bag.sales)) return undefined;
  return bag as unknown as StayblzBuiltPage;
}

function familyText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const row = rec(value);
  if (!row) return "";
  return firstText(row.text, row.summary, row.paragraph, row.note, row.record);
}

function bookSection(id: string, label: string, text: string, kind: "lead" | "entry" | "footer" = "lead"): StayblzBuiltPage["sections"][number] | null {
  const line = text.trim();
  if (!line) return null;
  return {
    id,
    label,
    text: line,
    lines: [{ text: line, caps: false, kind, spans: [{ text: line, bold: false }] }],
    source: { sourceUrl: "", fetchedAt: "", from: "Stayblz" },
  };
}

function saleBits(source: Record<string, unknown>): StayblzBuiltPage["sales"] {
  const list = Array.isArray(source.sales) ? source.sales : [];
  return list.flatMap((item) => {
    const row = rec(item);
    if (!row) return [];
    const sale = firstText(row.sale, row.saleName, row.auction, row.house);
    const hip = firstText(row.hip, row.hipNumber, row.hipNo);
    const consignor = firstText(row.consignor, row.consignorName);
    if (!sale && !hip && !consignor) return [];
    return [{
      sale,
      hip,
      date: firstText(row.date, row.saleDate, row.soldAt),
      price: firstText(row.price, row.priceLabel, row.result),
      buyer: firstText(row.buyer, row.buyerName, row.purchaser),
      consignor,
      inFoalTo: firstText(row.inFoalTo, row.coveringSire),
      sourceUrl: safeHttp(row.sourceUrl ?? row.officialPdfUrl ?? row.source_pdf_url),
      fetchedAt: firstText(row.fetchedAt),
    }];
  });
}

/** Use a printed-book page when the payload has one. Otherwise keep only names and text already on file. */
export function builtPageFromCatalog(source: Record<string, unknown>, page: Omit<HorseCatalogPage, "built">): StayblzBuiltPage {
  const existing = asBuiltPage(source.built) ?? asBuiltPage(source.catalogBuilt) ?? asBuiltPage(source);
  if (existing) return existing;
  const family = rec(source.catalogFamily);
  const roles = ["sire", "dam", "ss", "sd", "ds", "dd", "sss", "ssd", "sds", "sdd", "dss", "dsd", "dds", "ddd"] as const;
  const bracket = roles.flatMap((role) => {
    const horse = page.pedigree[role];
    return horse.name ? [{ role, name: horse.name, year: horse.year || undefined }] : [];
  });
  const sections = [
    bookSection("sire", "Sire", familyText(source.sireSummary) || familyText(family?.sireSummary) || page.sireSummary),
    bookSection("race", "Race record", typeof source.raceRecord === "string" ? source.raceRecord : familyText(source.raceRecordText)),
    bookSection("dam-1", "1st dam", familyText(family?.damProduce) || familyText(source.firstDamText)),
    bookSection("produce", "Produce record", familyText(source.produceRecord)),
    bookSection("footer", "Eligibility", familyText(source.footer) || familyText(source.eligibility), "footer"),
  ].filter((section): section is StayblzBuiltPage["sections"][number] => !!section);
  const printed = Array.isArray(source.printed) ? source.printed.map((line) => firstText(line)).filter(Boolean) : undefined;
  return {
    identity: "exact",
    note: "",
    title: page.name || "Catalog page",
    header: {
      name: page.name,
      sex: page.sex,
      color: page.color,
      foaled: page.foalingYear,
      state: page.bred,
      printed,
      bookTitle: firstText(source.bookTitle) || undefined,
      registration: firstText(source.registration) || undefined,
      breed: firstText(source.breed).toLowerCase().includes("quarter") ? "QH" : firstText(source.breed) ? "TB" : undefined,
      sire: page.pedigree.sire.name,
      dam: page.pedigree.dam.name,
      source: { sourceUrl: page.officialPdfUrl, fetchedAt: page.generatedAt, from: "Stayblz" },
    },
    bracket,
    sections,
    sectionSources: [],
    sales: saleBits(source),
  };
}

export function parseHorseCatalogPage(horseId: string, body: unknown): HorseCatalogPage | null {
  const source = pageSource(body);
  if (!source || !looksLikePage(source)) return null;
  const horse = rec(source.horse) ?? source;
  const produce = parseProduce(source);
  const pedigree = parsePedigree(source);
  if (!produce.firstDamName) produce.firstDamName = pedigree.dam.name;
  const builtHint = asBuiltPage(source.built) ?? asBuiltPage(source);
  const page = {
    horseId: firstText(source.horseId, horse.id, horseId),
    name: firstText(horse.name, source.horseName, source.name, builtHint?.header.name, builtHint?.title),
    foalingYear: firstText(horse.foalingYear, horse.foaledYear, horse.year, horse.foaled, source.foalingYear, source.foaledYear, builtHint?.header.foaled),
    color: firstText(horse.color, horse.colour, source.color, builtHint?.header.color),
    sex: firstText(horse.sex, horse.sexLabel, source.sex, builtHint?.header.sex),
    bred: firstText(horse.bred, horse.stateBred, horse.foalingState, horse.countryBred, horse.country, source.bred, source.stateBred, source.country),
    breeder: firstText(horse.breeder, source.breeder),
    owner: firstText(horse.owner, horse.ownerName, rec(horse.owner)?.name, source.owner),
    generatedAt: firstText(source.generatedAt, source.generated_at, source.savedAt, source.updatedAt, source.asOf),
    officialPdfUrl: safeHttp(source.officialPdfUrl ?? source.officialCatalogUrl ?? source.pdfUrl ?? horse.officialPdfUrl ?? builtHint?.officialCatalogUrl ?? builtHint?.header.source.sourceUrl),
    pedigree,
    raceRecord: parseRaceRecord(source),
    sireSummary: parseSireSummary(source),
    firstDamName: produce.firstDamName,
    produce: produce.produce,
    sales: parseSales(source),
  };
  return { ...page, built: builtPageFromCatalog(source, page) };
}

export function parseHorseCatalogLookup(horseId: string, body: unknown): HorseCatalogLookup {
  const root = rec(body);
  const page = parseHorseCatalogPage(horseId, body);
  if (!root) return { exists: !!page, page };
  if (root.exists === true || root.saved === true || root.onFile === true) return { exists: true, page };
  if (root.exists === false || root.saved === false) return { exists: false, page: null };
  return { exists: !!page, page };
}

export function catalogFigure(value: number | null): string {
  return value == null ? "—" : value.toLocaleString("en-US");
}
