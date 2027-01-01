/**
 * My Targets card copy. Empty snapshot fields stay off the card.
 * Nothing here invents a profile, a record, or a black-type line.
 */
import { hasBlackTypeCopy } from "./cardDisplay";
import {
  ageLabel,
  boardPedigree,
  claimTag,
  money,
  profileHref,
  sexLine,
  type ClaimEntry,
} from "./parse";
import { whyPillsFor } from "./picks";
import { formatConnectionPost } from "./postTimeDisplay";
import { stakesGradeFor } from "./cardDisplay";

export type TargetSnapshotRow = {
  id: string;
  label: string;
  value: string;
};

function timesLabel(ratio: number): string {
  const digits = Number.isInteger(ratio) ? 0 : 1;
  return `${ratio.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}× tag`;
}

export function targetProfileHref(entry: ClaimEntry): string {
  return profileHref(entry);
}

export function targetEquibaseUrl(entry: ClaimEntry): string {
  return entry.equibaseUrl || entry.scoutBrief?.equibaseUrl || "";
}

export function targetClaimLabel(entry: ClaimEntry): string {
  if (entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel)) {
    return entry.claimingLabel.trim() || "Not a claiming race";
  }
  const tag = claimTag(entry);
  if (!tag) return "";
  return /^claim\b/i.test(tag) ? tag.toUpperCase() : `CLAIM ${tag}`;
}

export function targetSexAge(entry: ClaimEntry): string {
  const sent = entry.sexAgeLabel.trim();
  if (sent) return sent;
  const sex = (entry.sexLabel || sexLine(entry)).trim();
  const age = ageLabel(entry);
  if (sex && age) return `${sex} — ${age}`;
  return sex || age;
}

export function targetPedigree(entry: ClaimEntry): string {
  return entry.pedigree.trim() || boardPedigree(entry);
}

export function targetRecordLine(entry: ClaimEntry): string {
  const record = entry.recordLine.trim();
  const earnings = entry.earningsUsd != null ? money(entry.earningsUsd) : "";
  const ratio = entry.earningsRatio != null ? timesLabel(entry.earningsRatio) : "";
  return [record, earnings, ratio].filter(Boolean).join(" · ");
}

export function targetSalesLine(entry: ClaimEntry): string {
  const history = entry.salesHistoryText.trim() || entry.saleNote.trim();
  if (history) return history;
  if (entry.salePriceUsd != null && entry.salePriceUsd > 0) {
    const price = money(entry.salePriceUsd);
    return entry.saleRatio != null ? `${price} · ${timesLabel(entry.saleRatio)}` : price;
  }
  return "";
}

export function targetConnectionsLine(entry: ClaimEntry): string {
  const trainer = entry.trainer.trim() ? `Trainer ${entry.trainer.trim()}` : "";
  const jockey = entry.jockey.trim() ? `Jockey ${entry.jockey.trim()}` : "";
  const post = formatConnectionPost(entry.postTimeLocal || entry.postTime);
  return [trainer, jockey, post].filter(Boolean).join(" · ");
}

export function targetValueLine(entry: ClaimEntry): string {
  const parts: string[] = [];
  if (entry.pickScore != null) parts.push(`Pick ${entry.pickScore}`);
  if (entry.valueScore != null) parts.push(`Value ${entry.valueScore}`);
  return parts.join(" · ");
}

export function targetWhyPills(entry: ClaimEntry): string[] {
  const grade = stakesGradeFor(entry);
  const text = [entry.ownBlackTypeText, entry.stakesFinishNote].filter(Boolean).join(" ");
  const textPlaced = /\b(?:2nd|3rd|4th|second|third|placed)\b/i.test(text) && !/\b(?:1st|won|wins|winner)\b/i.test(text);
  const winner = !textPlaced && Boolean(grade && /winner/i.test(grade.counts));
  return whyPillsFor(entry).map((pill) => {
    if (!/^black-type (placed|winner)$/i.test(pill.trim())) return pill;
    if (textPlaced) return "Black-type placed";
    return winner ? "Black-type winner" : "Black-type placed";
  });
}

export function targetWhySummary(entry: ClaimEntry): string {
  return (entry.whySummary || entry.whyValue).trim();
}

/** Snapshot rows that have a value. Null or blank fields are omitted. */
export function targetSnapshotRows(entry: ClaimEntry): TargetSnapshotRow[] {
  const rows: TargetSnapshotRow[] = [
    { id: "sex-age", label: "Sex & age", value: targetSexAge(entry) },
    { id: "pedigree", label: "Pedigree", value: targetPedigree(entry) },
    { id: "record", label: "Record", value: targetRecordLine(entry) },
    { id: "sales", label: "Sales", value: targetSalesLine(entry) },
    { id: "connections", label: "Connections", value: targetConnectionsLine(entry) },
    { id: "value", label: "Value", value: targetValueLine(entry) },
  ];
  return rows.filter((row) => row.value);
}

export function targetHasBlackType(entry: ClaimEntry): boolean {
  return hasBlackTypeCopy(entry);
}

export function targetBlackTypeNotes(entry: ClaimEntry): { id: string; label: string; text: string }[] {
  const notes: { id: string; label: string; text: string }[] = [];
  const own = entry.ownBlackTypeText.trim();
  const dam = (entry.damBlackTypeText || entry.firstDamText).trim();
  if (own) notes.push({ id: "own", label: "Horse", text: own });
  if (dam) notes.push({ id: "dam", label: "Dam", text: dam });
  return notes;
}
