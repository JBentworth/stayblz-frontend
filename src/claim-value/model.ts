/**
 * Saved Claim Game value for a public horse.
 * The server owns the record. This module only reads what that response sends.
 * See docs/claim-value.md.
 */

export type ClaimFact = { label: string; value: string; unchecked: boolean };
export type ClaimRisk = { label: string; tone: "caution" | "muted" };

export type ClaimValueView = {
  horseName: string;
  /** Sire × Dam (Dam Sire), from the fields the record actually sent. */
  pedigree: string;
  sexLine: string;
  gelding: boolean;
  facts: ClaimFact[];
  risks: ClaimRisk[];
  whyValue: string;
  savedLabel: string;
};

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
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return null;
}

function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}

function times(ratio: number): string {
  const digits = Number.isInteger(ratio) ? 0 : 1;
  return `${ratio.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}× the tag`;
}

function savedLabel(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const label = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" }).format(date);
  return `Saved ${label}`;
}

function pedigreeOf(sire: string, dam: string, damSire: string): string {
  const cross = sire && dam ? `${sire} × ${dam}` : sire || dam;
  if (damSire && cross) return `${cross} (${damSire})`;
  return cross;
}

function sexWords(sex: string, gelding: boolean): { line: string; gelding: boolean } {
  if (gelding) return { line: "GELDING — NO BREEDING FUTURE", gelding: true };
  const word = sex.toLowerCase();
  if (!word) return { line: "Sex not checked", gelding: false };
  if (word === "colt") return { line: "COLT — breeding future", gelding: false };
  if (word === "filly") return { line: "FILLY — breeding future", gelding: false };
  if (word === "mare") return { line: "MARE — breeding future", gelding: false };
  if (word === "horse" || word === "entire" || word.includes("entire")) return { line: "ENTIRE HORSE — breeding future", gelding: false };
  if (word === "ridgling") return { line: "RIDGLING", gelding: false };
  return { line: sex, gelding: false };
}

function fact(label: string, value: string, unchecked = false): ClaimFact {
  return { label, value: value || "Not checked", unchecked: unchecked || !value };
}

type BlackType = { state: "text" | "none" | "unchecked"; text: string };

function blackType(node: Record<string, unknown> | null, confirmedKeys: string[], textKeys: string[]): BlackType {
  if (!node) return { state: "unchecked", text: "" };
  const confirmed = confirmedKeys.map((key) => bool(node[key])).find((item) => item != null) ?? null;
  const written = textKeys.map((key) => text(node[key])).find(Boolean) ?? "";
  if (confirmed === true) return { state: "text", text: written || "Listed" };
  if (confirmed === false) return { state: "none", text: "None listed" };
  if (written) return { state: "text", text: written };
  return { state: "unchecked", text: "" };
}

function fromContract(body: Record<string, unknown>): ClaimValueView | null {
  const identity = record(body.identity);
  const pedigree = record(body.pedigree);
  const sex = record(body.sex);
  const evidence = record(body.valueEvidence) ?? record(body.value_evidence);
  const ownNode = record(body.ownBlackType) ?? record(evidence?.ownBlackType) ?? record(evidence?.own_black_type);
  const damNode = record(body.firstDam) ?? record(evidence?.firstDam) ?? record(evidence?.first_dam);
  const earningsNode = record(body.recordAndEarnings) ?? record(evidence?.recordAndEarnings) ?? record(evidence?.record_and_earnings);
  const salesNode = record(body.salesHistory) ?? record(evidence?.salesHistory) ?? record(evidence?.sales_history);
  const risks = record(body.risks) ?? record(body.riskFlags) ?? record(body.risk_flags);
  const vet = record(risks?.vetsList) ?? record(risks?.vets_list);
  const layoff = record(risks?.layoff);
  const scratches = record(risks?.scratchesAndEntryStatus) ?? record(risks?.scratches_and_entry_status);

  const horseName = text(body.horseName ?? body.horse_name ?? identity?.horse);
  const sire = text(body.sire ?? pedigree?.sire ?? identity?.sire);
  const dam = text(body.dam ?? pedigree?.dam);
  const damSire = text(body.damSire ?? body.dam_sire ?? pedigree?.damSire ?? pedigree?.dam_sire);
  const sexValue = text(body.sex ?? sex?.value ?? sex?.pq_sex);
  const breeding = text(body.breedingFuture ?? body.breeding_future ?? sex?.breedingFutureCategory ?? sex?.breeding_future_category);
  const geldingFlag = bool(body.isGelding ?? body.is_gelding ?? sex?.isGelding ?? sex?.is_gelding);
  const gelding = geldingFlag === true || breeding === "gelding" || sexValue.toLowerCase() === "gelding";
  const age = num(body.age ?? body.age2026 ?? body.age_2026 ?? identity?.age_2026 ?? identity?.age);
  const price = num(body.claimingPriceUsd ?? body.claimingPrice ?? body.claiming_price);
  const earnings = num(body.earningsUsd ?? body.earnings_usd ?? earningsNode?.earningsUsd ?? earningsNode?.earnings_usd);
  const earningsRatio = num(body.earningsToTag ?? body.earnings_to_tag ?? body.earningsVsTag);
  const recordLine = text(body.record ?? earningsNode?.record);
  const salePrice = num(body.salePriceUsd ?? body.sale_price_usd ?? salesNode?.maxSalePriceUsd ?? salesNode?.max_sale_price_usd);
  const saleRatio = num(body.saleToTag ?? body.sale_to_tag ?? body.saleVsTag);
  const salesNote = text(body.salesNote ?? body.sales_note ?? salesNode?.salesPq ?? salesNode?.sales_pq ?? salesNode?.catalogSales ?? salesNode?.catalog_sales);
  const salesChecked = bool(body.salesChecked ?? body.sales_checked);
  const salesLooked = salesChecked === true || Boolean(text(salesNode?.lastChecked ?? salesNode?.last_checked_mt));
  const own = blackType(ownNode, ["confirmed"], ["text"]);
  const damBlack = blackType(damNode, ["blackTypeConfirmed", "dam_black_type_confirmed", "confirmed"], ["blackTypeText", "dam_black_type_text", "text"]);
  const damName = text(damNode?.name ?? damNode?.dam_name);
  const whyValue = text(body.whyValue ?? body.why_value);
  const updated = text(body.updatedAt ?? body.updated_at ?? body.cachedAt ?? body.cached_at_mt);

  const hasAny = Boolean(horseName || sire || dam || damSire || sexValue || gelding || age != null || price != null || earnings != null || own.state !== "unchecked" || damBlack.state !== "unchecked" || whyValue);
  if (!hasAny) return null;

  const sexLine = sexWords(gelding ? "gelding" : sexValue, gelding);
  const firstDam = damBlack.state === "text"
    ? [damName, damBlack.text].filter(Boolean).join(": ")
    : damBlack.state === "none"
      ? "None listed"
      : "";
  const salesValue = salePrice != null ? money(salePrice) : salesNote ? salesNote : salesLooked ? "None listed" : "";

  const vetChecked = bool(risks?.vetsListChecked ?? risks?.vets_list_checked ?? vet?.checked);
  const vetOn = bool(risks?.vetsListOn ?? risks?.vets_list_on ?? vet?.onList ?? vet?.on_list);
  const scratched = bool(risks?.scratched ?? scratches?.scratchedOnEntries ?? scratches?.scratched_on_entries);
  const alsoEligible = bool(risks?.alsoEligible ?? risks?.also_eligible ?? scratches?.alsoEligible ?? scratches?.also_eligible);
  const layoffChecked = bool(risks?.layoffChecked ?? risks?.layoff_checked ?? layoff?.checked);
  const longLayoff = bool(risks?.longLayoff ?? risks?.long_layoff ?? layoff?.isLongLayoff ?? layoff?.is_long_layoff);
  const layoffDays = num(risks?.layoffDays ?? risks?.layoff_days ?? layoff?.daysSinceLastStart ?? layoff?.days_since_last_start);

  return {
    horseName,
    pedigree: pedigreeOf(sire, dam, damSire),
    sexLine: sexLine.line,
    gelding: sexLine.gelding,
    facts: [
      fact("Age", age == null ? "" : `${age}yo`),
      fact("Claiming price", price == null ? "" : money(price)),
      fact("Own black type", own.state === "none" ? "None listed" : own.text, own.state === "unchecked"),
      fact("First-dam black type", firstDam, damBlack.state === "unchecked"),
      fact("Earnings", earnings == null ? "" : money(earnings)),
      fact("Earnings vs tag", earningsRatio == null ? "" : times(earningsRatio)),
      fact("Record", recordLine),
      fact("Sales", salesValue, !salesValue),
      fact("Sale vs tag", saleRatio == null ? "" : times(saleRatio)),
    ],
    risks: [
      vetChecked === true && vetOn === true
        ? { label: "On the vet's list", tone: "caution" }
        : vetChecked === true && vetOn === false
          ? { label: "Not on the vet's list", tone: "muted" }
          : { label: "Vet's list not checked", tone: "muted" },
      scratched === true
        ? { label: "Scratched", tone: "caution" }
        : scratched === false
          ? { label: "Not scratched", tone: "muted" }
          : { label: "Scratches not checked", tone: "muted" },
      alsoEligible === true
        ? { label: "Also eligible", tone: "caution" }
        : alsoEligible === false
          ? { label: "Not also eligible", tone: "muted" }
          : { label: "Also-eligible not checked", tone: "muted" },
      layoffChecked !== true
        ? { label: "Layoff not checked", tone: "muted" }
        : longLayoff === true
          ? { label: layoffDays == null ? "Long layoff" : `Long layoff · ${layoffDays}d`, tone: "caution" }
          : { label: layoffDays == null ? "Layoff checked" : `${layoffDays} days since last start`, tone: "muted" },
    ],
    whyValue,
    savedLabel: savedLabel(updated),
  };
}

/** A saved record, or null when the response says nothing is stored. */
export function parseClaimValue(value: unknown): ClaimValueView | null {
  const root = record(value);
  if (!root) return null;
  if (root.saved === false) return null;
  const nested = record(root.claimValue) ?? record(root.record) ?? root;
  return fromContract(nested);
}
