import { ACK_TEXT, ACK_VERSION, MODULE_DISCLAIMER } from "./copy";

export type BetType = "win" | "place" | "exacta" | "trifecta" | "multi";

export type Bankroll = {
  startingCents: number | null;
  currentCents: number | null;
  kellyFraction: number | null;
};

export type PaperStatus = {
  enabled: boolean;
  schemaPending: boolean;
  ackRequired: boolean;
  ackVersion: string;
  ackText: string;
  disclaimer: string;
  paperOnly: boolean;
  bankroll: Bankroll | null;
};

export type RunnerMath = {
  program: string;
  name: string;
  scratched: boolean;
  winProb: number | null;
  placeProb: number | null;
  morningLine: string | null;
  toteOdds: string | null;
  oddsUsed: string | null;
  oddsSource: "tote" | "morning_line" | null;
  decimalOdds: number | null;
  overlay: boolean | null;
  underlay: boolean | null;
  edge: number | null;
  winEv: number | null;
  missing: string[];
};

export type KellyPlan = {
  fullKelly: number | null;
  fractionalKelly: number | null;
  kellyFraction: number | null;
  bankrollCents: number | null;
  stakeCents: number | null;
  capFraction: number | null;
  reason: string;
};

export type RaceSnapshot = {
  race: {
    date: string;
    track: string;
    raceNumber: number | null;
    raceCode: string;
    country: string;
    modelVersion: string | null;
  };
  runners: RunnerMath[];
  notes: string[];
  probabilitiesMissing: boolean;
  oddsMissing: boolean;
  oddsSource: string | null;
  disclaimer: string;
};

export type AnalyzeResult = RaceSnapshot & {
  betType: BetType;
  takeout: number | null;
  selections: string[];
  probability: number | null;
  decimalOdds: number | null;
  ev: number | null;
  kelly: KellyPlan;
};

export type CoachResult = AnalyzeResult & {
  coaching: {
    explanation: string;
    structure: { betType: string; selections: string[]; stakeCents: number | null; why: string };
    model: string;
    promptVersion: string;
    usedAi: boolean;
    suggestionId: string | null;
  };
};

export type PaperTicket = {
  id: string;
  betType: string;
  status: string;
  stakeCents: number | null;
  payoutCents: number | null;
  profitCents: number | null;
  roi: number | null;
  decimalOdds: number | null;
  track: string;
  raceDate: string;
  raceNumber: number | null;
  selections: string[];
  gradeReason: string;
  createdAt: string;
};

export type PaperStats = {
  hitRate: number | null;
  roi: number | null;
  gradedTickets: number | null;
  openTickets: number | null;
  byBetType: Record<string, { tickets: number | null; hits: number | null; roi: number | null }>;
  bankroll: Bankroll | null;
  streak: { kind: string | null; length: number | null };
  disclaimer: string;
};

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function boolOrNull(value: unknown): boolean | null {
  return value === true ? true : value === false ? false : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function bankrollOf(value: unknown): Bankroll | null {
  const row = rec(value);
  if (!row) return null;
  return {
    startingCents: num(row.startingCents ?? row.starting_cents),
    currentCents: num(row.currentCents ?? row.current_cents),
    kellyFraction: num(row.kellyFraction ?? row.kelly_fraction),
  };
}

function runnerOf(value: unknown): RunnerMath | null {
  const row = rec(value);
  if (!row) return null;
  const program = text(row.program ?? row.number);
  if (!program) return null;
  return {
    program,
    name: text(row.name) || `Runner ${program}`,
    scratched: row.scratched === true,
    winProb: num(row.winProb),
    placeProb: num(row.placeProb),
    morningLine: text(row.morningLine) || null,
    toteOdds: text(row.toteOdds) || null,
    oddsUsed: text(row.oddsUsed) || null,
    oddsSource: row.oddsSource === "tote" || row.oddsSource === "morning_line" ? row.oddsSource : null,
    decimalOdds: num(row.decimalOdds),
    overlay: boolOrNull(row.overlay),
    underlay: boolOrNull(row.underlay),
    edge: num(row.edge),
    winEv: num(row.winEv),
    missing: strings(row.missing),
  };
}

function kellyOf(value: unknown): KellyPlan {
  const row = rec(value) ?? {};
  return {
    fullKelly: num(row.fullKelly),
    fractionalKelly: num(row.fractionalKelly),
    kellyFraction: num(row.kellyFraction),
    bankrollCents: num(row.bankrollCents),
    stakeCents: num(row.stakeCents),
    capFraction: num(row.capFraction),
    reason: text(row.reason),
  };
}

function snapshotOf(body: unknown): RaceSnapshot {
  const root = rec(body) ?? {};
  const race = rec(root.race) ?? {};
  const math = rec(root.math) ?? {};
  const runners = (Array.isArray(math.runners) ? math.runners : Array.isArray(root.inputs) ? root.inputs : [])
    .map(runnerOf)
    .filter((row): row is RunnerMath => !!row);
  return {
    race: {
      date: text(race.date),
      track: text(race.track),
      raceNumber: num(race.raceNumber ?? race.race),
      raceCode: text(race.raceCode) || "gallops",
      country: text(race.country) || "us",
      modelVersion: text(race.modelVersion) || null,
    },
    runners,
    notes: strings(math.notes ?? root.notes),
    probabilitiesMissing: math.probabilitiesMissing === true,
    oddsMissing: math.oddsMissing === true,
    oddsSource: text(math.oddsSource) || null,
    disclaimer: text(root.disclaimer) || MODULE_DISCLAIMER,
  };
}

export function parseStatus(body: unknown): PaperStatus {
  const root = rec(body) ?? {};
  return {
    enabled: root.enabled === true,
    schemaPending: root.schemaPending === true,
    ackRequired: root.ackRequired !== false,
    ackVersion: text(root.ackVersion) || ACK_VERSION,
    ackText: text(root.ackText) || ACK_TEXT,
    disclaimer: text(root.disclaimer) || MODULE_DISCLAIMER,
    paperOnly: root.paperOnly !== false,
    bankroll: bankrollOf(root.bankroll),
  };
}

export function parseAck(body: unknown): { ackVersion: string; ackText: string; disclaimer: string } {
  const root = rec(body) ?? {};
  return {
    ackVersion: text(root.ackVersion) || ACK_VERSION,
    ackText: text(root.ackText) || ACK_TEXT,
    disclaimer: text(root.disclaimer) || MODULE_DISCLAIMER,
  };
}

export function parseRace(body: unknown): RaceSnapshot {
  return snapshotOf(body);
}

export function parseAnalyze(body: unknown): AnalyzeResult {
  const root = rec(body) ?? {};
  const betType = (["win", "place", "exacta", "trifecta", "multi"] as BetType[]).includes(root.betType as BetType)
    ? (root.betType as BetType)
    : "win";
  return {
    ...snapshotOf(body),
    betType,
    takeout: num(root.takeout),
    selections: strings(root.selections),
    probability: num(root.probability),
    decimalOdds: num(root.decimalOdds),
    ev: num(root.ev),
    kelly: kellyOf(root.kelly),
  };
}

export function parseCoach(body: unknown): CoachResult {
  const analyzed = parseAnalyze(body);
  const coaching = rec(rec(body)?.coaching) ?? {};
  const structure = rec(coaching.structure) ?? {};
  return {
    ...analyzed,
    coaching: {
      explanation: text(coaching.explanation),
      structure: {
        betType: text(structure.betType) || analyzed.betType,
        selections: strings(structure.selections).length ? strings(structure.selections) : analyzed.selections,
        stakeCents: num(structure.stakeCents),
        why: text(structure.why),
      },
      model: text(coaching.model),
      promptVersion: text(coaching.promptVersion),
      usedAi: coaching.usedAi === true,
      suggestionId: text(coaching.suggestionId) || null,
    },
  };
}

export function parseTicket(value: unknown): PaperTicket | null {
  const row = rec(value);
  if (!row) return null;
  const id = text(row.id);
  if (!id) return null;
  return {
    id,
    betType: text(row.betType ?? row.bet_type) || "win",
    status: text(row.status) || "open",
    stakeCents: num(row.stakeCents ?? row.stake_cents),
    payoutCents: num(row.payoutCents ?? row.payout_cents),
    profitCents: num(row.profitCents ?? row.profit_cents),
    roi: num(row.roi),
    decimalOdds: num(row.decimalOdds ?? row.decimal_odds),
    track: text(row.track),
    raceDate: text(row.raceDate ?? row.race_date),
    raceNumber: num(row.raceNumber ?? row.race_number),
    selections: strings(row.selections),
    gradeReason: text(row.gradeReason ?? row.grade_reason),
    createdAt: text(row.createdAt ?? row.created_at),
  };
}

export function parseTickets(body: unknown): PaperTicket[] {
  const root = rec(body);
  const list = Array.isArray(root?.tickets) ? root!.tickets : Array.isArray(body) ? body : [];
  return list.map(parseTicket).filter((row): row is PaperTicket => !!row);
}

export function parseStats(body: unknown): PaperStats {
  const root = rec(body) ?? {};
  const byRaw = rec(root.byBetType) ?? {};
  const byBetType: PaperStats["byBetType"] = {};
  for (const [key, value] of Object.entries(byRaw)) {
    const row = rec(value) ?? {};
    byBetType[key] = { tickets: num(row.tickets), hits: num(row.hits), roi: num(row.roi) };
  }
  const streak = rec(root.streak) ?? {};
  return {
    hitRate: num(root.hitRate),
    roi: num(root.roi),
    gradedTickets: num(root.gradedTickets),
    openTickets: num(root.openTickets),
    byBetType,
    bankroll: bankrollOf(root.bankroll),
    streak: { kind: text(streak.kind) || null, length: num(streak.length) },
    disclaimer: text(root.disclaimer) || MODULE_DISCLAIMER,
  };
}

export function neededSelections(betType: BetType): number {
  if (betType === "exacta") return 2;
  if (betType === "trifecta") return 3;
  if (betType === "multi") return 2;
  return 1;
}
