/**
 * Saved Claim Game value from GET /api/public/horses/:id/claim-value.
 * The server owns the record. Ratios are not calculated here.
 * See docs/claim-value.md and backend docs/claim-value-profile.md.
 */
import { formatSales } from "../share/horseDisplay";

export type ClaimFact = { label: string; value: string; unchecked: boolean };
export type ClaimRisk = { label: string; tone: "caution" | "muted" };

export type ClaimEntryView = {
  id: string;
  when: string;
  raceDate: string;
  lastStartDate: string;
  facts: ClaimFact[];
  whyValue: string;
  risks: ClaimRisk[];
  notChecked: string[];
};

export type ClaimValueView = {
  horseName: string;
  nameLine: string;
  pedigree: string;
  sexLine: string;
  breedingFutureLabel: string;
  gelding: boolean;
  age: string;
  savedLabel: string;
  reportGenerated: string;
  followPath: string;
  notChecked: string[];
  entries: ClaimEntryView[];
};

export type ParsedClaimValue =
  | { kind: "unavailable" }
  | { kind: "empty"; horseName: string; notChecked: string[] }
  | { kind: "ready"; value: ClaimValueView };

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

function bool(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  return null;
}

function lines(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const row of value) {
    const line = text(row);
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}

function savedLabel(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const label = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" }).format(date);
  return `Saved ${label}`;
}

function fact(label: string, value: string): ClaimFact {
  const shown = value.trim();
  const unchecked = !shown || /^not checked$/i.test(shown);
  return { label, value: shown || "Not checked", unchecked };
}

function blackStatus(node: Record<string, unknown> | null, name = ""): string {
  if (!node) return "";
  const status = text(node.status);
  const written = text(node.text);
  const confirmed = bool(node.confirmed);
  const line = status || written;
  if (!line || /^not checked$/i.test(line)) return "";
  if (confirmed === false && !written) return "None listed";
  return name && line ? `${name}: ${line}` : line;
}

function salesLine(node: Record<string, unknown> | null): string {
  if (!node) return "";
  const note = [text(node.salesPq), text(node.catalogSales)].filter(Boolean).join(" · ");
  const price = num(node.maxSalePriceUsd);
  const amount = price == null ? "" : money(price);
  return formatSales([note, amount].filter(Boolean).join(" · "));
}

function layoffRisk(value: unknown, days: number | null): ClaimRisk {
  if (value === true) return { label: days == null ? "Long layoff" : `Long layoff · ${days}d`, tone: "caution" };
  if (typeof value === "string" && value.trim()) {
    const line = /^not checked$/i.test(value.trim()) ? "Long layoff: Not checked" : value.trim();
    return { label: line, tone: "muted" };
  }
  if (value === false) return { label: days == null ? "Not a long layoff" : `${days} days since last start`, tone: "muted" };
  return { label: "Long layoff: Not checked", tone: "muted" };
}

function entryView(value: unknown, index: number): ClaimEntryView | null {
  const row = record(value);
  if (!row) return null;
  const own = record(row.ownBlackType);
  const dam = record(row.firstDamBlackType);
  const sales = record(row.salesHistory);
  const vet = record(row.vetsList);
  const price = num(row.claimingPrice);
  const when = [text(row.trackName), text(row.raceDate), num(row.raceNumber) != null ? `Race ${num(row.raceNumber)}` : "", text(row.tier)].filter(Boolean).join(" · ");
  const risks: ClaimRisk[] = [];
  const addRisk = (risk: ClaimRisk) => {
    const label = /^also[\s-]*eligible$/i.test(risk.label.trim()) ? "Also eligible" : risk.label.trim();
    if (!label || risks.some((item) => item.label.toLowerCase() === label.toLowerCase())) return;
    risks.push({ ...risk, label });
  };
  lines(row.riskFlags).forEach((label) => addRisk({ label, tone: "caution" }));
  if (row.scratched === true) addRisk({ label: "Scratched", tone: "caution" });
  if (row.alsoEligible === true) addRisk({ label: "Also eligible", tone: "caution" });
  addRisk(layoffRisk(row.longLayoff, num(row.layoffDays)));
  const vetStatus = text(vet?.status);
  if (vetStatus) addRisk({ label: /^not checked$/i.test(vetStatus) ? "Vet's list: Not checked" : `Vet's list: ${vetStatus}`, tone: vet?.onList === true ? "caution" : "muted" });
  else addRisk({ label: "Vet's list: Not checked", tone: "muted" });
  return {
    id: text(row.id) || `entry-${index}`,
    when,
    raceDate: text(row.raceDate),
    lastStartDate: text(row.lastStartDate),
    facts: [
      fact("Claiming price", price == null ? "" : money(price)),
      fact("Own black type", blackStatus(own)),
      fact("First-dam black type", blackStatus(dam, text(dam?.damName))),
      fact("Record", text(row.record)),
      fact("Earnings vs tag", text(row.earningsComparedWithTag)),
      fact("Sales", salesLine(sales)),
      fact("Sale vs tag", text(row.saleComparedWithTag)),
    ],
    whyValue: text(row.whyValue),
    risks,
    notChecked: lines(row.notChecked),
  };
}

function ready(body: Record<string, unknown>): ClaimValueView {
  const gelding = body.gelding === true;
  const age = num(body.age);
  const follow = text(body.followPath);
  const entries = Array.isArray(body.entries) ? body.entries.map(entryView).filter((item): item is ClaimEntryView => item != null) : [];
  return {
    horseName: text(body.horseName),
    nameLine: text(body.nameLine),
    pedigree: text(body.pedigree),
    sexLine: text(body.sexLine),
    breedingFutureLabel: text(body.breedingFutureLabel) || (gelding ? "GELDING — NO BREEDING FUTURE" : "Not checked"),
    gelding,
    age: age == null ? "" : `${age}yo`,
    savedLabel: savedLabel(text(body.updatedAt)),
    reportGenerated: text(body.reportGenerated),
    followPath: follow.startsWith("/") && !follow.startsWith("//") ? follow : "",
    notChecked: lines(body.notChecked),
    entries,
  };
}

/** The profile response, or null when the payload is not that contract. */
export function parseClaimValue(value: unknown): ParsedClaimValue | null {
  const root = record(value);
  if (!root || !("stored" in root)) return null;
  if (root.stored === false && root.unavailable === true) return { kind: "unavailable" };
  if (root.stored !== true) {
    return { kind: "empty", horseName: text(root.horseName), notChecked: lines(root.notChecked) };
  }
  return { kind: "ready", value: ready(root) };
}
