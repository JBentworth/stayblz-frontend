import { Link } from "react-router-dom";
import { fmtDayOrDate } from "../appTime";
import {
  ageLabel,
  boardPedigree,
  claimTag,
  money,
  profileHref,
  riskChips,
  sexLine,
  uncheckedLabel,
  type ClaimEntry,
  type WatchItem,
} from "./parse";
import { scoutProse, whyPillsFor } from "./picks";

function claimPill(entry: ClaimEntry): string {
  const tag = claimTag(entry);
  if (!tag) return "";
  return /^claim\b/i.test(tag) ? tag.toUpperCase() : `CLAIM ${tag}`;
}

function postLine(entry: ClaimEntry): string {
  const mt = entry.postTime.includes("T") ? "" : entry.postTime;
  const local = [entry.postTimeLocal, entry.postTimeZone].filter(Boolean).join(" ");
  if (mt && local && mt !== local) return `${mt} MT · ${local}`;
  if (mt) return /MT\b/.test(mt) ? mt : `${mt} MT`;
  if (local) return local;
  return "";
}

export default function PickCard({
  entry,
  rank,
  watch,
  busy,
  matchType = "",
  missedRules = [],
  onWatch,
}: {
  entry: ClaimEntry;
  rank: number;
  watch: WatchItem | null;
  busy: boolean;
  matchType?: "" | "exact" | "closest";
  missedRules?: string[];
  onWatch: (on: boolean) => void;
}) {
  const href = profileHref(entry);
  const pills = whyPillsFor(entry);
  const prose = scoutProse(entry);
  const risks = riskChips(entry).map((chip) => chip.label);
  const unchecked = uncheckedLabel(watch ? watch.salesChecked : entry.salesChecked, watch ? watch.vetChecked : entry.vetChecked);
  const riskLine = [
    risks.length ? `Risks: ${risks.join(", ")}` : "",
    entry.scoutBrief?.riskNotes ? `Risks: ${entry.scoutBrief.riskNotes}` : "",
    unchecked,
  ].filter(Boolean).join(" · ");
  const watching = Boolean(watch);
  const day = entry.raceDate ? fmtDayOrDate(entry.raceDate) : "";
  const purse = entry.purseLabel || (entry.purseUsd != null ? money(entry.purseUsd) : "");
  const strip = [
    entry.track,
    entry.raceNumber ? `Race ${entry.raceNumber}` : "",
    day,
    postLine(entry),
    entry.claimBoxNote || "Drop claim ~15 min before post",
    [entry.distance, entry.surface].filter(Boolean).join(" "),
    entry.conditions,
    purse ? `Purse ${purse}` : "",
    entry.trainer,
    entry.programNumber ? `Program ${entry.programNumber}` : "",
  ].filter(Boolean);
  const closest = matchType === "closest";
  const closestLabel = closest
    ? `Closest match · ${missedRules[0] || entry.missedRules[0] || "near your rules"}`
    : "";

  return (
    <article className={`cg-pick gx-glass${closest ? " is-closest" : ""}`}>
      <div className="cg-pick-top">
        <span className="cg-rank">#{rank}</span>
        <div className="cg-pick-id">
          {href ? <Link className="cg-pick-name" to={href}>{entry.horseName}</Link> : <strong className="cg-pick-name">{entry.horseName}</strong>}
          <p className="cg-pick-meta">
            {sexLine(entry) ? <span className="cg-pick-sex">{sexLine(entry)}</span> : null}
            {ageLabel(entry) ? <span className="cg-pick-age">{ageLabel(entry)}</span> : null}
          </p>
          {boardPedigree(entry) ? <p className="cg-pick-ped">{boardPedigree(entry)}</p> : null}
          {closestLabel ? <p className="cg-closest-pill">{closestLabel}</p> : null}
        </div>
        {claimPill(entry) ? <span className="cg-claim-pill">{claimPill(entry)}</span> : null}
      </div>
      {strip.length ? (
        <p className="cg-pick-strip">
          {strip.map((part, index) => (
            <span key={`${index}-${part}`}>{part}</span>
          ))}
        </p>
      ) : null}
      <section className="cg-why" aria-label={`Why claim ${entry.horseName}`}>
        <p className="cg-micro">Why claim this horse</p>
        {pills.length ? (
          <ul className="cg-why-pills">
            {pills.map((pill) => <li key={pill}>{pill}</li>)}
          </ul>
        ) : null}
        {prose.length ? prose.map((line) => <p key={line} className="cg-why-copy">{line}</p>) : <p className="cg-why-copy">No scout brief is published for this horse yet.</p>}
        {riskLine ? <p className="cg-risk-line">{riskLine}</p> : null}
        {entry.managerNotes ? <p className="cg-why-copy"><span className="cg-micro">Barn / manager</span> {entry.managerNotes}</p> : null}
      </section>
      <div className="cg-pick-actions">
        <button
          type="button"
          className={`cg-watch${watching ? " is-on" : ""}`}
          aria-pressed={watching}
          disabled={busy}
          onClick={() => onWatch(!watching)}
        >
          {watching ? "Watching" : "Watch & Alert"}
        </button>
        {href ? <Link className="cg-quiet-link" to={href}>Profile</Link> : null}
        {entry.scoutBrief?.equibaseUrl ? (
          <a className="cg-quiet-link" href={entry.scoutBrief.equibaseUrl} target="_blank" rel="noreferrer">Equibase</a>
        ) : null}
      </div>
    </article>
  );
}
