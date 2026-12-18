import type { AiExplainRequest } from "../ai/explain";
import {
  OPTIONAL_CAUTION,
  ageLabel,
  briefVisible,
  money,
  riskChips,
  sexLine,
  uncheckedLabel,
  valueChips,
  type ClaimEntry,
} from "./parse";

/**
 * Ask an existing Stayblz AI route to read one Claim Game card.
 * The live API has no claiming-value route. Race Briefing is used when the card has a horse,
 * a track, a calendar date, and a race number. Otherwise Sale Hip Analyzer gets the same facts in notes.
 * Only fields already on the card are sent. Blank fields are left off.
 */

const NOTE_LIMIT = 2000;
const FORM_TEXT = 500;
const NAME_LIMIT = 80;
const TRACK_LIMIT = 80;
const USE_ONLY = "Use only these lines from this Claim Game card. Do not add a price, a vet finding, a race result, or any horse fact that is not written here.";

type Fact = { key: string; value: string | number | boolean; line: string };

function textFact(facts: Fact[], key: string, value: string, label: string) {
  const trimmed = value.trim();
  if (!trimmed) return;
  facts.push({ key, value: trimmed, line: `${label}: ${trimmed}` });
}

function cardFacts(entry: ClaimEntry): Fact[] {
  const facts: Fact[] = [];
  textFact(facts, "sire", entry.sire, "Sire");
  textFact(facts, "dam", entry.dam, "Dam");
  textFact(facts, "damSire", entry.damSire, "Dam sire");
  textFact(facts, "pedigree", entry.pedigree, "Pedigree");
  textFact(facts, "sex", sexLine(entry), "Sex");
  if (entry.age != null) facts.push({ key: "age", value: entry.age, line: `Age: ${ageLabel(entry)}` });
  textFact(facts, "trainer", entry.trainer, "Trainer");
  textFact(facts, "track", entry.track, "Track");
  textFact(facts, "raceDate", entry.raceDate, "Race date");
  textFact(facts, "raceNumber", entry.raceNumber, "Race number");
  const clock = entry.postTimeLocal || entry.postTime;
  if (clock.trim()) textFact(facts, "postTime", entry.postTimeZone ? `${clock} ${entry.postTimeZone}` : clock, "Post time");
  if (entry.claimingPrice != null) facts.push({ key: "claimingPrice", value: entry.claimingPrice, line: `Claiming price: ${money(entry.claimingPrice)}` });
  textFact(facts, "claimingTag", entry.claimingLabel, "Claiming tag");
  textFact(facts, "tier", entry.tierLabel, "Price tier");
  if (entry.isOptionalClaiming) facts.push({ key: "optionalClaiming", value: true, line: "Optional claiming: yes" });
  if (entry.isOptionalClaiming && entry.optionalClaimNote.trim() && entry.optionalClaimNote !== OPTIONAL_CAUTION) {
    textFact(facts, "optionalClaimNote", entry.optionalClaimNote, "Optional claiming note");
  }
  if (entry.earningsUsd != null) facts.push({ key: "earningsUsd", value: entry.earningsUsd, line: `Earnings: ${money(entry.earningsUsd)}` });
  if (entry.earningsRatio != null) facts.push({ key: "earningsToTag", value: entry.earningsRatio, line: `Earnings to tag: ${entry.earningsRatio}` });
  textFact(facts, "record", entry.recordLine, "Record");
  if (entry.salePriceUsd != null) facts.push({ key: "salePriceUsd", value: entry.salePriceUsd, line: `Sale price: ${money(entry.salePriceUsd)}` });
  if (entry.saleRatio != null) facts.push({ key: "saleToTag", value: entry.saleRatio, line: `Sale price to tag: ${entry.saleRatio}` });
  textFact(facts, "saleNote", entry.saleNote, "Sale note");
  if (entry.ownBlackType) facts.push({ key: "ownBlackType", value: true, line: "Own black type: yes" });
  textFact(facts, "ownBlackTypeText", entry.ownBlackType ? entry.ownBlackTypeText : "", "Own black type");
  if (entry.damBlackType) facts.push({ key: "damBlackType", value: true, line: "Dam black type: yes" });
  textFact(facts, "damBlackTypeText", entry.damBlackType ? entry.damBlackTypeText : "", "Dam black type");
  if (entry.valueScore != null) facts.push({ key: "valueScore", value: entry.valueScore, line: `Value score: ${entry.valueScore}` });
  textFact(facts, "whyValue", entry.whyValue, "Why value");
  if (entry.standout) facts.push({ key: "standout", value: true, line: "Standout: yes" });
  if (entry.layoffDays != null) facts.push({ key: "layoffDays", value: entry.layoffDays, line: `Days since last start: ${entry.layoffDays}` });
  if (entry.vetListChecked === true) facts.push({ key: "vetsListChecked", value: true, line: "Vet's list checked: yes" });
  if (entry.vetListChecked === false) facts.push({ key: "vetsListChecked", value: false, line: "Vet's list checked: no" });
  if (entry.salesChecked) facts.push({ key: "salesChecked", value: true, line: "Sales checked: yes" });
  if (entry.vetChecked) facts.push({ key: "vetChecked", value: true, line: "Vet checked: yes" });
  const shown = [
    ...valueChips(entry).map((chip) => (chip.detail ? `${chip.label}: ${chip.detail}` : chip.label)),
    ...riskChips(entry).map((chip) => chip.label),
  ].join(" · ");
  textFact(facts, "shownOnCard", shown, "Shown on this card");
  textFact(facts, "checks", uncheckedLabel(entry.salesChecked, entry.vetChecked), "Checks");
  const brief = briefVisible(entry.scoutBrief) ? entry.scoutBrief : null;
  if (brief) {
    textFact(facts, "summaryNotes", brief.summaryNotes, "Scout summary");
    textFact(facts, "blackTypeNotes", brief.blackTypeNotes, "Black type notes");
    textFact(facts, "sireBookNotes", brief.sireBookNotes, "Sire book notes");
    textFact(facts, "riskNotes", brief.riskNotes, "Risk notes");
    textFact(facts, "crossNotes", brief.crossNotes, "Cross check");
    textFact(facts, "reEnteredNote", brief.reEnteredNote, "Re-entered note");
    textFact(facts, "scout", brief.scoutAgentName, "Scout");
  }
  if (entry.reEntered) facts.push({ key: "reEntered", value: true, line: "Re-entered: yes" });
  return facts;
}

function raceNumber(entry: ClaimEntry): number | null {
  const raw = entry.raceNumber.trim();
  if (!/^\d{1,2}$/.test(raw)) return null;
  const number = Number(raw);
  return number >= 1 && number <= 99 ? number : null;
}

function raceDate(entry: ClaimEntry): string {
  return /^(\d{4}-\d{2}-\d{2})/.exec(entry.raceDate.trim())?.[1] ?? "";
}

function packNotes(horseName: string, lines: string[]): { notes: string; dropped: boolean } {
  const pack = (kept: string[], dropped: boolean) =>
    [ `Horse: ${horseName}`, ...kept, dropped ? "Further lines on this card were not sent." : "", USE_ONLY ].filter(Boolean).join("\n");
  const kept = lines.slice();
  let dropped = false;
  while (pack(kept, dropped).length > NOTE_LIMIT && kept.length) {
    kept.pop();
    dropped = true;
  }
  return { notes: pack(kept, dropped), dropped };
}

function formOf(facts: Fact[]): { form: Record<string, string | number | boolean>; skippedLong: boolean } {
  const form: Record<string, string | number | boolean> = {};
  let skippedLong = false;
  for (const fact of facts) {
    if (typeof fact.value === "string" && fact.value.length > FORM_TEXT) {
      skippedLong = true;
      continue;
    }
    if (Object.keys(form).length >= 40) {
      skippedLong = true;
      break;
    }
    form[fact.key] = fact.value;
  }
  return { form, skippedLong };
}

function clipped(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : "";
}

function saleReason(entry: ClaimEntry): string {
  const track = entry.track.trim();
  if (!track) return "no track";
  if (track.length > TRACK_LIMIT) return "a track name longer than Race Briefing accepts";
  if (!raceDate(entry)) return "no race date";
  if (raceNumber(entry) == null) return "no race number";
  return "a race identity Race Briefing cannot read";
}

export function claimExplain(entry: ClaimEntry): AiExplainRequest {
  const horseName = entry.horseName.trim();
  if (!horseName) {
    return {
      horseName: "This horse",
      endpoint: "",
      body: {},
      workflowLabel: "Claiming value",
      limit: "This card has no horse name. Nothing was sent to Stayblz AI.",
    };
  }
  if (horseName.length > NAME_LIMIT) {
    return {
      horseName,
      endpoint: "",
      body: {},
      workflowLabel: "Claiming value",
      limit: "This horse's name is longer than Stayblz AI accepts. Nothing was generated.",
    };
  }
  const facts = cardFacts(entry);
  const track = entry.track.trim();
  const date = raceDate(entry);
  const number = raceNumber(entry);
  const raceReady = track.length > 0 && track.length <= TRACK_LIMIT && Boolean(date) && number != null;
  if (raceReady && number != null) {
    const { form, skippedLong } = formOf(facts);
    const limit = [
      "Draft for review. Stayblz AI read this card through Race Briefing.",
      "The server has no claiming-value workflow.",
      "A barn horse saved under this same name can be included.",
      "This is not a claim recommendation.",
      skippedLong ? "A longer line on this card was not sent." : "",
    ].filter(Boolean).join(" ");
    const body: Record<string, unknown> = {
      horseName,
      trackName: track,
      raceDate: date,
      raceNumber: number,
      mode: "pre_race",
    };
    if (Object.keys(form).length) body.form = form;
    return { horseName, endpoint: "/api/ai/race-briefing", body, workflowLabel: "Race Briefing", limit };
  }
  const { notes, dropped } = packNotes(horseName, facts.map((fact) => fact.line));
  const body: Record<string, unknown> = { horseName, notes };
  const sire = clipped(entry.sire, 80);
  const dam = clipped(entry.dam, 80);
  const damSire = clipped(entry.damSire, 80);
  const sex = clipped(sexLine(entry), 40);
  if (sire) body.sire = sire;
  if (dam) body.dam = dam;
  if (damSire) body.damSire = damSire;
  if (sex) body.sex = sex;
  const limit = [
    `Draft for review. This card has ${saleReason(entry)}, so Stayblz AI read it through Sale Hip Analyzer.`,
    "The server has no claiming-value workflow.",
    "The note is a catalog draft, not a claim recommendation.",
    dropped ? "Further lines on this card were not sent." : "",
  ].filter(Boolean).join(" ");
  return { horseName, endpoint: "/api/ai/sale-hip-analyze", body, workflowLabel: "Sale Hip Analyzer", limit };
}
