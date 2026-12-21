import { useLayoutEffect, useRef, useState } from "react";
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
import TrackTrainers from "./TrackTrainers";

function claimPill(entry: ClaimEntry): string {
  if (entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel)) {
    return entry.claimingLabel.trim() || "Not a claiming race";
  }
  const tag = claimTag(entry);
  if (!tag) return "";
  return /^claim\b/i.test(tag) ? tag.toUpperCase() : `CLAIM ${tag}`;
}

function claimPillParts(label: string): { lead: string; tail: string } {
  const match = label.match(/^(.*\S)\s+(\([^)]+\))$/);
  if (!match) return { lead: label, tail: "" };
  return { lead: match[1], tail: match[2] };
}

function packStrip(parts: string[], widths: number[], sepWidth: number, maxWidth: number): string[][] {
  const lines: string[][] = [];
  let current: string[] = [];
  let used = 0;
  parts.forEach((part, index) => {
    const width = widths[index] ?? 0;
    const next = current.length ? used + sepWidth + width : width;
    if (current.length && next > maxWidth + 0.5) {
      lines.push(current);
      current = [part];
      used = width;
      return;
    }
    current.push(part);
    used = next;
  });
  if (current.length) lines.push(current);
  return lines.length ? lines : [parts];
}

function PickStrip({ parts }: { parts: string[] }) {
  const rootRef = useRef<HTMLParagraphElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState<string[][]>([parts]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const probe = probeRef.current;
    if (!root || !probe) return;

    const layout = () => {
      if (!root.isConnected || !probe.isConnected) return;
      const maxWidth = root.clientWidth;
      if (maxWidth <= 0) return;
      const widths = parts.map((part) => {
        probe.textContent = part;
        return probe.getBoundingClientRect().width;
      });
      probe.textContent = "·";
      const dot = probe.getBoundingClientRect().width;
      const gap = 0.45 * Number.parseFloat(getComputedStyle(root).fontSize || "16");
      const next = packStrip(parts, widths, gap + dot + gap, maxWidth);
      setLines((prev) => (
        prev.length === next.length && prev.every((line, index) => line.join("\u0001") === next[index].join("\u0001"))
          ? prev
          : next
      ));
    };

    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(root);
    void document.fonts?.ready.then(layout);
    return () => observer.disconnect();
  }, [parts.join("\u0001")]);

  return (
    <p ref={rootRef} className="cg-pick-strip">
      <span ref={probeRef} className="cg-pick-strip-probe" aria-hidden="true" />
      {lines.map((line, lineIndex) => (
        <span key={`line-${lineIndex}`} className="cg-pick-strip-line">
          {line.map((part, partIndex) => (
            <span key={`${lineIndex}-${partIndex}-${part}`}>{part}</span>
          ))}
        </span>
      ))}
    </p>
  );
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
  const pill = claimPill(entry);
  const openRace = entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel);
  const pillParts = claimPillParts(pill);
  const day = entry.raceDate ? fmtDayOrDate(entry.raceDate) : "";
  const purse = entry.purseLabel || (entry.purseUsd != null ? money(entry.purseUsd) : "");
  const strip = [
    entry.track,
    entry.raceNumber ? `Race ${entry.raceNumber}` : "",
    day,
    postLine(entry),
    openRace ? "" : entry.claimBoxNote || "Drop claim ~15 min before post",
    [entry.distance, entry.surface].filter(Boolean).join(" "),
    entry.raceType,
    entry.conditions,
    purse ? `Purse ${purse}` : "",
    entry.trainer ? `Trainer ${entry.trainer}` : "",
    entry.jockey ? `Jockey ${entry.jockey}` : "",
    entry.owner ? `Owner ${entry.owner}` : "",
    entry.morningLine ? `ML ${entry.morningLine}` : "",
    entry.programNumber ? `Program ${entry.programNumber}` : "",
    entry.postPosition && entry.postPosition !== entry.programNumber ? `Post ${entry.postPosition}` : "",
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
        {pill ? (
          <span className={`cg-claim-pill${openRace ? " is-open" : ""}`}>
            <span>{pillParts.lead}</span>
            {pillParts.tail ? <>{" "}<span className="cg-claim-pill-tail">{pillParts.tail}</span></> : null}
          </span>
        ) : null}
      </div>
      {strip.length ? <PickStrip parts={strip} /> : null}
      {entry.track ? <TrackTrainers track={entry.track} /> : null}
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
