import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { fmtDayOrDate } from "../appTime";
import { trackSlugFromName } from "../nominations/trackMedia";
import {
  breedingUpsideBadge,
  claimTag,
  identityMeta,
  money,
  profileHref,
  riskChips,
  shownClaimPhoto,
  uncheckedLabel,
  type ClaimEntry,
  type ClaimPickPhoto,
  type WatchItem,
} from "./parse";
import {
  auctionSalesView,
  blackTypeSummary,
  commercialValueView,
  formatPostTime,
  hasBlackTypeCopy,
  raceMetaLooksLikeStakes,
  studFeeLine,
  uniqueRaceLabels,
  watchOutsFor,
  whatsGoodFor,
} from "./cardDisplay";
import { whyPillsFor, scoutProse } from "./picks";
import ClaimGameGradeCard, { claimGameHasGrades } from "./ClaimGameGradeCard";
import { requirementBadges, type RequirementBadge, type RequirementIcon } from "./raceEntryRules";
import TrackTrainers from "./TrackTrainers";
import TrainerLine from "./TrainerLine";
import { claimHorseFromEntry } from "./trainerCardRules";

export function claimPill(entry: ClaimEntry): string {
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

export function BlackTypeBlock({ entry }: { entry: ClaimEntry }) {
  const summary = blackTypeSummary(entry);
  if (!summary) return null;
  return (
    <div className="cg-bt-block">
      <p className="cg-micro">Black type & stakes</p>
      {summary.highest ? (
        <ol className="cg-stakes-pills" aria-label={`Stakes grade ${summary.highest}`}>
          <li className="is-on">{summary.highest}</li>
        </ol>
      ) : null}
      {summary.summary ? <p className="cg-bt-summary">{summary.summary}</p> : null}
      {summary.highlight ? <p className="cg-bt-highlight">{summary.highlight}</p> : null}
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

export function ValueMeter({ entry, shownClaimLabel, rank = 0, poolSize = 0 }: { entry: ClaimEntry; shownClaimLabel?: string; rank?: number; poolSize?: number }) {
  const commercial = commercialValueView(entry);
  const hasGrades = claimGameHasGrades(entry);
  if (!hasGrades && !commercial) return null;
  return (
    <div className={`cg-value-strip${commercial ? " has-commercial" : ""}`}>
      {hasGrades ? (
        <ClaimGameGradeCard
          entry={entry}
          horseName={entry.horseName}
          hideClaimingBasis={Boolean(shownClaimLabel)}
          shownClaimLabel={shownClaimLabel}
          rank={rank}
          poolSize={poolSize}
        />
      ) : null}
      {commercial ? (
        <div className={`cg-commercial${commercial.pending ? " is-pending" : ""}`}>
          <p className="cg-micro">Est. commercial value</p>
          <p className="cg-commercial-label">{commercial.label}</p>
          {commercial.vsClaim ? <p className={`cg-commercial-vs${commercial.vsClaimTone ? ` is-${commercial.vsClaimTone}` : ""}`}>{commercial.vsClaim}</p> : null}
          {commercial.basis ? <p className="cg-commercial-basis">{commercial.basis}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function AuctionSales({ entry }: { entry: ClaimEntry }) {
  const sales = auctionSalesView(entry);
  if (!sales) return null;
  return (
    <div className="cg-sales" aria-label={`Auction sales for ${entry.horseName}`}>
      <p className="cg-micro">Auction sales</p>
      <ul className="cg-sales-list">
        {sales.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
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

export function UpcomingRace({ entry, hideTrainer = false }: { entry: ClaimEntry; hideTrainer?: boolean }) {
  const day = entry.raceDate ? fmtDayOrDate(entry.raceDate) : "";
  const purse = entry.purseLabel || (entry.purseUsd != null ? money(entry.purseUsd) : "");
  const raceBits = uniqueRaceLabels(entry.raceType, entry.conditions).filter((label) => !raceMetaLooksLikeStakes(label) && !/claim for \$/i.test(label));
  const rows = [
    [entry.track, entry.raceNumber ? `Race ${entry.raceNumber}` : ""].filter(Boolean).join(" · "),
    [day, formatPostTime(entry)].filter(Boolean).join(" · "),
    [[entry.distance, entry.surface].filter(Boolean).join(" "), ...raceBits].filter(Boolean).join(" · "),
    purse ? `Purse ${purse}` : "",
    [!hideTrainer && entry.trainer ? `Trainer ${entry.trainer}` : "", entry.jockey ? `Jockey ${entry.jockey}` : "", entry.owner ? `Owner ${entry.owner}` : ""].filter(Boolean).join(" · "),
    [entry.morningLine ? `ML ${entry.morningLine}` : "", entry.programNumber ? `Program ${entry.programNumber}` : "", entry.postPosition && entry.postPosition !== entry.programNumber ? `Post ${entry.postPosition}` : ""].filter(Boolean).join(" · "),
    entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel) ? "" : entry.claimBoxNote || "Drop claim ~15 min before post",
  ].filter(Boolean);
  if (!rows.length) return null;
  const raceDay = entry.raceDate.slice(0, 10);
  const raceNo = Number(entry.raceNumber);
  const trackSlug = entry.track ? trackSlugFromName(entry.track) : "";
  const raceHref = trackSlug && Number.isInteger(raceNo) && raceNo > 0 && /^\d{4}-\d{2}-\d{2}$/.test(raceDay)
    ? `/stayblz-data?track=${encodeURIComponent(trackSlug)}&race=${raceNo}&date=${encodeURIComponent(raceDay)}`
    : "";
  return (
    <section className="cg-upcoming" aria-label={`Upcoming race for ${entry.horseName}`}>
      <p className="cg-micro">Upcoming race</p>
      <ul className="cg-upcoming-rows">
        {rows.map((row, index) => (
          <li key={row}>
            {index === 0 && raceHref ? <Link className="cg-race-link" to={raceHref}>{row}</Link> : row}
          </li>
        ))}
      </ul>
    </section>
  );
}

function repeatsBlackType(line: string, entry: ClaimEntry): boolean {
  const text = line.replace(/\s+/g, " ").trim().toLowerCase();
  if (!text) return false;
  if (/^(own black type|dam black type|dam's record)\b/.test(text)) return true;
  const own = entry.ownBlackTypeText.trim().toLowerCase();
  const dam = (entry.damBlackTypeText || entry.firstDamText).trim().toLowerCase();
  return Boolean((own && text.includes(own)) || (dam && text.includes(dam)));
}

export default function PickCard({
  entry,
  rank,
  poolSize = 0,
  watch,
  busy,
  matchType = "",
  missedRules = [],
  showRequirements = false,
  onWatch,
}: {
  entry: ClaimEntry;
  rank: number;
  poolSize?: number;
  watch: WatchItem | null;
  busy: boolean;
  matchType?: "" | "exact" | "closest";
  missedRules?: string[];
  showRequirements?: boolean;
  onWatch: (on: boolean) => void;
}) {
  const href = profileHref(entry);
  const pills = whyPillsFor(entry);
  const risks = riskChips(entry).map((chip) => chip.label);
  const goods = whatsGoodFor(entry, pills).filter((line) => !repeatsBlackType(line, entry) && !/^breeding upside$/i.test(line.trim()));
  const watchOuts = [
    ...watchOutsFor(entry, risks),
    uncheckedLabel(watch ? watch.salesChecked : entry.salesChecked, watch ? watch.vetChecked : entry.vetChecked),
  ].filter(Boolean);
  const feeLine = studFeeLine(entry);
  const watching = Boolean(watch);
  const [directoryTick, setDirectoryTick] = useState(0);
  const horse = claimHorseFromEntry({ ...entry, profilePath: profileHref(entry) });
  const pill = claimPill(entry);
  const openRace = entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel);
  const pillParts = claimPillParts(pill);
  const identity = identityMeta(entry);
  const breeding = breedingUpsideBadge(entry);
  const prose = scoutProse(entry).filter((line) => !repeatsBlackType(line, entry));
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
              {identity ? <span className="cg-pick-sex">{identity}</span> : null}
              {breeding ? <span className="cg-pick-age">{breeding}</span> : null}
            </p>
            <HorsePedigreeLine horse={entry} wrap />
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
      {entry.isOptionalClaiming ? <p className="cg-chip is-caution">{entry.optionalClaimNote}</p> : null}
      <ValueMeter entry={entry} shownClaimLabel={pill} rank={rank} poolSize={poolSize} />
      <AuctionSales entry={entry} />
      <BlackTypeBlock entry={entry} />
      <UpcomingRace entry={entry} hideTrainer={Boolean(entry.trainer.trim())} />
      {showRequirements ? <RequirementRow entry={entry} /> : null}
      <TrainerLine entry={entry} onNeedTrainer={entry.track ? () => setDirectoryTick((tick) => tick + 1) : undefined} />
      {entry.track ? <TrackTrainers track={entry.track} horse={horse} openTick={directoryTick} /> : null}
      <section className="cg-why" aria-label={`${openRace ? "Why watch" : "Why claim"} ${entry.horseName}`}>
        <p className="cg-micro">{openRace ? "Why watch this horse" : "Why claim this horse"}</p>
        <div className="cg-callouts">
          <CalloutGroup title="What's good" items={goods} tone="good" />
          <CalloutGroup title="Watch-outs" items={watchOuts} tone="watch" />
        </div>
        {prose.length
          ? prose.map((line) => <p key={line} className="cg-why-copy">{line}</p>)
          : hasBlackTypeCopy(entry)
            ? null
            : <p className="cg-why-copy">No scout brief is published for this horse yet.</p>}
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
