import { humanizeAiLabel, humanizeAiLabels } from "./labels";
import { parseStructuredBriefing, type StructuredRaceBriefing } from "./raceBriefing";

/** Published Stayblz AI plan. A different amount from the API replaces this. */
export const AI_PRICE = "$19/month";
export const AI_INCLUDED_RUNS = 100;
export const AI_OVERAGE = "$0.25";
export const AI_BILLING = `/billing/methods?returnTo=${encodeURIComponent("/billing?stayblzAi=1")}`;

export const TOOLS = [
  {
    id: "barn-copilot",
    label: "Barn Copilot",
    endpoint: "/api/ai/barn-copilot",
    summary: "Draft a barn note from entries, invoices, nomination deadlines, or a horse Stayblz already tracks.",
  },
  {
    id: "sale-hip",
    label: "Sale Hip Scout",
    endpoint: "/api/ai/sale-hip",
    summary: "Read one catalog hip. The note stays a draft until you check the page, the vet, and the papers yourself.",
  },
  {
    id: "stallion-match",
    label: "Stallion Match",
    endpoint: "/api/ai/stallion-match",
    summary: "Pick a mare and compare ranked stallion matches. Mating notes are not a breeding recommendation.",
  },
  {
    id: "race-briefing",
    label: "Race Briefing",
    endpoint: "/api/ai/race-briefing",
    summary: "A short briefing for a race or a horse on the card. It does not pick a winner.",
  },
  {
    id: "note-to-invoice",
    label: "Note-to-Invoice Draft",
    endpoint: "/api/ai/note-to-invoice",
    summary: "Turn a plain note into itemized draft lines. You review every line before a bill is saved or sent.",
  },
  {
    id: "listing",
    label: "Listing & Syndicate Writer",
    endpoint: "/api/ai/listing",
    summary: "Draft a sale listing or a syndicate update. Nothing is published until you post it yourself.",
  },
] as const;

export type ToolId = (typeof TOOLS)[number]["id"];

export function toolById(id: string | null | undefined): (typeof TOOLS)[number] | null {
  return TOOLS.find((tool) => tool.id === id) ?? null;
}

export type AiFeatureUse = { id: string; label: string; runs: number };

export type AiUsage = {
  used: number | null;
  included: number | null;
  remaining: number | null;
  overage: number | null;
  cycle: string;
  features: AiFeatureUse[];
};

export type AiStatus = {
  available: boolean;
  configured: boolean | null;
  subscribed: boolean;
  complimentary: boolean;
  hasConsent: boolean;
  hasPaymentMethod: boolean | null;
  consentText: string;
  consentVersion: string;
  priceLabel: string;
  includedRuns: number;
  overageLabel: string;
  usage: AiUsage | null;
};

export const AI_LINE_CATEGORIES = ["training", "board", "vet", "farrier", "transport", "race_fees", "jockey", "supplies", "breeding", "sale", "other", "credit"] as const;
export type AiLineCategory = (typeof AI_LINE_CATEGORIES)[number];
export type AiLine = { description: string; quantity: string; price: string; unitCents: number; lineCents: number; category: AiLineCategory };

const AI_LINE_CATEGORY_SET = new Set<string>(AI_LINE_CATEGORIES);

/** Map a drafted line type onto a barn charge category. Unknown values become Other. */
export function aiLineCategory(value: unknown): AiLineCategory {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return AI_LINE_CATEGORY_SET.has(raw) ? (raw as AiLineCategory) : "other";
}

export type StallionMatch = {
  stallionId: string;
  name: string;
  farm: string;
  studFee: string;
  fitScore: string;
  reasoning: string[];
};

export type AiAction = { label: string; href: string; prompt: string };

export type RaceBrief = {
  keyContenders: string[];
  paceScenario: string;
  valueAngles: string[];
  watchouts: string[];
  pending: string;
};

export type AiFact = { label: string; value: string; source: string };

export type AiResult = {
  title: string;
  summary: string;
  sections: { label: string; body: string }[];
  bullets: string[];
  highlights: string[];
  facts: AiFact[];
  sources: string[];
  lines: AiLine[];
  warnings: string[];
  matches: StallionMatch[];
  actions: AiAction[];
  race: RaceBrief | null;
  briefing: StructuredRaceBriefing | null;
  usage: AiUsage | null;
  factsOnly: boolean;
  degraded?: boolean;
  notice?: string;
};

export const HUB_TOOLS = ["note-to-invoice", "barn-copilot", "sale-hip", "stallion-match"] as const;
export type HubToolId = (typeof HUB_TOOLS)[number];

export function isHubTool(id: string | null | undefined): id is HubToolId {
  return HUB_TOOLS.includes(id as HubToolId);
}

export function hasSuite(status: AiStatus | null): boolean {
  if (!status) return false;
  if (status.complimentary) return true;
  if (!status.available) return false;
  return status.subscribed && status.hasConsent;
}

type HttpError = { status?: number; code?: string; details?: { code?: unknown } };

function httpError(error: unknown): HttpError | null {
  if (!error || typeof error !== "object") return null;
  return error as HttpError;
}

export function paymentRequired(error: unknown): boolean {
  const err = httpError(error);
  if (!err || err.status !== 402) return false;
  const code = String(err.code ?? err.details?.code ?? "").toUpperCase();
  return code === "PAYMENT_METHOD_REQUIRED";
}

function errorCode(error: unknown): string {
  const err = httpError(error);
  if (!err) return "";
  return String(err.code ?? err.details?.code ?? "").trim().toLowerCase();
}

/** A workflow route is absent. A 404 for a missing horse or another real miss is not this. */
export function isMissingRoute(error: unknown): boolean {
  const err = httpError(error);
  if (!err) return false;
  if (err.status === 501) return true;
  return errorCode(error) === "route_not_found";
}

/** The feature route is absent or not serving yet. One quiet check is enough. */
export function isNotReady(error: unknown): boolean {
  const status = httpError(error)?.status;
  return status === 404 || status === 501 || status === 503;
}

export function isUnconfigured(error: unknown): boolean {
  const err = httpError(error);
  if (!err) return false;
  const code = String(err.code ?? err.details?.code ?? "").toLowerCase();
  if (code === "ai_unavailable" || code === "model_unconfigured" || code === "model_key_missing") return true;
  return err.status === 503;
}

export const UNCONFIGURED_COPY = "The Stayblz AI model key isn't configured yet. Nothing was generated.";
export const MISSING_WORKFLOW_COPY = "This Stayblz AI workflow isn't on this server yet. Nothing was generated.";

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function moneyFromCents(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function priceLabel(cents: number | null, formatted: string): string {
  if (cents === 1900) return AI_PRICE;
  if (/\$\s*19(?:\.00)?\s*\/\s*month/i.test(formatted)) return AI_PRICE;
  if (formatted) return formatted;
  if (cents != null) return `${moneyFromCents(cents)}/month`;
  return AI_PRICE;
}

export function overageLabel(cents: number | null, formatted: string): string {
  if (cents === 25) return AI_OVERAGE;
  if (/\$\s*0?\.25/.test(formatted)) return AI_OVERAGE;
  if (formatted) return formatted;
  if (cents != null) return moneyFromCents(cents);
  return AI_OVERAGE;
}

export function parseUsage(value: unknown): AiUsage | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.usage) ?? root;
  const used = num(obj.used ?? obj.runsUsed ?? obj.usedRuns ?? obj.creditsUsed);
  const included = num(obj.included ?? obj.includedRuns ?? obj.includedCredits);
  const remaining = num(obj.remaining ?? obj.remainingRuns ?? obj.creditsRemaining);
  const overage = num(obj.overage ?? obj.overageRuns);
  const cycle = text(obj.cycle ?? obj.cycleLabel ?? obj.period);
  const rawFeatures = obj.byFeature ?? obj.features ?? obj.breakdown ?? obj.perFeature ?? obj.featureUsage ?? (obj !== root ? root.byFeature : undefined);
  const features: AiFeatureUse[] = [];
  const pushFeature = (id: string, given: string, runs: number | null) => {
    const label = given && given !== id ? humanizeAiLabel(given) : humanizeAiLabel(id);
    if (!label || runs == null) return;
    features.push({ id: id || label, label, runs });
  };
  if (Array.isArray(rawFeatures)) {
    for (const row of rawFeatures) {
      const item = record(row);
      if (!item) continue;
      pushFeature(text(item.feature ?? item.id ?? item.tool ?? item.key), text(item.label), num(item.runs ?? item.count ?? item.used ?? item.creditsUsed));
    }
  } else {
    const bag = record(rawFeatures);
    if (bag) {
      for (const [key, value] of Object.entries(bag)) {
        const item = record(value);
        if (item) pushFeature(text(item.feature ?? item.id ?? item.tool ?? item.key) || key, text(item.label), num(item.runs ?? item.count ?? item.used ?? item.creditsUsed ?? value));
        else pushFeature(key, "", num(value));
      }
    }
  }
  if (used == null && included == null && remaining == null && overage == null && !cycle && !features.length) return null;
  return { used, included, remaining, overage, cycle, features };
}

export function parseStatus(value: unknown): AiStatus | null {
  const obj = record(value);
  if (!obj) return null;
  const body = record(obj.status) ?? obj;
  const priceCents = num(body.priceCents);
  const overageCents = num(body.overageCents ?? body.extraRunCents);
  const included = num(body.includedRuns);
  return {
    available: body.available === false ? false : true,
    configured: typeof body.configured === "boolean" ? body.configured : null,
    subscribed: body.subscribed === true || body.hasAccess === true,
    complimentary: body.complimentary === true,
    hasConsent: Boolean(body.hasConsent ?? body.consented ?? body.consent),
    hasPaymentMethod: typeof body.hasPaymentMethod === "boolean" ? body.hasPaymentMethod : null,
    consentText: text(body.consentText),
    consentVersion: text(body.consentVersion),
    priceLabel: priceLabel(priceCents, text(body.priceFormatted ?? body.priceLabel)),
    includedRuns: included ?? AI_INCLUDED_RUNS,
    overageLabel: overageLabel(overageCents, text(body.overageFormatted ?? body.overageLabel)),
    usage: usageFromStatus(body),
  };
}

function usageFromStatus(body: Record<string, unknown>): AiUsage | null {
  if (body.usage) return parseUsage(body.usage);
  if (body.used == null && body.runsUsed == null && body.creditsUsed == null && body.byFeature == null && body.features == null && body.breakdown == null) return null;
  return parseUsage({
    used: body.used ?? body.runsUsed ?? body.creditsUsed,
    included: body.included ?? body.includedRuns ?? body.includedCredits,
    remaining: body.remaining ?? body.remainingRuns ?? body.creditsRemaining,
    overage: body.overage ?? body.overageRuns,
    cycle: body.cycle ?? body.cycleLabel,
    byFeature: body.byFeature ?? body.features ?? body.breakdown ?? body.perFeature ?? body.featureUsage,
  });
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const row of value) {
    const line = text(row) || text(record(row)?.text);
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

function priceInput(cents: number): string {
  return (Math.abs(cents) / 100).toFixed(2);
}

function parseLine(value: unknown): AiLine | null {
  const row = record(value);
  if (!row) return null;
  const description = text(row.description ?? row.label ?? row.name);
  if (!description) return null;
  const quantity = num(row.quantity);
  const rawCents = num(row.unitCents ?? row.unitPriceCents ?? row.amountCents ?? row.priceCents) ?? 0;
  const category = aiLineCategory(row.category);
  // Credit is a signed amount on the server. The editor stores the credit as a positive price and subtracts it.
  const cents = category === "credit" ? Math.abs(rawCents) : Math.max(0, rawCents);
  const qty = quantity != null && quantity > 0 ? quantity : 1;
  const unitCents = Math.round(cents);
  return {
    description,
    quantity: String(qty),
    price: priceInput(unitCents),
    unitCents,
    lineCents: Math.round(unitCents * qty),
    category,
  };
}

function parseMatch(value: unknown): StallionMatch | null {
  const row = record(value);
  if (!row) return null;
  const nested = record(row.stallion);
  const name = text(row.stallionName ?? row.name ?? nested?.name);
  if (!name) return null;
  const feeCents = num(row.studFeeCents ?? row.feeCents ?? nested?.fee);
  const feeText = text(row.studFee ?? row.fee ?? row.feeLabel);
  const score = num(row.fitScore ?? row.score ?? row.fit);
  const reasoning = stringList(row.reasoning ?? row.reasons ?? row.why);
  return {
    stallionId: text(row.stallionId ?? row.id ?? nested?.id),
    name,
    farm: text(row.farm ?? row.farmName ?? nested?.farm),
    studFee: feeText || (feeCents != null ? moneyFromCents(feeCents) : ""),
    fitScore: score != null ? String(score) : text(row.fitScore ?? row.score),
    reasoning,
  };
}

function parseAction(value: unknown): AiAction | null {
  if (typeof value === "string" && value.trim()) return { label: value.trim(), href: "", prompt: value.trim() };
  const row = record(value);
  if (!row) return null;
  const label = text(row.label ?? row.title ?? row.text ?? row.action);
  if (!label) return null;
  const href = text(row.href ?? row.path ?? row.to);
  return { label, href: href.startsWith("/") ? href : "", prompt: text(row.prompt ?? row.query) || label };
}

function raceList(value: unknown): string[] {
  if (typeof value === "string" && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const row of value) {
    const direct = text(row) || text(record(row)?.text);
    if (direct) {
      if (!lines.includes(direct)) lines.push(direct);
      continue;
    }
    const item = record(row);
    if (!item) continue;
    const name = text(item.horseName ?? item.name ?? item.horse);
    const note = text(item.note ?? item.reasoning ?? item.why ?? item.body);
    const line = [name, note].filter(Boolean).join(" — ");
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

function parseRace(obj: Record<string, unknown>): RaceBrief | null {
  const keyContenders = raceList(obj.keyContenders ?? obj.contenders);
  const paceScenario = text(obj.paceScenario ?? obj.pace);
  const valueAngles = raceList(obj.valueAngles);
  const watchouts = raceList(obj.watchouts ?? obj.watchOuts);
  const pending = text(obj.pending ?? obj.ppNote ?? obj.formNote);
  const missing = obj.ppsOnFile === false || obj.pastPerformances === false || /not on file|no past performance|pps? (are )?not/i.test(pending);
  if (!keyContenders.length && !paceScenario && !valueAngles.length && !watchouts.length && !pending && !missing) return null;
  return {
    keyContenders,
    paceScenario,
    valueAngles,
    watchouts,
    pending: pending || (missing ? "Past performances aren't on file for this race." : ""),
  };
}

export function parseResult(value: unknown): AiResult | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.result) ?? record(root.draft) ?? root;
  const headline = text(obj.headline);
  const title = text(obj.title) || (/^draft for review\.?$/i.test(headline) ? "" : headline) || text(obj.nameLine);
  const summary = text(obj.summary ?? obj.explanation ?? obj.briefing ?? obj.answer ?? obj.description ?? obj.body ?? obj.text ?? obj.draftText);
  const sections: AiResult["sections"] = [];
  const rawSections = obj.sections ?? obj.blocks;
  if (Array.isArray(rawSections)) {
    for (const row of rawSections) {
      const item = record(row);
      if (!item) continue;
      const body = text(item.body ?? item.text ?? item.content);
      const label = humanizeAiLabel(text(item.label ?? item.heading ?? item.title));
      if (!body && !label) continue;
      sections.push({ label, body });
    }
  }
  for (const [label, value] of [
    ["Pedigree", obj.pedigree],
    ["Breeding future", obj.breedingFutureLabel],
    ["Strengths", obj.strengths],
    ["Value versus tag", obj.valueVersusTag],
    ["Risks", obj.risks],
    ["Risks", obj.riskFlags],
    ["Angles", obj.angles],
    ["Sale history", obj.saleHistory ?? obj.salesHistory],
  ] as const) {
    const body = typeof value === "string" ? value.trim() : stringList(value).join("\n");
    if (body) sections.push({ label, body });
  }
  const bullets: string[] = [];
  const rawBullets = obj.bullets ?? obj.points ?? obj.notes;
  if (Array.isArray(rawBullets)) {
    for (const row of rawBullets) {
      const line = text(row) || text(record(row)?.text);
      if (line) bullets.push(line);
    }
  }
  if (Array.isArray(obj.angles)) {
    for (const row of obj.angles) {
      const line = text(row);
      if (line && !bullets.includes(line)) bullets.push(line);
    }
  }
  const highlights = stringList(obj.highlights);
  const facts: AiFact[] = [];
  const rawFacts = obj.facts ?? obj.publicFacts ?? obj.public_facts;
  if (Array.isArray(rawFacts)) {
    for (const row of rawFacts) {
      const item = record(row);
      if (!item) continue;
      const label = humanizeAiLabel(text(item.label ?? item.field ?? item.name));
      const value = text(item.value ?? item.text ?? item.fact);
      const source = text(item.source ?? item.from ?? item.origin);
      if (!label && !value) continue;
      facts.push({ label: label || "Fact", value, source });
    }
  }
  const sources = stringList(obj.sources);
  for (const fact of facts) {
    if (fact.source && !sources.includes(fact.source)) sources.push(fact.source);
  }
  const lines: AiLine[] = [];
  const rawLines = obj.lines ?? obj.items;
  if (Array.isArray(rawLines)) {
    for (const row of rawLines) {
      const line = parseLine(row);
      if (line) lines.push(line);
    }
  }
  const warnings = humanizeAiLabels([...stringList(obj.warnings), ...stringList(obj.notChecked)]);
  const matches: StallionMatch[] = [];
  const rawMatches = obj.matches ?? root.matches;
  if (Array.isArray(rawMatches)) {
    for (const row of rawMatches) {
      const match = parseMatch(row);
      if (match) matches.push(match);
    }
  }
  const actions: AiAction[] = [];
  const rawActions = obj.suggestedActions ?? root.suggestedActions;
  if (Array.isArray(rawActions)) {
    for (const row of rawActions) {
      const action = parseAction(row);
      if (action) actions.push(action);
    }
  }
  const race = parseRace(obj) ?? parseRace(root);
  const briefing = parseStructuredBriefing(root);
  const usage = parseUsage(root.usage ?? obj.usage);
  const degraded =
    root.degraded === true ||
    obj.degraded === true ||
    root.degraded === 1 ||
    obj.degraded === 1 ||
    /^(?:true|1|yes|degraded)$/i.test(String(root.degraded ?? obj.degraded ?? "").trim());
  const notice =
    text(root.notice) ||
    text(obj.notice) ||
    text(root.degradedNotice) ||
    text(obj.degradedNotice) ||
    text(root.degradedMessage) ||
    text(obj.degradedMessage) ||
    "";
  if (!title && !summary && !sections.length && !bullets.length && !highlights.length && !facts.length && !lines.length && !warnings.length && !matches.length && !actions.length && !race && !briefing?.structured && !degraded) return null;
  const factsOnly = root.factsOnly === true || obj.factsOnly === true || root.facts_only === true || obj.facts_only === true || briefing?.factsOnly === true;
  return { title, summary, sections, bullets, highlights, facts, sources, lines, warnings, matches, actions, race, briefing, usage, factsOnly, degraded, notice };
}

/** A race briefing must show a draft, not an empty card with only the disclosure. */
export function briefingHasVisibleContent(result: AiResult): boolean {
  if (result.briefing?.structured) return true;
  if (result.degraded && (result.notice || result.summary || result.title)) return true;
  if (result.title || result.summary || result.sections.length || result.bullets.length || result.warnings.length) return true;
  const race = result.race;
  return Boolean(race && (race.pending || race.paceScenario || race.keyContenders.length || race.valueAngles.length || race.watchouts.length));
}

export function resultText(result: AiResult): string {
  const parts = [
    result.title,
    result.summary,
    ...result.sections.map((section) => (section.label ? `${section.label}\n${section.body}` : section.body)),
    ...result.highlights,
    ...result.facts.map((fact) => [fact.label, fact.value, fact.source].filter(Boolean).join(" · ")),
    ...result.sources,
    ...result.bullets,
    ...result.matches.map((match) => [match.name, match.farm, match.studFee, match.fitScore, ...match.reasoning].filter(Boolean).join(" · ")),
    ...result.lines.map((line) => [line.description, line.quantity ? `qty ${line.quantity}` : "", line.price ? `$${line.price}` : ""].filter(Boolean).join(" · ")),
    ...result.warnings,
    "Not checked.",
  ].filter(Boolean);
  return parts.join("\n\n");
}

export function cleanPrefill(prefill: Record<string, string> | undefined): Record<string, string> {
  const next: Record<string, string> = {};
  if (!prefill) return next;
  for (const [key, value] of Object.entries(prefill)) {
    const trimmed = value.trim().slice(0, 2000);
    if (trimmed) next[key] = trimmed;
  }
  return next;
}

export function aiHref(tool: ToolId, prefill: Record<string, string> = {}): string {
  const next = cleanPrefill(prefill);
  if (tool === "stallion-match") {
    const params = new URLSearchParams({ tool });
    for (const [key, value] of Object.entries(next)) {
      if (key === "source" || key === "note") continue;
      params.set(key, value.slice(0, 180));
    }
    return `/ai?${params.toString()}`;
  }
  if (tool === "note-to-invoice") return "/workspace/billing/invoices/new?from=note";
  if (tool === "barn-copilot") return "/dashboard?ask=1";
  if (tool === "listing") return "/marketplace";
  if (tool === "sale-hip") {
    const saleId = next.saleId?.trim();
    const hipId = next.hipId?.trim();
    if (saleId && hipId) return `/auctions/${encodeURIComponent(saleId)}?hip=${encodeURIComponent(hipId)}`;
    if (saleId) return `/auctions/${encodeURIComponent(saleId)}`;
    return "/auctions";
  }
  if (tool === "race-briefing") {
    const params = new URLSearchParams();
    if (next.track) params.set("track", next.track);
    const race = next.raceNumber || next.race;
    if (race && /^\d+$/.test(race)) params.set("race", race);
    if (next.date) params.set("date", next.date);
    if (next.horse) params.set("horse", next.horse);
    if (next.raceId) params.set("raceId", next.raceId);
    if (next.meeting) params.set("meeting", next.meeting);
    if (next.meetingId) params.set("meetingId", next.meetingId);
    params.set("briefing", "1");
    return `/stayblz-data?${params.toString()}`;
  }
  return "/billing?stayblzAi=1";
}
