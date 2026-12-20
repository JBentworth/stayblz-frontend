import { parseUsage, type AiUsage } from "../../ai/contract";

export const HIP_ANALYSIS_SECTIONS = [
  { key: "pedigreePageRundown", label: "Pedigree Page Rundown" },
  { key: "raceRecord", label: "Race Record & Where It Raced" },
  { key: "sireAndFee", label: "Sire & Stallion Fee" },
  { key: "dams", label: "1st Dam & 2nd Dam" },
  { key: "estimatedValue", label: "Estimated Value & Why" },
] as const;

export type HipAnalysisSectionKey = (typeof HIP_ANALYSIS_SECTIONS)[number]["key"];

export type HipAnalysisRequest = {
  saleId: string;
  hipId: string;
  hipNumber: string;
  horseName: string;
  sire: string;
  dam: string;
  damsire: string;
  consignor: string;
  year: string;
  sex: string;
  color: string;
  coveringSire: string;
  catalogPageUrl: string;
  catalogPageNumber: string;
  catalogPageText: string;
  saleName?: string;
};

export type HipAnalysisResult = {
  pedigreePageRundown: string;
  raceRecord: string;
  sireAndFee: string;
  dams: string;
  estimatedValue: string;
  estimatedValueWhy: string[];
  warnings: string[];
  usage: AiUsage | null;
};

const TEXT_CAP = 20_000;
const PROMPT_CAP = 2000;

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function stringList(value: unknown): string[] {
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\n+/)
      .map((line) => line.replace(/^[-*•]\s*/, "").trim())
      .filter(Boolean);
  }
  if (!Array.isArray(value)) return [];
  const lines: string[] = [];
  for (const row of value) {
    const line = text(row) || text(record(row)?.text) || text(record(row)?.reason) || text(record(row)?.body);
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

function firstText(bag: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = bag[key];
    const direct = text(value);
    if (direct) return direct;
    const nested = record(value);
    if (nested) {
      const body = text(nested.body ?? nested.text ?? nested.summary ?? nested.content);
      if (body) return body;
    }
    const list = stringList(value);
    if (list.length) return list.join("\n");
  }
  return "";
}

function sectionBody(sections: unknown, labels: string[]): string {
  if (!Array.isArray(sections)) return "";
  for (const row of sections) {
    const item = record(row);
    if (!item) continue;
    const label = text(item.label ?? item.heading ?? item.title).toLowerCase();
    if (!label) continue;
    if (!labels.some((want) => label.includes(want))) continue;
    const body = text(item.body ?? item.text ?? item.content) || stringList(item.bullets ?? item.points).join("\n");
    if (body) return body;
  }
  return "";
}

function headingSlice(source: string, headings: string[], stop: string[]): string {
  const lower = source.toLowerCase();
  let start = -1;
  let headingLength = 0;
  for (const heading of headings) {
    const at = lower.indexOf(heading);
    if (at >= 0 && (start < 0 || at < start)) {
      start = at;
      headingLength = heading.length;
    }
  }
  if (start < 0) return "";
  let end = source.length;
  const from = start + headingLength;
  for (const heading of stop) {
    const at = lower.indexOf(heading, from);
    if (at >= 0 && at < end) end = at;
  }
  return source
    .slice(from, end)
    .replace(/^[:\s#-]+/, "")
    .trim();
}

function parseJsonBlob(value: string): Record<string, unknown> | null {
  const trimmed = value.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return record(JSON.parse(trimmed.slice(start, end + 1)));
  } catch {
    return null;
  }
}

function valueRange(value: string): string {
  const match = value.match(/\$\s*[\d,]+(?:\.\d+)?(?:\s*(?:–|-|to)\s*\$?\s*[\d,]+(?:\.\d+)?)?/i);
  return match ? match[0].replace(/\s+/g, "") : "";
}

function whyFrom(value: string, listed: string[]): string[] {
  if (listed.length) return listed;
  return value
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter((line) => line && !/^\$/.test(line) && !/^estimated value/i.test(line));
}

/** Read a structured hip analysis, including a fallback draft that only returned prose. */
export function parseHipAnalysis(value: unknown): HipAnalysisResult | null {
  const root = record(value);
  if (!root) return null;
  const nested = record(root.result) ?? record(root.draft) ?? record(root.analysis) ?? root;
  const prose = text(nested.answer ?? nested.summary ?? nested.briefing ?? nested.text ?? nested.body ?? root.answer);
  const fromProse = prose ? parseJsonBlob(prose) : null;
  const bag = fromProse ? { ...nested, ...fromProse } : nested;
  const sections = bag.sections ?? bag.blocks ?? root.sections;

  const pedigreePageRundown =
    firstText(bag, ["pedigreePageRundown", "pedigree_page_rundown", "pedigreeRundown", "pedigree", "pageRundown"]) ||
    sectionBody(sections, ["pedigree page", "pedigree rundown", "catalog page"]) ||
    headingSlice(prose, ["pedigree page rundown", "pedigree rundown"], ["race record", "sire & stallion", "sire and stallion", "1st dam", "first dam", "estimated value"]);

  const raceRecord =
    firstText(bag, ["raceRecord", "race_record", "raceRecordAndWhere", "whereItRaced", "form"]) ||
    sectionBody(sections, ["race record", "where it raced", "form"]) ||
    headingSlice(prose, ["race record & where it raced", "race record and where it raced", "race record"], ["sire & stallion", "sire and stallion", "1st dam", "first dam", "estimated value"]);

  const sireAndFee =
    firstText(bag, ["sireAndFee", "sire_and_fee", "sireAndStallionFee", "sireStallionFee", "stallionFee", "sire"]) ||
    sectionBody(sections, ["sire & stallion", "sire and stallion", "stallion fee"]) ||
    headingSlice(prose, ["sire & stallion fee", "sire and stallion fee", "stallion fee"], ["1st dam", "first dam", "estimated value"]);

  const dams =
    firstText(bag, ["dams", "firstAndSecondDam", "first_and_second_dam", "damNotes", "femaleFamily"]) ||
    sectionBody(sections, ["1st dam", "first dam", "2nd dam", "second dam"]) ||
    headingSlice(prose, ["1st dam & 2nd dam", "1st dam and 2nd dam", "first dam"], ["estimated value"]);

  const valueBlock =
    firstText(bag, ["estimatedValue", "estimated_value", "valueRange", "value", "estimate"]) ||
    sectionBody(sections, ["estimated value"]) ||
    headingSlice(prose, ["estimated value & why", "estimated value and why", "estimated value"], []);

  const estimatedValueWhy = whyFrom(
    valueBlock,
    stringList(bag.estimatedValueWhy ?? bag.estimated_value_why ?? bag.valueWhy ?? bag.why ?? bag.reasoning ?? bag.valueReasons),
  );
  const estimatedValue = text(bag.estimatedValueRange ?? bag.valueRange) || valueRange(valueBlock) || valueRange(prose) || valueBlock;

  const warnings = stringList(bag.warnings ?? bag.notChecked ?? root.notChecked);
  const usage = parseUsage(root.usage ?? bag.usage);

  if (!pedigreePageRundown && !raceRecord && !sireAndFee && !dams && !estimatedValue && !estimatedValueWhy.length && !prose) return null;

  return {
    pedigreePageRundown: pedigreePageRundown || prose,
    raceRecord,
    sireAndFee,
    dams,
    estimatedValue,
    estimatedValueWhy,
    warnings,
    usage,
  };
}

export function hipAnalysisPayload(input: HipAnalysisRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  const put = (key: string, value: string) => {
    const trimmed = value.trim();
    if (trimmed) body[key] = trimmed;
  };
  put("saleId", input.saleId);
  put("hipId", input.hipId);
  put("hipNumber", input.hipNumber);
  put("hip", input.hipNumber);
  put("horseName", input.horseName);
  put("horse", input.horseName);
  put("sire", input.sire);
  put("dam", input.dam);
  put("damsire", input.damsire);
  put("damSire", input.damsire);
  put("consignor", input.consignor);
  put("year", input.year);
  put("sex", input.sex);
  put("color", input.color);
  put("coveringSire", input.coveringSire);
  put("catalogPageUrl", input.catalogPageUrl);
  put("catalogPageNumber", input.catalogPageNumber);
  put("saleName", input.saleName ?? "");
  put("sale", input.saleName ?? "");
  const pageText = input.catalogPageText.trim().slice(0, TEXT_CAP);
  if (pageText) body.catalogPageText = pageText;
  body.source = "hip-detail";
  return body;
}

function factLine(label: string, value: string): string {
  return value.trim() ? `${label}: ${value.trim()}` : "";
}

/** Stayblz AI barn-copilot accepts a 2,000-character prompt. Keep the five sections and as much page text as fits. */
export function hipAnalysisFallbackPrompt(input: HipAnalysisRequest): string {
  const facts = [
    factLine("Sale", input.saleName ?? ""),
    factLine("Hip", input.hipNumber),
    factLine("Horse", input.horseName),
    factLine("Sire", input.sire),
    factLine("Dam", input.dam),
    factLine("Broodmare sire", input.damsire),
    factLine("Consignor", input.consignor),
    factLine("Year", input.year),
    factLine("Sex", input.sex),
    factLine("Color", input.color),
    factLine("Covering sire", input.coveringSire),
    factLine("Catalog page", input.catalogPageNumber),
    factLine("Catalog URL", input.catalogPageUrl),
  ]
    .filter(Boolean)
    .join(". ");
  const lead =
    "Bloodstock hip analysis from the catalog page. Use only the facts and catalogPageText. Do not invent a race, fee, or price. If a fact is missing, say it is not on the page. Return JSON with keys pedigreePageRundown, raceRecord, sireAndFee, dams, estimatedValue, estimatedValueWhy (array). Sections: Pedigree Page Rundown; Race Record & Where It Raced; Sire & Stallion Fee; 1st Dam & 2nd Dam; Estimated Value & Why. ";
  const room = Math.max(0, PROMPT_CAP - lead.length - facts.length - 24);
  const page = input.catalogPageText.trim().slice(0, room);
  const prompt = `${lead}${facts}${page ? ` catalogPageText: ${page}` : ""}`.trim();
  return prompt.slice(0, PROMPT_CAP);
}

export function hipAnalysisRouteMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { status?: number; code?: string; message?: string; details?: { code?: unknown } };
  if (err.status === 404 || err.status === 501) return true;
  const code = String(err.code ?? err.details?.code ?? "").toLowerCase();
  const message = typeof err.message === "string" ? err.message : "";
  return err.status === 400 && (code === "workflow_required" || /workflow/i.test(message));
}

