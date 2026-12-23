/**
 * Marketplace catalog facts. Only stored or seller-published values are kept.
 * Empty fields stay empty; nothing is invented to fill a catalog card.
 */
import { parsePedigreeFromText } from "../../share/marketplaceShare";

export const CATALOG_OPEN = "[Stayblz catalog]";
export const CATALOG_CLOSE = "[/Stayblz catalog]";
export const PAPERS_ON_FILE = "Registry papers on file";

export type CatalogMediaKind = "photo" | "video";
export type CatalogVideoRole = "walk" | "breeze" | "race" | "";
export type CatalogDocKind = "registry" | "coggins" | "ppe" | "xrays" | "scope" | "other";
export type BreedingStatus = "" | "open" | "in-foal" | "not-bred";
export type OfferTerms = "" | "asking" | "offers" | "private";

export type CatalogMedia = {
  id?: string;
  kind: CatalogMediaKind;
  url: string;
  posterUrl?: string;
  videoUrl?: string;
  label?: string;
  role?: CatalogVideoRole;
};

export type CatalogDocument = {
  id: string;
  name: string;
  size: number;
  kind: CatalogDocKind;
};

export type CatalogRaceLine = {
  date: string;
  track: string;
  race: string;
  finish: string;
  note: string;
};

export type CatalogWorkout = {
  date: string;
  track: string;
  distance: string;
  time: string;
  note: string;
};

export type CatalogPedigree = {
  sire: string;
  dam: string;
  damSire: string;
  sireSire: string;
  sireDam: string;
  damDam: string;
  secondDam: string;
  family: string;
};

export type CatalogRace = {
  starts: number | null;
  wins: number | null;
  places: number | null;
  shows: number | null;
  earnings: string;
  topSpeed: string;
  stakes: string[];
  lines: CatalogRaceLine[];
  workouts: CatalogWorkout[];
  training: string;
  soundness: string;
};

export type CatalogRepository = {
  papersOnFile: boolean;
  coggins: boolean;
  ppe: boolean;
  xrays: boolean;
  scope: boolean;
  breeding: BreedingStatus;
  coveringSire: string;
  lastService: string;
};

export type CatalogFacts = {
  horseId: string;
  foaledYear: number | null;
  stateBred: string;
  registration: string;
  tattoo: string;
  microchip: string;
  consignor: string;
  barn: string;
  pedigree: CatalogPedigree;
  race: CatalogRace;
  repository: CatalogRepository;
  offerTerms: OfferTerms;
  videoLinks: { role: CatalogVideoRole; url: string }[];
};

export type CatalogListing = CatalogFacts & {
  description: string;
  media: CatalogMedia[];
  documents: CatalogDocument[];
};

type Loose = Record<string, unknown>;

const asRecord = (value: unknown): Loose | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null;

export const catalogText = (value: unknown, max = 160) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const asCount = (value: unknown) => {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d{1,4}$/.test(value.trim())) return Number(value.trim());
  return null;
};

const asYear = (value: unknown) => {
  const year = typeof value === "number" ? value : typeof value === "string" && /^\d{4}$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(year) && year >= 1980 && year <= 2100 ? year : null;
};

export function emptyPedigree(): CatalogPedigree {
  return { sire: "", dam: "", damSire: "", sireSire: "", sireDam: "", damDam: "", secondDam: "", family: "" };
}

export function emptyRace(): CatalogRace {
  return {
    starts: null,
    wins: null,
    places: null,
    shows: null,
    earnings: "",
    topSpeed: "",
    stakes: [],
    lines: [],
    workouts: [],
    training: "",
    soundness: "",
  };
}

export function emptyRepository(): CatalogRepository {
  return {
    papersOnFile: false,
    coggins: false,
    ppe: false,
    xrays: false,
    scope: false,
    breeding: "",
    coveringSire: "",
    lastService: "",
  };
}

export function emptyCatalogFacts(): CatalogFacts {
  return {
    horseId: "",
    foaledYear: null,
    stateBred: "",
    registration: "",
    tattoo: "",
    microchip: "",
    consignor: "",
    barn: "",
    pedigree: emptyPedigree(),
    race: emptyRace(),
    repository: emptyRepository(),
    offerTerms: "",
    videoLinks: [],
  };
}

export function classifyDocument(name: string): CatalogDocKind {
  const text = name.toLowerCase();
  if (/(coggins|eia)/.test(text)) return "coggins";
  if (/(x-?ray|radiograph)/.test(text)) return "xrays";
  if (/(scope|endoscop)/.test(text)) return "scope";
  if (/(ppe|vet|pre-?purchase|exam)/.test(text)) return "ppe";
  if (/(registr|jockey club|aqha|passport|papers|certificate)/.test(text)) return "registry";
  return "other";
}

export function documentKindLabel(kind: CatalogDocKind): string {
  if (kind === "registry") return PAPERS_ON_FILE;
  if (kind === "coggins") return "Coggins";
  if (kind === "ppe") return "PPE / vet report";
  if (kind === "xrays") return "Radiographs / X-rays";
  if (kind === "scope") return "Scope report";
  return "Document";
}

export function offerTermsLabel(value: OfferTerms): string {
  if (value === "asking") return "Asking price";
  if (value === "offers") return "Offers invited";
  if (value === "private") return "Private treaty";
  return "";
}

export function breedingLabel(value: BreedingStatus): string {
  if (value === "in-foal") return "In foal";
  if (value === "open") return "Open / not in foal";
  if (value === "not-bred") return "Not bred";
  return "";
}

export function videoRoleLabel(role: CatalogVideoRole): string {
  if (role === "walk") return "Walk";
  if (role === "breeze") return "Breeze";
  if (role === "race") return "Race replay";
  return "Video";
}

/** Drop a catalog appendix from buyer-facing description copy. */
export function stripCatalogAppendix(description: string): string {
  const start = description.indexOf(CATALOG_OPEN);
  if (start < 0) return description.trim();
  return description.slice(0, start).trim();
}

export function readCatalogAppendix(description: string): Loose | null {
  const start = description.indexOf(CATALOG_OPEN);
  const end = description.indexOf(CATALOG_CLOSE);
  if (start < 0 || end < 0 || end <= start) return null;
  const raw = description.slice(start + CATALOG_OPEN.length, end).trim();
  if (!raw) return null;
  try {
    return asRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeCatalogAppendix(description: string, facts: CatalogFacts, max: number): string {
  const copy = stripCatalogAppendix(description);
  const payload = compactFacts(facts);
  if (!payload) return copy.slice(0, max);
  const block = `\n\n${CATALOG_OPEN}\n${JSON.stringify(payload)}\n${CATALOG_CLOSE}`;
  if (copy.length + block.length <= max) return `${copy}${block}`;
  return copy.slice(0, max);
}

function compactFacts(facts: CatalogFacts): Loose | null {
  const pedigree = Object.fromEntries(Object.entries(facts.pedigree).filter(([, value]) => value));
  const race = {
    ...(facts.race.starts !== null ? { starts: facts.race.starts } : {}),
    ...(facts.race.wins !== null ? { wins: facts.race.wins } : {}),
    ...(facts.race.places !== null ? { places: facts.race.places } : {}),
    ...(facts.race.shows !== null ? { shows: facts.race.shows } : {}),
    ...(facts.race.earnings ? { earnings: facts.race.earnings } : {}),
    ...(facts.race.topSpeed ? { topSpeed: facts.race.topSpeed } : {}),
    ...(facts.race.stakes.length ? { stakes: facts.race.stakes } : {}),
    ...(facts.race.lines.length ? { lines: facts.race.lines } : {}),
    ...(facts.race.workouts.length ? { workouts: facts.race.workouts } : {}),
    ...(facts.race.training ? { training: facts.race.training } : {}),
    ...(facts.race.soundness ? { soundness: facts.race.soundness } : {}),
  };
  const repository = {
    ...(facts.repository.papersOnFile ? { papersOnFile: true } : {}),
    ...(facts.repository.coggins ? { coggins: true } : {}),
    ...(facts.repository.ppe ? { ppe: true } : {}),
    ...(facts.repository.xrays ? { xrays: true } : {}),
    ...(facts.repository.scope ? { scope: true } : {}),
    ...(facts.repository.breeding ? { breeding: facts.repository.breeding } : {}),
    ...(facts.repository.coveringSire ? { coveringSire: facts.repository.coveringSire } : {}),
    ...(facts.repository.lastService ? { lastService: facts.repository.lastService } : {}),
  };
  const out: Loose = {
    ...(facts.horseId ? { horseId: facts.horseId } : {}),
    ...(facts.foaledYear ? { foaledYear: facts.foaledYear } : {}),
    ...(facts.stateBred ? { stateBred: facts.stateBred } : {}),
    ...(facts.registration ? { registration: facts.registration } : {}),
    ...(facts.tattoo ? { tattoo: facts.tattoo } : {}),
    ...(facts.microchip ? { microchip: facts.microchip } : {}),
    ...(facts.consignor ? { consignor: facts.consignor } : {}),
    ...(facts.barn ? { barn: facts.barn } : {}),
    ...(Object.keys(pedigree).length ? { pedigree } : {}),
    ...(Object.keys(race).length ? { race } : {}),
    ...(Object.keys(repository).length ? { repository } : {}),
    ...(facts.offerTerms ? { offerTerms: facts.offerTerms } : {}),
    ...(facts.videoLinks.length ? { videoLinks: facts.videoLinks } : {}),
  };
  return Object.keys(out).length ? out : null;
}

function readPedigree(source: Loose, description: string): CatalogPedigree {
  const nested = asRecord(source.pedigree) ?? source;
  const parsed = parsePedigreeFromText(description);
  return {
    sire: catalogText(nested.sire ?? source.sire) || parsed.sire,
    dam: catalogText(nested.dam ?? source.dam) || parsed.dam,
    damSire: catalogText(nested.damSire ?? nested.broodmareSire ?? source.damSire ?? source.broodmareSire),
    sireSire: catalogText(nested.sireSire ?? nested.grandsire ?? source.sireSire),
    sireDam: catalogText(nested.sireDam ?? source.sireDam),
    damDam: catalogText(nested.damDam ?? nested.secondDam ?? source.damDam ?? source.secondDam),
    secondDam: catalogText(nested.secondDam ?? source.secondDam ?? nested.damDam ?? source.damDam),
    family: catalogText(nested.family ?? nested.femaleFamily ?? source.family ?? source.femaleFamily, 240),
  };
}

function readRaceLine(value: unknown): CatalogRaceLine | null {
  const row = asRecord(value);
  if (!row) return null;
  const date = catalogText(row.date ?? row.raceDate, 40);
  const track = catalogText(row.track, 80);
  const race = catalogText(row.race ?? row.raceName, 120);
  const finish = catalogText(row.finish ?? row.finishPosition, 40);
  const note = catalogText(row.note ?? row.notes, 180);
  if (!date && !track && !race && !finish) return null;
  return { date, track, race, finish, note };
}

function readWorkout(value: unknown): CatalogWorkout | null {
  const row = asRecord(value);
  if (!row) {
    const line = catalogText(value, 180);
    return line ? { date: "", track: "", distance: "", time: "", note: line } : null;
  }
  const date = catalogText(row.date ?? row.workoutDate, 40);
  const track = catalogText(row.track, 80);
  const distance = catalogText(row.distance ?? row.distanceLabel, 40);
  const time = catalogText(row.time ?? row.workoutTime, 40);
  const note = catalogText(row.note ?? row.notes ?? row.title, 180);
  if (!date && !track && !distance && !time && !note) return null;
  return { date, track, distance, time, note };
}

function readRace(source: Loose): CatalogRace {
  const nested = asRecord(source.race) ?? asRecord(source.raceRecord) ?? asRecord(source.stats) ?? source;
  const linesRaw = nested.lines ?? nested.races ?? nested.raceLines ?? source.raceLines ?? source.records;
  const worksRaw = nested.workouts ?? nested.works ?? source.workouts;
  const stakesRaw = nested.stakes ?? nested.blackType ?? source.stakes ?? source.blackType;
  const earningsRaw = nested.earnings ?? nested.earningsLabel ?? source.earnings;
  const earnings =
    catalogText(earningsRaw, 40) ||
    (typeof nested.earningsCents === "number" && nested.earningsCents > 0
      ? `$${Math.round(nested.earningsCents / 100).toLocaleString("en-US")}`
      : "");
  return {
    starts: asCount(nested.starts ?? source.starts),
    wins: asCount(nested.wins ?? source.wins),
    places: asCount(nested.places ?? nested.seconds ?? source.places),
    shows: asCount(nested.shows ?? nested.thirds ?? source.shows),
    earnings,
    topSpeed: catalogText(nested.topSpeed ?? nested.topSpeedIndex ?? nested.peakSpeed ?? source.topSpeedIndex ?? source.peakSpeed, 20),
    stakes: Array.isArray(stakesRaw) ? stakesRaw.map((item) => catalogText(item, 120)).filter(Boolean) : catalogText(stakesRaw, 240) ? [catalogText(stakesRaw, 240)] : [],
    lines: Array.isArray(linesRaw) ? linesRaw.map(readRaceLine).filter((item): item is CatalogRaceLine => !!item) : [],
    workouts: Array.isArray(worksRaw) ? worksRaw.map(readWorkout).filter((item): item is CatalogWorkout => !!item) : [],
    training: catalogText(nested.training ?? nested.trainingStatus ?? source.training ?? source.status, 80),
    soundness: catalogText(nested.soundness ?? source.soundness, 80),
  };
}

function truthyFlag(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function readBreeding(value: unknown): BreedingStatus {
  const text = catalogText(value, 40).toLowerCase().replace(/\s+/g, "-");
  if (text === "in-foal" || text === "infoal" || text === "in_foal") return "in-foal";
  if (text === "open") return "open";
  if (text === "not-bred" || text === "notbred") return "not-bred";
  return "";
}

function readOffer(value: unknown): OfferTerms {
  const text = catalogText(value, 40).toLowerCase();
  if (text === "asking" || text === "asking-price") return "asking";
  if (text === "offers" || text === "offers-invited") return "offers";
  if (text === "private" || text === "private-treaty") return "private";
  return "";
}

function readRole(value: unknown): CatalogVideoRole {
  const text = catalogText(value, 20).toLowerCase();
  if (text === "walk" || text === "walking") return "walk";
  if (text === "breeze" || text === "work") return "breeze";
  if (text === "race" || text === "replay" || text === "race-replay") return "race";
  return "";
}

function readRepository(source: Loose, documents: CatalogDocument[]): CatalogRepository {
  const nested = asRecord(source.repository) ?? asRecord(source.papers) ?? source;
  const kinds = new Set(documents.map((doc) => doc.kind));
  return {
    papersOnFile:
      truthyFlag(nested.papersOnFile ?? nested.registryPapers ?? source.registryDocumented ?? source.papersOnFile) ||
      kinds.has("registry"),
    coggins: truthyFlag(nested.coggins ?? source.coggins) || kinds.has("coggins"),
    ppe: truthyFlag(nested.ppe ?? nested.vet ?? source.ppe) || kinds.has("ppe"),
    xrays: truthyFlag(nested.xrays ?? nested.radiographs ?? source.xrays) || kinds.has("xrays"),
    scope: truthyFlag(nested.scope ?? source.scope) || kinds.has("scope"),
    breeding: readBreeding(nested.breeding ?? nested.breedingStatus ?? source.breedingStatus) || (catalogText(source.inFoalTo) ? "in-foal" : ""),
    coveringSire: catalogText(nested.coveringSire ?? nested.inFoalTo ?? source.inFoalTo ?? source.coveringSire),
    lastService: catalogText(nested.lastService ?? nested.lastServiceDate ?? source.coverDate ?? source.lastServiceDate, 40),
  };
}

function readVideoLinks(source: Loose): { role: CatalogVideoRole; url: string }[] {
  const raw = source.videoLinks ?? source.videos;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (typeof item === "string" && /^https?:\/\//i.test(item.trim())) return [{ role: "" as CatalogVideoRole, url: item.trim() }];
    const row = asRecord(item);
    const url = catalogText(row?.url ?? row?.href, 400);
    if (!url || !/^https?:\/\//i.test(url)) return [];
    return [{ role: readRole(row?.role ?? row?.kind ?? row?.label), url }];
  });
}

export function readDocuments(raw: unknown): CatalogDocument[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const row = asRecord(item);
    const id = catalogText(row?.id, 80);
    const name = catalogText(row?.name, 160);
    if (!id || !name) return [];
    return [{ id, name, size: asNumber(row?.size) ?? 0, kind: classifyDocument(name) }];
  });
}

function normalizeCatalogMediaUrl(value: string): string {
  const url = value.trim();
  if (url.startsWith("https://stayblz-app.com/")) return url.slice("https://stayblz-app.com".length);
  if (url.startsWith("http://stayblz-app.com/")) return url.slice("http://stayblz-app.com".length);
  return url;
}

function catalogMediaKeys(item: CatalogMedia): string[] {
  const keys: string[] = [];
  if (item.id) keys.push(`id:${item.id}`);
  if (item.kind === "video") {
    if (item.videoUrl) keys.push(`video:${normalizeCatalogMediaUrl(item.videoUrl)}`);
    else {
      const poster = normalizeCatalogMediaUrl(item.posterUrl || item.url || "");
      if (poster) keys.push(`url:${poster}`);
    }
    return keys;
  }
  const url = normalizeCatalogMediaUrl(item.url || item.posterUrl || "");
  if (url) keys.push(`url:${url}`);
  return keys;
}

export function mediaFromUnknown(raw: unknown, fallbackPhoto?: string | null): CatalogMedia[] {
  const media: CatalogMedia[] = [];
  const seen = new Set<string>();
  const push = (item: CatalogMedia) => {
    const next: CatalogMedia = {
      ...item,
      url: item.url ? normalizeCatalogMediaUrl(item.url) : item.url,
      posterUrl: item.posterUrl ? normalizeCatalogMediaUrl(item.posterUrl) : item.posterUrl,
      videoUrl: item.videoUrl ? normalizeCatalogMediaUrl(item.videoUrl) : item.videoUrl,
    };
    const keys = catalogMediaKeys(next);
    if (!keys.length || keys.some((key) => seen.has(key))) return;
    if (!next.url && !next.posterUrl && !next.videoUrl) return;
    for (const key of keys) seen.add(key);
    media.push(next);
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" && item.trim()) {
        push({ kind: "photo", url: item.trim() });
        continue;
      }
      const row = asRecord(item);
      if (!row) continue;
      const kind: CatalogMediaKind = catalogText(row.kind) === "video" ? "video" : "photo";
      const id = catalogText(row.id, 80) || undefined;
      const url = catalogText(row.url ?? row.photoUrl ?? row.src, 400);
      const posterUrl = catalogText(row.posterUrl ?? row.poster, 400);
      const videoUrl = catalogText(row.videoUrl ?? (kind === "video" ? row.url : ""), 400);
      push({
        id,
        kind,
        url: url || posterUrl,
        posterUrl: posterUrl || undefined,
        videoUrl: videoUrl || undefined,
        label: catalogText(row.label ?? row.caption ?? row.conformation, 80) || undefined,
        role: readRole(row.role ?? row.videoRole),
      });
    }
  }
  const fallback = fallbackPhoto ? normalizeCatalogMediaUrl(fallbackPhoto) : "";
  if (fallback && !media.some((item) => catalogMediaKeys(item).includes(`url:${fallback}`) || (item.id && fallback.endsWith(`/${item.id}`)))) {
    media.unshift({ kind: "photo", url: fallback });
  }
  return media;
}

function mergeFacts(base: CatalogFacts, extra: Loose | null): CatalogFacts {
  if (!extra) return base;
  const pedigree = readPedigree({ ...base.pedigree, ...extra, pedigree: { ...base.pedigree, ...(asRecord(extra.pedigree) ?? {}) } }, "");
  const race = readRace({ race: { ...base.race, ...(asRecord(extra.race) ?? extra) } });
  const repository = readRepository({ repository: { ...base.repository, ...(asRecord(extra.repository) ?? extra) } }, []);
  return {
    horseId: catalogText(extra.horseId, 80) || base.horseId,
    foaledYear: asYear(extra.foaledYear) ?? base.foaledYear,
    stateBred: catalogText(extra.stateBred ?? extra.foaledIn, 40) || base.stateBred,
    registration: catalogText(extra.registration ?? extra.registrationNumber, 80) || base.registration,
    tattoo: catalogText(extra.tattoo, 40) || base.tattoo,
    microchip: catalogText(extra.microchip, 40) || base.microchip,
    consignor: catalogText(extra.consignor, 80) || base.consignor,
    barn: catalogText(extra.barn ?? extra.barnName, 80) || base.barn,
    pedigree: {
      sire: pedigree.sire || base.pedigree.sire,
      dam: pedigree.dam || base.pedigree.dam,
      damSire: pedigree.damSire || base.pedigree.damSire,
      sireSire: pedigree.sireSire || base.pedigree.sireSire,
      sireDam: pedigree.sireDam || base.pedigree.sireDam,
      damDam: pedigree.damDam || base.pedigree.damDam,
      secondDam: pedigree.secondDam || base.pedigree.secondDam,
      family: pedigree.family || base.pedigree.family,
    },
    race: {
      starts: race.starts ?? base.race.starts,
      wins: race.wins ?? base.race.wins,
      places: race.places ?? base.race.places,
      shows: race.shows ?? base.race.shows,
      earnings: race.earnings || base.race.earnings,
      topSpeed: race.topSpeed || base.race.topSpeed,
      stakes: race.stakes.length ? race.stakes : base.race.stakes,
      lines: race.lines.length ? race.lines : base.race.lines,
      workouts: race.workouts.length ? race.workouts : base.race.workouts,
      training: race.training || base.race.training,
      soundness: race.soundness || base.race.soundness,
    },
    repository: {
      papersOnFile: repository.papersOnFile || base.repository.papersOnFile,
      coggins: repository.coggins || base.repository.coggins,
      ppe: repository.ppe || base.repository.ppe,
      xrays: repository.xrays || base.repository.xrays,
      scope: repository.scope || base.repository.scope,
      breeding: repository.breeding || base.repository.breeding,
      coveringSire: repository.coveringSire || base.repository.coveringSire,
      lastService: repository.lastService || base.repository.lastService,
    },
    offerTerms: readOffer(extra.offerTerms) || base.offerTerms,
    videoLinks: readVideoLinks(extra).length ? readVideoLinks(extra) : base.videoLinks,
  };
}

export function catalogFromListing(input: {
  description?: string;
  sire?: string;
  dam?: string;
  foaledYear?: number | null;
  documents?: unknown;
  photos?: unknown;
  media?: unknown;
  photoUrl?: string | null;
  catalog?: unknown;
  [key: string]: unknown;
}): CatalogListing {
  const description = typeof input.description === "string" ? input.description : "";
  const documents = readDocuments(input.documents);
  const source = { ...input, ...(asRecord(input.catalog) ?? {}) };
  const facts = mergeFacts(
    {
      ...emptyCatalogFacts(),
      foaledYear: asYear(input.foaledYear) ?? asYear(source.foaledYear),
      stateBred: catalogText(source.stateBred ?? source.foaledIn, 40),
      registration: catalogText(source.registration ?? source.registrationNumber, 80),
      tattoo: catalogText(source.tattoo, 40),
      microchip: catalogText(source.microchip, 40),
      consignor: catalogText(source.consignor, 80),
      barn: catalogText(source.barn ?? source.barnName, 80),
      pedigree: readPedigree({ ...source, sire: input.sire || source.sire, dam: input.dam || source.dam }, stripCatalogAppendix(description)),
      race: readRace(source),
      repository: readRepository(source, documents),
      offerTerms: readOffer(source.offerTerms),
      videoLinks: readVideoLinks(source),
      horseId: catalogText(source.horseId, 80),
    },
    readCatalogAppendix(description),
  );
  if (documents.some((doc) => doc.kind === "registry")) facts.repository.papersOnFile = true;
  const media = mediaFromUnknown(input.media ?? input.photos, input.photoUrl);
  for (const link of facts.videoLinks) {
    media.push({
      kind: "video",
      url: "",
      videoUrl: link.url,
      role: link.role,
      label: videoRoleLabel(link.role),
    });
  }
  return {
    ...facts,
    description: stripCatalogAppendix(description),
    media,
    documents,
  };
}

export function raceHasRecord(race: CatalogRace): boolean {
  return (
    race.starts !== null ||
    race.wins !== null ||
    race.places !== null ||
    race.shows !== null ||
    !!race.earnings ||
    !!race.topSpeed ||
    race.stakes.length > 0 ||
    race.lines.length > 0 ||
    race.workouts.length > 0 ||
    !!race.training ||
    !!race.soundness
  );
}

export function pedigreeSlots(pedigree: CatalogPedigree): { label: string; value: string }[] {
  return [
    { label: "Sire", value: pedigree.sire },
    { label: "Dam", value: pedigree.dam },
    { label: "Sire's sire", value: pedigree.sireSire },
    { label: "Sire's dam", value: pedigree.sireDam },
    { label: "Broodmare sire", value: pedigree.damSire },
    { label: "2nd dam", value: pedigree.secondDam || pedigree.damDam },
  ].filter((slot) => slot.value);
}

export function formatStat(value: number | null): string {
  return value === null ? "—" : String(value);
}

export function honestPapersCopy(label: string): string {
  return /verified owner/i.test(label) ? PAPERS_ON_FILE : label;
}
