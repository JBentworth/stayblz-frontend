import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  shownClaimPhoto,
  uncheckedLabel,
  type ClaimEntry,
  type ClaimPickPhoto,
  type WatchItem,
} from "./parse";
import {
  STAKES_GRADE_STEPS,
  blackTypeRows,
  commercialValueView,
  factorRowsFor,
  flagWord,
  hasBlackTypeCopy,
  stakesGradeFor,
  studFeeLine,
  uniqueRaceLabels,
  watchOutsFor,
  whatsGoodFor,
} from "./cardDisplay";
import { scoutProse, valueMeterFor, whyPillsFor } from "./picks";
import { requirementBadges, type RequirementBadge, type RequirementIcon } from "./raceEntryRules";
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

function ReqIcon({ name }: { name: RequirementIcon }) {
  const props = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true as const };
  if (name === "trophy") {
    return (
      <svg {...props}>
        <path d="M4.2 2.5h7.6V6a3.8 3.8 0 0 1-7.6 0V2.5Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M4.2 4H2.7a1.7 1.7 0 0 0 1.6 2.4M11.8 4h1.5a1.7 1.7 0 0 1-1.6 2.4M8 9.8V12.2M5.6 13.5h4.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "crown") {
    return (
      <svg {...props}>
        <path d="M2.5 11.5 1.8 5.2l3.4 2.6L8 3.2l2.8 4.6 3.4-2.6-.7 6.3H2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M3.2 13h9.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "arrow") {
    return (
      <svg {...props}>
        <path d="M8 2.5v10M8 12.5 4.2 8.8M8 12.5l3.8-3.7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "spark") {
    return (
      <svg {...props}>
        <path d="M8 1.8 9.1 6 13.2 7.2 9.1 8.4 8 12.6 6.9 8.4 2.8 7.2 6.9 6 8 1.8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M2.5 8.2 8 3.2l5.5 5v5.2H2.5V8.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6.2 13.4V9.2h3.6v4.2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function BlackTypeLines({ entry }: { entry: ClaimEntry }) {
  const own = entry.ownBlackTypeText.trim();
  const dam = entry.damBlackTypeText.trim();
  if (!own && !dam) return null;
  return (
    <div className="cg-bt-lines">
      {own ? <p><span className="cg-micro">Horse</span> {own}</p> : null}
      {dam ? <p><span className="cg-micro">Dam</span> {dam}</p> : null}
    </div>
  );
}

export function BlackTypeTable({ entry }: { entry: ClaimEntry }) {
  const rows = blackTypeRows(entry);
  return (
    <table className="cg-bt-table">
      <caption className="cg-micro">Black type</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row">{row.label}</th>
            <td className={row.value == null ? "is-unknown" : undefined}>{flagWord(row.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StakesGradeScale({ entry }: { entry: ClaimEntry }) {
  const grade = stakesGradeFor(entry);
  if (!grade) return null;
  return (
    <div className="cg-stakes-scale" aria-label={`Stakes grade ${grade.highest}${grade.counts ? `, ${grade.counts}` : ""}`}>
      <p className="cg-micro">Stakes grade</p>
      <ol className="cg-stakes-pills">
        {STAKES_GRADE_STEPS.map((step) => (
          <li key={step} className={step === grade.highest ? "is-on" : undefined}>{step}</li>
        ))}
      </ol>
      {grade.counts ? <p className="cg-stakes-count">{grade.counts}</p> : null}
      {grade.note ? <p className="cg-stakes-note">{grade.note}</p> : null}
    </div>
  );
}

export function BlackTypeBlock({ entry }: { entry: ClaimEntry }) {
  return (
    <div className="cg-bt-block">
      <StakesGradeScale entry={entry} />
      <BlackTypeTable entry={entry} />
      <BlackTypeLines entry={entry} />
    </div>
  );
}

function RequirementRow({ entry }: { entry: ClaimEntry }) {
  const badges = requirementBadges(entry);
  const [open, setOpen] = useState("");
  if (!badges.length) return null;
  const current = badges.find((badge) => badge.id === open && badge.detail);
  return (
    <div className="cg-req-block">
      <ul className="cg-req-row" aria-label={`Why ${entry.horseName} meets the requirements`}>
        {badges.map((badge) => (
          <li key={badge.id}>
            <RequirementPill badge={badge} open={open === badge.id} onToggle={() => setOpen(open === badge.id ? "" : badge.id)} />
          </li>
        ))}
      </ul>
      {current ? <p className="cg-req-detail">{current.detail}</p> : null}
    </div>
  );
}

function RequirementPill({ badge, open, onToggle }: { badge: RequirementBadge; open: boolean; onToggle: () => void }) {
  const label = badge.detail ? `${badge.label}. ${badge.detail}` : badge.label;
  return (
    <button type="button" className="cg-req" title={badge.detail || badge.label} aria-label={label} aria-expanded={badge.detail ? open : undefined} onClick={onToggle}>
      <ReqIcon name={badge.icon} />
      <span>{badge.label}</span>
    </button>
  );
}

function ValueMeter({ entry }: { entry: ClaimEntry }) {
  const meter = valueMeterFor(entry);
  const commercial = commercialValueView(entry);
  if (!meter && !commercial) return null;
  const score = meter?.score != null ? Math.round(meter.score) : null;
  return (
    <div className={`cg-value-strip${meter ? ` is-tier-${meter.tier}` : ""}`}>
      {meter ? (
        <div className={`cg-value-meter is-tier-${meter.tier}`} aria-label={`Overall score ${score != null ? `${score} / 100` : meter.line}, ${meter.label}`}>
          <p className="cg-micro">Overall score</p>
          <div className="cg-value-meter-row">
            {score != null ? <span className="cg-value-score">{score} / 100</span> : null}
            <span className="cg-value-tier">{meter.label}</span>
            <span className="cg-value-segs" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((step) => (
                <span key={step} className={`cg-value-seg${step <= meter.tier ? " is-on" : ""}`} />
              ))}
            </span>
          </div>
          {meter.phrase ? <p className="cg-value-phrase">{meter.phrase}</p> : null}
        </div>
      ) : null}
      {commercial ? (
        <div className={`cg-commercial${commercial.pending ? " is-pending" : ""}`}>
          <p className="cg-micro">Est. commercial value</p>
          <p className="cg-commercial-label">{commercial.label}</p>
          {commercial.vsClaim ? <p className="cg-commercial-vs">{commercial.vsClaim}</p> : null}
          {commercial.basis ? <p className="cg-commercial-basis">{commercial.basis}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function FactorScale({ entry }: { entry: ClaimEntry }) {
  const rows = factorRowsFor(entry);
  const [open, setOpen] = useState(false);
  return (
    <section className="cg-factors" aria-label={`Value factors for ${entry.horseName}`}>
      <div className="cg-factors-head">
        <p className="cg-micro">Value factors</p>
        <button
          type="button"
          className="cg-factors-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Hide factor notes" : "Show factor notes"}
        </button>
      </div>
      <ol className="cg-factor-bar" aria-hidden="true">
        {rows.map((row) => (
          <li key={row.id} className={`is-${row.tone}`} title={`${row.label}: ${row.value}`} />
        ))}
      </ol>
      <ul className="cg-factor-grid">
        {rows.map((row) => (
          <li key={row.id} className={`cg-factor is-${row.tone}`}>
            <span className="cg-factor-label">{row.label}</span>
            <span className="cg-factor-value">{row.value}</span>
            {open && row.note ? <span className="cg-factor-note">{row.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function CalloutGroup({ title, items, tone }: { title: string; items: string[]; tone: "good" | "watch" }) {
  if (!items.length) return null;
  return (
    <div className={`cg-callout is-${tone}`}>
      <p className="cg-micro">{title}</p>
      <ul>
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

function PickPhotoCredit({ photo }: { photo: ClaimPickPhoto }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number; width: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const label = photo.credit || "Photo credit";

  useLayoutEffect(() => {
    if (!open) return;
    const button = root.current?.querySelector("button");
    if (!button) return;
    const placePopover = () => {
      const rect = button.getBoundingClientRect();
      const width = Math.min(260, window.innerWidth - 16);
      let left = rect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const height = 96;
      let top = rect.top - height - 6;
      if (top < 8) top = Math.min(rect.bottom + 6, window.innerHeight - height - 8);
      setPlace({ top, left, width });
    };
    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    return () => {
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (root.current?.contains(target)) return;
      if (target instanceof Element && target.closest(".cg-pick-credit-pop")) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className="cg-pick-credit" ref={root}>
      <button
        type="button"
        className="cg-pick-credit-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">ⓘ</span>
      </button>
      {open && place ? createPortal(
        <div
          className="cg-pick-credit-pop"
          role="dialog"
          aria-label="Photo credit"
          style={{ top: place.top, left: place.left, width: place.width }}
        >
          <p>
            {photo.credit || "Photo credit"}
            {photo.sourceUrl ? (
              <>
                {" · "}
                <a href={photo.sourceUrl} target="_blank" rel="noreferrer">Source</a>
              </>
            ) : null}
          </p>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

function PickPhoto({ photo, name }: { photo: ClaimPickPhoto; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !photo.url) return null;
  return (
    <span className="cg-pick-photo">
      <img
        src={photo.url}
        alt={name}
        width={64}
        height={64}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
      {photo.credit || photo.sourceUrl ? <PickPhotoCredit photo={photo} /> : null}
    </span>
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
  showRequirements = false,
  onWatch,
}: {
  entry: ClaimEntry;
  rank: number;
  watch: WatchItem | null;
  busy: boolean;
  matchType?: "" | "exact" | "closest";
  missedRules?: string[];
  showRequirements?: boolean;
  onWatch: (on: boolean) => void;
}) {
  const href = profileHref(entry);
  const pills = whyPillsFor(entry);
  const prose = scoutProse(entry);
  const risks = riskChips(entry).map((chip) => chip.label);
  const goods = whatsGoodFor(entry, pills);
  const watchOuts = watchOutsFor(entry, risks);
  const feeLine = studFeeLine(entry);
  const unchecked = uncheckedLabel(watch ? watch.salesChecked : entry.salesChecked, watch ? watch.vetChecked : entry.vetChecked);
  const riskLine = [
    watchOuts.length ? "" : (risks.length ? `Risks: ${risks.join(", ")}` : ""),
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
    ...uniqueRaceLabels(entry.raceType, entry.conditions),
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
  const photo = shownClaimPhoto(entry.photo);

  return (
    <article className={`cg-pick gx-glass${closest ? " is-closest" : ""}`}>
      <div className="cg-pick-top">
        <span className="cg-rank">#{rank}</span>
        <div className="cg-pick-head">
          {photo ? <PickPhoto key={photo.url} photo={photo} name={entry.horseName} /> : null}
          <div className="cg-pick-id">
            {href ? <Link className="cg-pick-name" to={href}>{entry.horseName}</Link> : <strong className="cg-pick-name">{entry.horseName}</strong>}
            <p className="cg-pick-meta">
              {sexLine(entry) ? <span className="cg-pick-sex">{sexLine(entry)}</span> : null}
              {ageLabel(entry) ? <span className="cg-pick-age">{ageLabel(entry)}</span> : null}
            </p>
            {boardPedigree(entry) ? <p className="cg-pick-ped">{boardPedigree(entry)}</p> : null}
            {feeLine ? <p className="cg-stud-fee">{feeLine}</p> : null}
            {closestLabel ? <p className="cg-closest-pill">{closestLabel}</p> : null}
          </div>
        </div>
        {pill ? (
          <span className={`cg-claim-pill${openRace ? " is-open" : ""}`}>
            <span>{pillParts.lead}</span>
            {pillParts.tail ? <>{" "}<span className="cg-claim-pill-tail">{pillParts.tail}</span></> : null}
          </span>
        ) : null}
      </div>
      <ValueMeter entry={entry} />
      <FactorScale entry={entry} />
      {showRequirements ? <RequirementRow entry={entry} /> : null}
      <BlackTypeBlock entry={entry} />
      {strip.length ? <PickStrip parts={strip} /> : null}
      {entry.track ? <TrackTrainers track={entry.track} /> : null}
      <section className="cg-why" aria-label={`Why claim ${entry.horseName}`}>
        <p className="cg-micro">Why claim this horse</p>
        <div className="cg-callouts">
          <CalloutGroup title="What's good" items={goods} tone="good" />
          <CalloutGroup title="Watch-outs" items={watchOuts} tone="watch" />
        </div>
        {prose.length
          ? prose.map((line) => <p key={line} className="cg-why-copy">{line}</p>)
          : hasBlackTypeCopy(entry)
            ? null
            : <p className="cg-why-copy">No scout brief is published for this horse yet.</p>}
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
