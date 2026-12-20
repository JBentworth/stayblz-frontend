/** Structured AI Race Briefing fields. Missing facts stay off the page. */

export const RACE_BRIEF_DISCLOSURE =
  "For entertainment and informational purposes only — not financial, legal, or wagering advice. Verify official track odds, scratches, and program changes before wagering.";

export type RaceOverview = {
  setup: string;
  angle: string;
  pace: string;
};

export type ProjectedContender = {
  place: string;
  program: string;
  horseName: string;
  role: string;
  why: string;
};

export type ConnectionStats = {
  trainer: string;
  jockey: string;
  trainerWinPct: string;
  trainerItmPct: string;
  jockeyWinPct: string;
  jockeyItmPct: string;
  comboNote: string;
  notes: string;
};

export type HorseHistory = {
  earnings: string;
  record: string;
  blackType: string;
  sales: string;
  classDrop: string;
  fitness: string;
};

export type BloodstockFamily = {
  sireLine: string;
  salesData: string;
  blackTypeFamily: string;
  highEarningFamily: string;
  firstDamHistory: string;
  secondDamHistory: string;
};

export type BriefRunner = {
  program: string;
  horseName: string;
  sire: string;
  dam: string;
  damSire: string;
  jockey: string;
  trainer: string;
  formRead: string;
  history: HorseHistory;
  connections: ConnectionStats;
  bloodstock: BloodstockFamily | null;
};

export type BetStructure = {
  kind: string;
  ticket: string;
  rationale: string;
};

export type ModelTrackRecord = {
  gradedRaces: number;
  topPickWinPct: string;
  top3ItmPct: string;
};

export type StructuredRaceBriefing = {
  structured: boolean;
  overview: RaceOverview;
  projectedOrder: ProjectedContender[];
  runners: BriefRunner[];
  betStructures: BetStructure[];
  disclosure: string;
  trackRecord: ModelTrackRecord | null;
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const line = text(value);
    if (line) return line;
  }
  return "";
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function money(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  const line = text(value);
  if (!line) return "";
  if (/^\$/.test(line) || /[a-z]/i.test(line)) return line;
  const amount = Number(line.replace(/,/g, ""));
  if (Number.isFinite(amount)) return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return line;
}

/** Percent labels stay tabular. A 0–1 ratio becomes a percent; values already above 1 stay as given. */
export function percentLabel(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/%/.test(trimmed)) return trimmed.replace(/\s+/g, "");
    const parsed = Number(trimmed.replace(/,/g, ""));
    if (!Number.isFinite(parsed)) return "";
    return percentLabel(parsed);
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "";
  const pct = value > 0 && value < 1 ? value * 100 : value;
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)}%`;
}

function placeLabel(value: unknown, index: number): string {
  const raw = text(value);
  if (/^1(st)?$/i.test(raw) || raw === "1") return "1st";
  if (/^2(nd)?$/i.test(raw) || raw === "2") return "2nd";
  if (/^3(rd)?$/i.test(raw) || raw === "3") return "3rd";
  if (/^4(th)?$/i.test(raw) || raw === "4") return "4th";
  if (raw) return raw;
  return ["1st", "2nd", "3rd", "4th"][index] ?? `${index + 1}`;
}

function parseOverview(value: unknown): RaceOverview {
  if (typeof value === "string") return { setup: value.trim(), angle: "", pace: "" };
  const row = record(value);
  if (!row) return { setup: "", angle: "", pace: "" };
  return {
    setup: firstText(row.setup, row.raceSetup, row.summary, row.text, row.body, row.overview),
    angle: firstText(row.keyAngle, row.angle, row.key, row.headline),
    pace: firstText(row.pace, row.paceSetup, row.paceScenario, row.paceNote),
  };
}

function parseContender(value: unknown, index: number): ProjectedContender | null {
  if (typeof value === "string" && value.trim()) {
    return { place: placeLabel("", index), program: "", horseName: value.trim(), role: "", why: "" };
  }
  const row = record(value);
  if (!row) return null;
  const horseName = firstText(row.horseName, row.horse, row.name);
  const why = firstText(row.why, row.reason, row.note, row.explanation, row.reasoning);
  if (!horseName && !why) return null;
  return {
    place: placeLabel(row.place ?? row.rank ?? row.finish ?? row.position ?? row.order, index),
    program: firstText(row.program, row.programNumber, row.postPosition, row.pp, row.number),
    horseName,
    role: firstText(row.role, row.rolePill, row.label, row.tag),
    why,
  };
}

function parseProjected(value: unknown): ProjectedContender[] {
  if (Array.isArray(value)) return value.map(parseContender).filter((row): row is ProjectedContender => row !== null);
  const row = record(value);
  if (!row) return [];
  const ordered = [row.first, row.second, row.third, row.fourth, row["1"], row["2"], row["3"], row["4"]];
  if (ordered.some(Boolean)) return ordered.map(parseContender).filter((item): item is ProjectedContender => item !== null);
  return list(row.contenders ?? row.order ?? row.horses).map(parseContender).filter((item): item is ProjectedContender => item !== null);
}

function parseConnections(row: Record<string, unknown>): ConnectionStats {
  const nested = record(row.connections) ?? record(row.connectionStats) ?? {};
  return {
    trainer: firstText(nested.trainer, row.trainer, row.trainerName),
    jockey: firstText(nested.jockey, nested.driver, row.jockey, row.driver, row.jockeyName),
    trainerWinPct: percentLabel(nested.trainerWinPct ?? nested.trainer_win_pct ?? row.trainerWinPct ?? row.trainer_win_pct),
    trainerItmPct: percentLabel(nested.trainerItmPct ?? nested.trainer_itm_pct ?? row.trainerItmPct ?? row.trainer_itm_pct),
    jockeyWinPct: percentLabel(nested.jockeyWinPct ?? nested.jockey_win_pct ?? row.jockeyWinPct ?? row.jockey_win_pct),
    jockeyItmPct: percentLabel(nested.jockeyItmPct ?? nested.jockey_itm_pct ?? row.jockeyItmPct ?? row.jockey_itm_pct),
    comboNote: firstText(nested.comboNote, nested.combo, nested.trainerJockeyNote, row.comboNote),
    notes: firstText(nested.notes, nested.history, nested.connectionNotes, row.connectionNotes),
  };
}

function salesText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return money(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === "string") return item.trim();
        const row = record(item);
        if (!row) return "";
        return [firstText(row.sale, row.saleName, row.auction), firstText(row.year), money(row.price ?? row.salePrice ?? row.amount), firstText(row.buyer, row.note)]
          .filter(Boolean)
          .join(" · ");
      })
      .filter(Boolean)
      .join("; ");
  }
  const row = record(value);
  if (!row) return "";
  return firstText(row.note, row.summary, row.text, row.history) || salesText(row.sales ?? row.items);
}

function parseHistory(row: Record<string, unknown>): HorseHistory {
  const nested = record(row.history) ?? record(row.horseHistory) ?? record(row.claimHistory) ?? {};
  const recordLine =
    firstText(nested.record, nested.recordLine, row.record, row.recordLine) ||
    [nested.starts ?? row.starts, nested.wins ?? row.wins, nested.places ?? row.places, nested.shows ?? row.shows]
      .map((part) => (part == null || part === "" ? "" : String(part)))
      .filter(Boolean)
      .join("-");
  return {
    earnings: money(nested.earnings ?? nested.earningsUsd ?? nested.earningsLabel ?? row.earnings ?? row.earningsUsd ?? row.earningsLabel),
    record: recordLine,
    blackType: firstText(nested.blackType, nested.stakes, nested.blackTypeNotes, nested.stakesNotes, row.blackType, row.stakes, row.blackTypeNotes),
    sales: salesText(nested.sales ?? nested.salesHistory ?? nested.auction ?? nested.auctionHistory ?? row.sales ?? row.salesHistory ?? row.auctionHistory),
    classDrop: firstText(nested.classDrop, nested.class, row.classDrop, row.classNote),
    fitness: firstText(nested.fitness, nested.fitnessNote, row.fitness, row.fitnessNote),
  };
}

function factText(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) return money(value) || String(value);
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(factText).filter(Boolean).join("; ");
  const row = record(value);
  if (!row) return "";
  const preferred = firstText(row.note, row.summary, row.text, row.history, row.production, row.record, row.label, row.body);
  if (preferred) return preferred;
  return Object.values(row).map(factText).filter(Boolean).join(" · ");
}

function parseBloodstock(row: Record<string, unknown>): BloodstockFamily | null {
  const nested = record(row.bloodstock) ?? record(row.bloodstockFamily) ?? record(row.breedingFamily);
  if (!nested) return null;
  const sireName = firstText(nested.sireName, nested.sire, nested.sire_name);
  const fee = money(nested.sireStudFee ?? nested.sire_stud_fee ?? nested.studFee ?? nested.stud_fee) || firstText(nested.sireStudFee, nested.studFee);
  const damName = firstText(nested.damName, nested.dam, nested.dam_name);
  const broodmareSire = firstText(nested.broodmareSire, nested.broodmare_sire, nested.damSire, nested.damsire);
  const bloodstock: BloodstockFamily = {
    sireLine: [sireName, fee ? `Stud fee ${fee}` : "", damName ? `Dam ${damName}` : "", broodmareSire ? `Broodmare sire ${broodmareSire}` : ""]
      .filter(Boolean)
      .join(" · "),
    salesData: factText(nested.salesData ?? nested.sales_data ?? nested.sales ?? nested.salesHistory),
    blackTypeFamily: factText(nested.blackTypeFamily ?? nested.black_type_family ?? nested.blackType),
    highEarningFamily: factText(nested.highEarningFamily ?? nested.high_earning_family ?? nested.highEarners),
    firstDamHistory: factText(nested.firstDamHistory ?? nested.first_dam_history ?? nested.firstDam),
    secondDamHistory: factText(nested.secondDamHistory ?? nested.second_dam_history ?? nested.secondDam),
  };
  return hasBloodstock(bloodstock) ? bloodstock : null;
}

function parseRunner(value: unknown): BriefRunner | null {
  const row = record(value);
  if (!row) return null;
  const horseName = firstText(row.horseName, row.horse, row.name);
  if (!horseName) return null;
  const connections = parseConnections(row);
  return {
    program: firstText(row.program, row.programNumber, row.postPosition, row.pp, row.number),
    horseName,
    sire: firstText(row.sire, row.sireName),
    dam: firstText(row.dam, row.damName),
    damSire: firstText(row.damSire, row.damsire, row.broodmareSire),
    jockey: connections.jockey,
    trainer: connections.trainer,
    formRead: firstText(row.formRead, row.form, row.brief, row.note, row.read, row.analysis, row.summary),
    history: parseHistory(row),
    connections,
    bloodstock: parseBloodstock(row),
  };
}

function betKind(value: unknown, fallback: string): string {
  const raw = text(value) || fallback;
  if (/win|place/i.test(raw) && !/exacta|trifecta|super/i.test(raw)) return "Win / Place";
  if (/exacta/i.test(raw)) return "Exacta";
  if (/tri|super|exotic/i.test(raw)) return "Trifecta / Exotics";
  return raw;
}

function parseBet(value: unknown, fallbackKind: string): BetStructure | null {
  if (typeof value === "string" && value.trim()) return { kind: betKind("", fallbackKind), ticket: value.trim(), rationale: "" };
  const row = record(value);
  if (!row) return null;
  const ticket = firstText(row.ticket, row.bet, row.structure, row.play, row.suggestion);
  const rationale = firstText(row.rationale, row.why, row.reason, row.note, row.explanation);
  if (!ticket && !rationale) return null;
  return { kind: betKind(row.kind ?? row.type ?? row.label ?? row.name, fallbackKind), ticket, rationale };
}

function parseBets(value: unknown): BetStructure[] {
  if (Array.isArray(value)) return value.map((row) => parseBet(row, "Suggested bet")).filter((row): row is BetStructure => row !== null);
  const row = record(value);
  if (!row) return [];
  const named: [string, unknown][] = [
    ["Win / Place", row.winPlace ?? row.win_place ?? row.win ?? row.place],
    ["Exacta", row.exacta],
    ["Trifecta / Exotics", row.trifecta ?? row.exotics ?? row.trifectaExotics ?? row.superfecta],
  ];
  const fromKeys = named.map(([kind, item]) => parseBet(item, kind)).filter((item): item is BetStructure => item !== null);
  if (fromKeys.length) return fromKeys;
  return list(row.bets ?? row.tickets ?? row.items).map((item) => parseBet(item, "Suggested bet")).filter((item): item is BetStructure => item !== null);
}

function parseTrackRecord(value: unknown): ModelTrackRecord | null {
  const row = record(value);
  if (!row) return null;
  const graded = Number(row.gradedRaces ?? row.graded_races ?? row.racesGraded ?? row.sampleSize ?? row.races);
  if (!Number.isFinite(graded) || graded <= 0) return null;
  return {
    gradedRaces: Math.round(graded),
    topPickWinPct: percentLabel(row.topPickWinPct ?? row.top_pick_win_pct ?? row.winPct ?? row.topPickWin),
    top3ItmPct: percentLabel(row.top3ItmPct ?? row.top3_itm_pct ?? row.itmPct ?? row.topThreeItmPct ?? row.top3Itm),
  };
}

export function hasHistory(history: HorseHistory): boolean {
  return Boolean(history.earnings || history.record || history.blackType || history.sales || history.classDrop || history.fitness);
}

export function hasBloodstock(bloodstock: BloodstockFamily | null | undefined): boolean {
  if (!bloodstock) return false;
  return Boolean(
    bloodstock.sireLine ||
      bloodstock.salesData ||
      bloodstock.blackTypeFamily ||
      bloodstock.highEarningFamily ||
      bloodstock.firstDamHistory ||
      bloodstock.secondDamHistory,
  );
}

export function hasConnections(connections: ConnectionStats): boolean {
  return Boolean(
    connections.trainerWinPct ||
      connections.trainerItmPct ||
      connections.jockeyWinPct ||
      connections.jockeyItmPct ||
      connections.comboNote ||
      connections.notes,
  );
}

export function pedigreeLine(runner: BriefRunner): string {
  if (runner.sire && runner.dam) return runner.damSire ? `${runner.sire} × ${runner.dam} (by ${runner.damSire})` : `${runner.sire} × ${runner.dam}`;
  return [runner.sire, runner.dam, runner.damSire ? `by ${runner.damSire}` : ""].filter(Boolean).join(" · ");
}

export function parseStructuredBriefing(value: unknown): StructuredRaceBriefing | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.result) ?? record(root.draft) ?? root;
  const overview = parseOverview(obj.raceOverview ?? obj.race_overview ?? obj.overview);
  const projectedOrder = parseProjected(obj.projectedOrder ?? obj.projected_order ?? obj.projectedFinish ?? obj.finishOrder);
  const runners = list(obj.runners ?? obj.field ?? obj.runnerBriefs ?? obj.horses)
    .map(parseRunner)
    .filter((row): row is BriefRunner => row !== null);
  const betStructures = parseBets(obj.betStructures ?? obj.bet_structures ?? obj.suggestedBets ?? obj.bets);
  const disclosure = firstText(obj.disclosure, root.disclosure) || RACE_BRIEF_DISCLOSURE;
  const trackRecord = parseTrackRecord(obj.modelTrackRecord ?? obj.model_track_record ?? obj.trackRecord ?? root.modelTrackRecord);
  const structured = Boolean(overview.setup || overview.angle || overview.pace || projectedOrder.length || runners.length || betStructures.length);
  if (!structured && !trackRecord && disclosure === RACE_BRIEF_DISCLOSURE && !firstText(obj.disclosure, root.disclosure)) return null;
  return { structured, overview, projectedOrder, runners, betStructures, disclosure, trackRecord };
}
