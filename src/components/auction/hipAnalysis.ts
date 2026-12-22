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

export type HipSaleHistoryRow = {
  horse: string;
  relation: string;
  sale: string;
  year: string;
  price: string;
  sourced: boolean;
};

export type HipAnalysisSource = {
  label: string;
  url: string;
};

export type HipAnalysisResult = {
  pedigreePageRundown: string;
  raceRecord: string;
  sireAndFee: string;
  dams: string;
  estimatedValue: string;
  estimatedValueWhy: string[];
  estimatedValueConfidence: string;
  familySalesHistory: HipSaleHistoryRow[];
  sources: HipAnalysisSource[];
  unsourced: string[];
  pedigreeSourced: boolean;
  raceRecordSourced: boolean;
  sireSourced: boolean;
  damsSourced: boolean;
  valueSourced: boolean;
  gemini: boolean;
  warnings: string[];
  usage: AiUsage | null;
  jobId: string;
  jobStatus: "running" | "done" | "";
  pendingSections: string[];
  tryLater: string;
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

const FIRST_DAM_LABELS = ["1st dam", "first dam"];
const SECOND_DAM_LABELS = ["2nd dam", "second dam"];

function damLabelAt(value: string, labels: string[]): string {
  const lower = value.toLowerCase();
  for (const label of labels) {
    if (lower === label || lower.startsWith(`${label} `) || lower.startsWith(`${label}:`)) return label;
  }
  return "";
}

function dropRepeatedDamLabel(value: string, labels: string[]): string {
  let text = value;
  for (let i = 0; i < 4; i++) {
    const label = damLabelAt(text, labels);
    if (!label) return text;
    let rest = text.slice(label.length).trim();
    if (rest.startsWith(":")) rest = rest.slice(1).trim();
    if (!damLabelAt(rest, labels)) return text;
    text = rest;
  }
  return text;
}

function collapseSecondDamLabels(value: string): string {
  let text = value;
  for (const label of SECOND_DAM_LABELS) {
    let from = 0;
    while (from < text.length) {
      const at = text.toLowerCase().indexOf(label, from);
      if (at < 0) break;
      const before = at === 0 ? " " : text.charAt(at - 1);
      if (before !== " ") {
        from = at + label.length;
        continue;
      }
      const collapsed = dropRepeatedDamLabel(text.slice(at), SECOND_DAM_LABELS);
      text = `${text.slice(0, at)}${collapsed}`;
      from = at + label.length;
    }
  }
  return text;
}

/** Drop a repeated dam label, including "1st dam: 1st dam BH INXS". */
export function formatDamNotes(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  return collapseSecondDamLabels(dropRepeatedDamLabel(text, FIRST_DAM_LABELS)).trim();
}

function labeledDam(label: "1st dam" | "2nd dam", value: string): string {
  const body = formatDamNotes(value);
  if (!body) return "";
  const labels = label === "1st dam" ? FIRST_DAM_LABELS : SECOND_DAM_LABELS;
  return damLabelAt(body, labels) ? body : `${label}: ${body}`;
}

function damsFromBag(bag: Record<string, unknown>): string {
  const direct =
    firstText(bag, ["dams", "firstAndSecondDam", "first_and_second_dam", "damNotes", "femaleFamily"]) ||
    "";
  if (direct) return formatDamNotes(direct);
  const nested = record(bag.dams) ?? record(bag.firstAndSecondDam) ?? record(bag.first_and_second_dam);
  if (!nested) {
    const first = text(bag.firstDam ?? bag.first_dam ?? bag.damNotes);
    const second = text(bag.secondDam ?? bag.second_dam);
    return formatDamNotes([labeledDam("1st dam", first), labeledDam("2nd dam", second)].filter(Boolean).join(" "));
  }
  const first = text(nested.firstDam ?? nested.first_dam ?? nested.dam ?? nested.first);
  const second = text(nested.secondDam ?? nested.second_dam ?? nested.second);
  return formatDamNotes([labeledDam("1st dam", first), labeledDam("2nd dam", second)].filter(Boolean).join(" "));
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
    damsFromBag(bag) ||
    formatDamNotes(sectionBody(sections, ["1st dam", "first dam", "2nd dam", "second dam"])) ||
    formatDamNotes(headingSlice(prose, ["1st dam & 2nd dam", "1st dam and 2nd dam", "first dam"], ["estimated value"]));

  const valueBlock =
    firstText(bag, ["estimatedValue", "estimated_value", "valueRange", "value", "estimate"]) ||
    sectionBody(sections, ["estimated value"]) ||
    headingSlice(prose, ["estimated value & why", "estimated value and why", "estimated value"], []);

  const valueRecord = record(bag.estimatedValue) ?? record(bag.estimated_value);
  const estimatedValueWhy = whyFrom(
    valueBlock,
    stringList(
      bag.estimatedValueWhy ??
        bag.estimated_value_why ??
        valueRecord?.why ??
        bag.valueWhy ??
        bag.why ??
        bag.reasoning ??
        bag.valueReasons,
    ),
  ).slice(0, 4);
  const rangeFromObject = text(valueRecord?.range);
  const estimatedValue =
    shortRange(text(bag.estimatedValueRange ?? bag.valueRange) || rangeFromObject || valueRange(valueBlock) || valueRange(prose)) ||
    shortRange(valueBlock) ||
    valueBlock;

  const familySalesHistory = saleRows(bag.familySalesHistory ?? bag.family_sales_history ?? bag.familySales);
  const sources = citationRows(bag.sources ?? bag.citations ?? root.sources);
  const unsourced = stringList(bag.unsourced ?? root.unsourced);
  const gemini = text(bag.source ?? root.source) === "gemini" || familySalesHistory.length > 0 || sources.length > 0;
  const warnings = stringList(bag.warnings ?? bag.notChecked ?? root.notChecked);
  const usage = parseUsage(root.usage ?? bag.usage);
  const jobId = text(bag.jobId ?? root.jobId);
  const jobStatusRaw = text(bag.jobStatus ?? root.jobStatus);
  const jobStatus = jobStatusRaw === "running" || jobStatusRaw === "done" ? jobStatusRaw : "";
  const pendingSections = stringList(bag.pendingSections ?? root.pendingSections);
  const tryLater = text(bag.tryLater ?? root.tryLater);

  if (!pedigreePageRundown && !raceRecord && !sireAndFee && !dams && !estimatedValue && !estimatedValueWhy.length && !prose && jobStatus !== "running") return null;

  return {
    pedigreePageRundown: pedigreePageRundown || prose,
    raceRecord,
    sireAndFee,
    dams,
    estimatedValue,
    estimatedValueWhy,
    estimatedValueConfidence: confidenceLabel(valueRecord?.confidence ?? bag.estimatedValueConfidence ?? bag.confidence),
    familySalesHistory,
    sources,
    unsourced,
    pedigreeSourced: bag.pedigreeSourced !== false,
    raceRecordSourced: bag.raceRecordSourced !== false,
    sireSourced: bag.sireSourced !== false,
    damsSourced: bag.damsSourced !== false,
    valueSourced: bag.valueSourced !== false,
    gemini,
    warnings,
    usage,
    jobId,
    jobStatus,
    pendingSections,
    tryLater,
  };
}

function shortRange(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 24 && /\$/.test(trimmed)) return trimmed.replace(/\s+/g, "");
  return valueRange(trimmed);
}

function confidenceLabel(value: unknown): string {
  const raw = text(value).toLowerCase();
  if (raw === "high") return "High";
  if (raw === "low") return "Low";
  if (raw === "med" || raw === "medium") return "Medium";
  return "";
}

function salePrice(value: unknown) {
  const raw = text(value);
  if (!raw) return "—";
  if (/^\$/.test(raw) || /rna/i.test(raw)) return raw;
  if (/^\d+(\.\d+)?$/.test(raw)) return `$${Math.round(Number(raw)).toLocaleString("en-US")}`;
  return raw;
}

function saleRows(value: unknown): HipSaleHistoryRow[] {
  if (!Array.isArray(value)) return [];
  const rows: HipSaleHistoryRow[] = [];
  for (const item of value) {
    const row = record(item);
    if (!row) continue;
    const horse = text(row.horse ?? row.name);
    const sale = text(row.sale ?? row.saleName);
    if (!horse && !sale) continue;
    const rna = row.rna === true;
    rows.push({
      horse: horse || "Unnamed",
      relation: text(row.relation) || "family",
      sale: sale || "Sale not named",
      year: text(row.year),
      price: rna ? "RNA" : salePrice(row.price),
      sourced: row.sourced !== false,
    });
    if (rows.length >= 16) break;
  }
  return rows;
}

function citationRows(value: unknown): HipAnalysisSource[] {
  if (!Array.isArray(value)) return [];
  const rows: HipAnalysisSource[] = [];
  for (const item of value) {
    const row = record(item);
    const url = text(row?.url ?? item);
    if (!/^https:\/\//i.test(url) || rows.some((have) => have.url === url)) continue;
    rows.push({ label: text(row?.label) || "Source", url });
    if (rows.length >= 8) break;
  }
  return rows;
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

