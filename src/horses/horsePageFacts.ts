/**
 * Optional whole-page facts on GET /api/community/horses/:id.
 * Absent fields fall back to the horse's stored profile.
 */
import { asRecord, asText, knownInt } from "./careerSummary";

export type FactCitation = { url: string; title: string };

export type HorseIdentityFacts = {
  color: string;
  sex: string;
  foalDate: string;
  breeder: string;
  bredIn: string;
  registry: string;
  registrationNumber: string;
  source: string;
  citations: FactCitation[];
};

export type PedigreeNode = {
  name: string;
  sire: PedigreeNode | null;
  dam: PedigreeNode | null;
};

export type HorsePedigreeFacts = {
  sire: string;
  dam: string;
  damSire: string;
  tree: PedigreeNode | null;
  source: string;
  citations: FactCitation[];
};

export type HorseSireFacts = {
  name: string;
  studFee: string;
  location: string;
  notableOffspring: string[];
  source: string;
  citations: FactCitation[];
};

export type ProduceRow = {
  year: number | null;
  name: string;
  sire: string;
  sex: string;
  notes: string;
};

export type HistoryPerson = {
  name: string;
  from: string;
  to: string;
  source: string;
};

export type HorsePageFacts = {
  identity: HorseIdentityFacts | null;
  pedigree: HorsePedigreeFacts | null;
  sire: HorseSireFacts | null;
  produce: ProduceRow[];
  producePresent: boolean;
  inFoalStatus: string;
  trainers: HistoryPerson[];
  trainersPresent: boolean;
  racingOwners: HistoryPerson[];
  ownersPresent: boolean;
};

function citationsOf(value: unknown): FactCitation[] {
  if (!Array.isArray(value)) return [];
  const out: FactCitation[] = [];
  for (const row of value) {
    const item = asRecord(row);
    const url = asText(item?.url ?? item?.href, 500);
    const title = asText(item?.title ?? item?.label, 120);
    if (!title && !/^https?:\/\//i.test(url)) continue;
    out.push({ url: /^https?:\/\//i.test(url) ? url : "", title: title || url });
  }
  return out;
}

function sourceOf(row: Record<string, unknown> | null): string {
  return asText(row?.source, 40);
}

export function parseIdentity(value: unknown): HorseIdentityFacts | null {
  const row = asRecord(value);
  if (!row) return null;
  const identity: HorseIdentityFacts = {
    color: asText(row.color ?? row.colour, 40),
    sex: asText(row.sex, 24),
    foalDate: asText(row.foalDate ?? row.foalingDate ?? row.foaled ?? row.foalYear, 32),
    breeder: asText(row.breeder, 80),
    bredIn: asText(row.bredIn ?? row.stateBred ?? row.foaledIn, 40),
    registry: asText(row.registry, 40),
    registrationNumber: asText(row.registrationNumber ?? row.registration, 40),
    source: sourceOf(row),
    citations: citationsOf(row.citations),
  };
  const filled = [identity.color, identity.sex, identity.foalDate, identity.breeder, identity.bredIn, identity.registry, identity.registrationNumber].some(Boolean);
  return filled ? identity : identity.source ? identity : null;
}

function nodeName(value: unknown): string {
  if (typeof value === "string") return asText(value, 80);
  const row = asRecord(value);
  return asText(row?.name ?? row?.horse ?? row?.label, 80);
}

function parseNode(value: unknown, depth: number): PedigreeNode | null {
  if (depth > 4) return null;
  const name = nodeName(value);
  const row = asRecord(value);
  if (!name && !row) return null;
  const sire = row ? parseNode(row.sire ?? row.sireName, depth + 1) : null;
  const dam = row ? parseNode(row.dam ?? row.damName, depth + 1) : null;
  if (!name && !sire && !dam) return null;
  return { name, sire, dam };
}

const ROLE_SLOT: Record<string, number> = {
  sire: 0,
  dam: 1,
  siresire: 0,
  siredam: 1,
  damsire: 2,
  damdam: 3,
  siresiresire: 0,
  siresiredam: 1,
  siredamsire: 2,
  siredamdam: 3,
  damsiresire: 4,
  damsiredam: 5,
  damdamsire: 6,
  damdamdam: 7,
};

function generationRows(value: unknown): unknown[][] {
  if (!Array.isArray(value) || !value.length) return [];
  if (value.every((row) => Array.isArray(row))) return value as unknown[][];
  if (value.every((row) => typeof row === "string" || asRecord(row))) {
    const roles = value.map((row) => asText(asRecord(row)?.role).toLowerCase().replace(/[^a-z]/g, ""));
    if (roles.some((role) => role in ROLE_SLOT)) {
      const gens: unknown[][] = [[], [], []];
      for (const row of value) {
        const role = asText(asRecord(row)?.role).toLowerCase().replace(/[^a-z]/g, "");
        const slot = ROLE_SLOT[role];
        if (slot == null) continue;
        const gen = role === "sire" || role === "dam" ? 0 : ["siresire", "siredam", "damsire", "damdam"].includes(role) ? 1 : 2;
        gens[gen][slot] = row;
      }
      return gens.filter((rows) => rows.some(Boolean));
    }
    const grouped = new Map<number, unknown[]>();
    for (const row of value) {
      const item = asRecord(row);
      const gen = knownInt(item?.generation ?? item?.gen) ?? 1;
      const list = grouped.get(gen) ?? [];
      list.push(row);
      grouped.set(gen, list);
    }
    return [...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([, rows]) => rows);
  }
  return [];
}

function treeFromGenerations(horseName: string, generations: unknown[][]): PedigreeNode | null {
  if (!generations.length) return horseName ? { name: horseName, sire: null, dam: null } : null;
  const first = generations[0] ?? [];
  const sireName = nodeName(first[0]);
  const damName = nodeName(first[1]);
  const second = generations[1] ?? [];
  const third = generations[2] ?? [];
  const fourth = generations[3] ?? [];

  const leaf = (name: string): PedigreeNode | null => (name ? { name, sire: null, dam: null } : null);
  const pair = (sire: string, dam: string, kids: unknown[]): PedigreeNode | null => {
    if (!sire && !dam && !kids.length) return null;
    return {
      name: "",
      sire: leaf(sire || nodeName(kids[0])),
      dam: leaf(dam || nodeName(kids[1])),
    };
  };

  const sireNode: PedigreeNode | null = sireName
    ? {
        name: sireName,
        sire: leaf(nodeName(second[0])),
        dam: leaf(nodeName(second[1])),
      }
    : parseNode(first[0], 1);
  const damNode: PedigreeNode | null = damName
    ? {
        name: damName,
        sire: leaf(nodeName(second[2])),
        dam: leaf(nodeName(second[3])),
      }
    : parseNode(first[1], 1);

  if (sireNode && third.length) {
    sireNode.sire = pair(nodeName(third[0]), nodeName(third[1]), []) ?? sireNode.sire;
    sireNode.dam = pair(nodeName(third[2]), nodeName(third[3]), []) ?? sireNode.dam;
    if (sireNode.sire && fourth.length) {
      sireNode.sire = {
        name: sireNode.sire.name,
        sire: leaf(nodeName(fourth[0])),
        dam: leaf(nodeName(fourth[1])),
      };
    }
  }

  return {
    name: horseName,
    sire: sireNode,
    dam: damNode,
  };
}

export function parsePedigreeFacts(value: unknown, fallback: { name?: string; sire?: string; dam?: string; damSire?: string }): HorsePedigreeFacts | null {
  const row = asRecord(value);
  const sire = asText(row?.sire ?? fallback.sire, 80);
  const dam = asText(row?.dam ?? fallback.dam, 80);
  const damSire = asText(row?.damsire ?? row?.damSire ?? row?.dam_sire ?? fallback.damSire, 80);
  const nested = row ? parseNode({ name: fallback.name, sire: row.sireNode ?? row.tree ?? row.sire, dam: row.damNode ?? row.dam }, 0) : null;
  const generations = generationRows(row?.generations);
  const tree =
    (row?.tree ? parseNode({ name: fallback.name, ...(asRecord(row.tree) ?? {}) }, 0) : null) ||
    (generations.length ? treeFromGenerations(fallback.name ?? "", generations) : null) ||
    nested ||
    (sire || dam
      ? {
          name: fallback.name ?? "",
          sire: sire ? { name: sire, sire: null, dam: null } : null,
          dam: dam ? { name: dam, sire: damSire ? { name: damSire, sire: null, dam: null } : null, dam: null } : null,
        }
      : null);
  if (!sire && !dam && !damSire && !tree) return null;
  return {
    sire,
    dam,
    damSire,
    tree,
    source: sourceOf(row),
    citations: citationsOf(row?.citations),
  };
}

export function parseSireFacts(value: unknown, fallbackName = ""): HorseSireFacts | null {
  const row = asRecord(value);
  const name = asText(row?.name ?? fallbackName, 80);
  if (!row && !name) return null;
  const offspring = Array.isArray(row?.notableOffspring)
    ? row.notableOffspring.map((item) => asText(asRecord(item)?.name ?? item, 80)).filter(Boolean)
    : [];
  if (!row) return name ? { name, studFee: "", location: "", notableOffspring: [], source: "", citations: [] } : null;
  return {
    name,
    studFee: asText(row.studFee ?? row.fee ?? row.stud_fee, 40),
    location: asText(row.location ?? row.farm ?? row.standing, 80),
    notableOffspring: offspring,
    source: sourceOf(row),
    citations: citationsOf(row.citations),
  };
}

export function parseProduce(value: unknown): ProduceRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = asRecord(row);
      const year = knownInt(item?.year);
      const sex = asText(item?.sex, 24);
      const sire = asText(item?.sire, 80);
      const name = asText(item?.name, 80) || [year, sex, sire ? `by ${sire}` : ""].filter(Boolean).join(" ") || asText(row, 80);
      if (!name) return null;
      return {
        year,
        name,
        sire,
        sex,
        notes: asText(item?.notes ?? item?.note, 160),
      } satisfies ProduceRow;
    })
    .filter((row): row is ProduceRow => !!row);
}

function parsePeople(value: unknown): HistoryPerson[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      const item = asRecord(row);
      const name = asText(item?.name ?? item?.trainer ?? item?.owner ?? row, 80);
      if (!name) return null;
      return {
        name,
        from: asText(item?.from ?? item?.start ?? item?.year, 32),
        to: asText(item?.to ?? item?.end, 32),
        source: asText(item?.source, 40),
      } satisfies HistoryPerson;
    })
    .filter((row): row is HistoryPerson => !!row);
}

const IN_FOAL_WORDS: Record<string, string> = {
  not_mated: "Not bred",
  notmated: "Not bred",
  not_bred: "Not bred",
  barren: "Barren",
  slipped: "Slipped",
  aborted: "Slipped",
  in_foal: "In foal",
  infoal: "In foal",
  pregnant: "In foal",
  foaled: "Foaled",
  maiden: "Maiden",
};

const UNKNOWN_WORDS = new Set(["", "unknown", "n/a", "na", "none", "not_recorded", "not recorded", "—", "-"]);

/** Plain words for a stored in-foal enum. Unknown stays empty so the row can hide. */
export function plainInFoalStatus(value: unknown): string {
  if (typeof value === "string") {
    const raw = asText(value, 120);
    const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
    if (UNKNOWN_WORDS.has(key) || UNKNOWN_WORDS.has(raw.toLowerCase())) return "";
    if (IN_FOAL_WORDS[key]) return IN_FOAL_WORDS[key];
    if (/^[a-z]+(?:_[a-z]+)+$/.test(raw)) return "";
    return raw;
  }
  const row = asRecord(value);
  if (!row) return "";
  const status = plainInFoalStatus(row.status ?? row.label ?? row.value);
  const to = asText(row.inFoalTo ?? row.stallion ?? row.sire, 80);
  if (status && to) return status === "In foal" ? `In foal to ${to}` : `${status} · in foal to ${to}`;
  if (to) return `In foal to ${to}`;
  return status;
}

export function parseInFoalStatus(value: unknown): string {
  return plainInFoalStatus(value);
}

const SEX_WORDS: Record<string, string> = {
  c: "Colt",
  colt: "Colt",
  f: "Filly",
  filly: "Filly",
  m: "Mare",
  mare: "Mare",
  h: "Stallion",
  stallion: "Stallion",
  g: "Gelding",
  gelding: "Gelding",
  r: "Ridgling",
  ridgling: "Ridgling",
};

export function plainHorseWord(value: unknown): string {
  const raw = asText(value, 40);
  if (!raw || UNKNOWN_WORDS.has(raw.toLowerCase())) return "";
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (SEX_WORDS[key]) return SEX_WORDS[key];
  if (/^[a-z]+(?:_[a-z]+)+$/.test(raw)) return "";
  return raw;
}

export function parseHorsePageFacts(horse: Record<string, unknown> | null | undefined): HorsePageFacts {
  const root = horse ?? {};
  return {
    identity: parseIdentity(root.identity),
    pedigree: parsePedigreeFacts(root.pedigree, {
      name: asText(root.name, 80),
      sire: asText(typeof root.sire === "string" ? root.sire : asRecord(root.sire)?.name ?? asRecord(root.identity)?.sire, 80),
      dam: asText(root.dam ?? asRecord(root.identity)?.dam, 80),
      damSire: asText(root.damSire ?? asRecord(root.identity)?.damsire, 80),
    }),
    sire: parseSireFacts(root.sireFacts ?? root.sireDetails ?? (asRecord(root.sire) ? root.sire : null), asText(typeof root.sire === "string" ? root.sire : asRecord(root.sire)?.name, 80)),
    produce: parseProduce(root.produce),
    producePresent: Array.isArray(root.produce),
    inFoalStatus: parseInFoalStatus(root.inFoalStatus ?? root.in_foal_status ?? root.covering),
    trainers: parsePeople(root.trainers),
    trainersPresent: Array.isArray(root.trainers),
    racingOwners: parsePeople(root.racingOwners ?? root.racing_owners),
    ownersPresent: Array.isArray(root.racingOwners ?? root.racing_owners),
  };
}

/** Backend #515 puts sire details on `sire`, which would otherwise replace the sire name. */
export function normalizeCommunityHorse<T extends Record<string, unknown>>(horse: T): T {
  const sireObj = asRecord(horse.sire);
  if (!sireObj) return horse;
  const identity = asRecord(horse.identity);
  const pedigree = asRecord(horse.pedigree);
  const stored = asText(horse.sireName ?? horse.sire_name, 80);
  const objectName = asText(sireObj.name, 80);
  const fallback = asText(identity?.sire ?? pedigree?.sire, 80);
  const name = objectName || stored || fallback;
  return {
    ...horse,
    sire: name,
    sireFacts: horse.sireFacts ?? sireObj,
  };
}

export function isBroodmare(status: unknown, sex: unknown): boolean {
  const st = asText(status).toLowerCase();
  const sx = asText(sex).toLowerCase();
  return st === "breeding" || st === "broodmare" || sx === "mare";
}

export type FillFieldReport = { field: string; status: "filled" | "skipped" | "kept"; reason: string };

export function parseFillReport(body: unknown): {
  filled: FillFieldReport[];
  skipped: FillFieldReport[];
  kept: FillFieldReport[];
  summary: string;
} {
  const root = asRecord(body) ?? {};
  const rows: FillFieldReport[] = [];
  const lists = [root.report, root.fieldsReport, root.fieldReport, root.filledFields, root.results];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      if (typeof row === "string") {
        rows.push({ field: row, status: "filled", reason: "" });
        continue;
      }
      const item = asRecord(row);
      if (!item) continue;
      const field = asText(item.field ?? item.key ?? item.name ?? item.label, 60);
      if (!field) continue;
      const raw = asText(item.status ?? item.result ?? item.state, 24).toLowerCase();
      const status: FillFieldReport["status"] = raw === "skipped" || raw === "skip" ? "skipped" : raw === "kept" || raw === "kept_existing" ? "kept" : "filled";
      rows.push({ field, status, reason: asText(item.reason ?? item.note, 160) });
    }
  }
  const filledNames = Array.isArray(root.filled) ? root.filled.map((item) => asText(item, 60)).filter(Boolean) : [];
  const skippedNames = Array.isArray(root.skipped) ? root.skipped.map((item) => asText(asRecord(item)?.field ?? item, 60)).filter(Boolean) : [];
  const keptNames = Array.isArray(root.kept) ? root.kept.map((item) => asText(asRecord(item)?.field ?? item, 60)).filter(Boolean) : [];
  for (const field of filledNames) if (!rows.some((row) => row.field === field)) rows.push({ field, status: "filled", reason: "" });
  for (const field of skippedNames) if (!rows.some((row) => row.field === field)) rows.push({ field, status: "skipped", reason: "" });
  for (const field of keptNames) if (!rows.some((row) => row.field === field)) rows.push({ field, status: "kept", reason: "" });

  const filled = rows.filter((row) => row.status === "filled");
  const skipped = rows.filter((row) => row.status === "skipped");
  const kept = rows.filter((row) => row.status === "kept");
  const filledList = filled.map((row) => row.field).join(", ");
  const keptList = [...kept, ...skipped].map((row) => row.field).join(", ");
  let summary = asText(root.summary ?? root.fillSummary ?? root.message, 280);
  if (!summary && filled.length) {
    summary = `Filled ${filled.length} field${filled.length === 1 ? "" : "s"}: ${filledList}.`;
    if (keptList) summary += ` Kept your entries for ${keptList}.`;
  }
  return { filled, skipped, kept, summary };
}
