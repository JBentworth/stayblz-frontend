import { formatStayblzSexTrack } from "../stayblz/stayblzScore";
import { claimGameGradeView, formatAgeRunwayPoints } from "../lib/claimGameGrades";
import type { ClaimEntry } from "./parse";
import { stayblzScoreViewFor } from "./picks";
import { auctionSalesView, blackTypeSummary, factorRowsFor } from "./cardDisplay";
import { poolRankPhrase } from "./rankDisplay";
import "../stayblz/stayblz-score.css";

function gradeDetailOnce(id: string, detail: string, damLine: string, saleLines: string[]): string {
  const text = detail.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (id === "blackTypeFamily" && damLine) {
    const dam = damLine.replace(/\s+/g, " ").trim();
    const kept = text
      .split(/\s·\s/)
      .map((part) => part.trim())
      .filter((part) => {
        const bit = part.toLowerCase();
        const shown = dam.toLowerCase();
        return bit && bit !== shown && !shown.includes(bit) && !bit.includes(shown.replace(/^first dam:\s*/i, ""));
      });
    return kept.join(" · ");
  }
  if (id === "auctionMarket" && saleLines.some((line) => sameClaimText(text, line) || text.toLowerCase().includes(line.toLowerCase()) || line.toLowerCase().includes(text.toLowerCase()))) {
    return "";
  }
  return text;
}

function sameClaimText(left: string, right: string): boolean {
  const a = left.replace(/\s+/g, " ").trim().toLowerCase();
  const b = right.replace(/\s+/g, " ").trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

function tierFromView(entry: ClaimEntry): { tier: 1 | 2 | 3 | 4 | 5; label: string; poolRank: string } {
  const view = stayblzScoreViewFor(entry, factorRowsFor(entry));
  return {
    tier: view?.tier ?? 1,
    label: view?.label || entry.valueTierLabel,
    poolRank: view?.poolRank ?? "",
  };
}

export default function ClaimGameGradeCard({
  entry,
  horseName,
  hideClaimingBasis = false,
  shownClaimLabel = "",
  rank = 0,
  poolSize = 0,
}: {
  entry: ClaimEntry;
  horseName: string;
  hideClaimingBasis?: boolean;
  shownClaimLabel?: string;
  rank?: number;
  poolSize?: number;
}) {
  const grades = claimGameGradeView(entry);
  if (!grades) return null;
  const damLine = blackTypeSummary(entry)?.summary ?? "";
  const saleLines = auctionSalesView(entry)?.lines ?? [];
  const meta = tierFromView(entry);
  const poolRank = poolRankPhrase(rank, poolSize) || meta.poolRank || grades.poolRank;
  const score = grades.score != null ? Math.round(grades.score) : null;
  const basis = (grades.claimingTagBasis || entry.claimingTagBasis).trim();
  const hideBasis = hideClaimingBasis && Boolean(basis) && (!shownClaimLabel.trim() || sameClaimText(basis, shownClaimLabel));
  const label = meta.label || grades.tierLabel;
  return (
    <section className={`ss-card is-compact is-tier-${meta.tier} cg-grade-card`} aria-label={`Stayblz Score for ${horseName}`}>
      <div className="ss-head">
        <p className="ss-kicker">Stayblz Score</p>
        <div className="ss-meter-row">
          {grades.overallGrade ? <span className="cg-overall-grade" aria-label={`Overall Grade ${grades.overallGrade}`}>{grades.overallGrade}</span> : null}
          {score != null ? <span className="ss-score">{score} / 100</span> : null}
          {label ? <span className="ss-tier">{label}</span> : null}
          <span className="ss-segs" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((step) => (
              <span key={step} className={`ss-seg${step <= meta.tier ? " is-on" : ""}`} />
            ))}
          </span>
        </div>
        {grades.basedOn ? (
          <p className="ss-confidence">
            <span className="ss-confidence-badge">{grades.basedOn}</span>
          </p>
        ) : null}
        {poolRank ? <p className="ss-pool">{poolRank}</p> : null}
        {basis && !hideBasis ? <p className="ss-basis">{basis}</p> : null}
        {grades.sexTrackLabel ? <p className="ss-track">{formatStayblzSexTrack(grades.sexTrackLabel) || grades.sexTrackLabel}</p> : null}
      </div>
      {grades.categories.length || grades.ageAndRunway ? (
        <div className="ss-factors">
          <p className="ss-kicker">Category ratings</p>
          {grades.categories.length ? (
            <ul className="cg-grade-list">
              {grades.categories.map((category) => (
                <li key={category.id} className="cg-grade-row">
                  <div className="cg-grade-head">
                    <span className="cg-grade-label">{category.label}</span>
                    <span className="cg-grade-pill">{category.grade}</span>
                  </div>
                  {gradeDetailOnce(category.id, category.detail, damLine, saleLines) ? (
                    <p className="cg-grade-detail">{gradeDetailOnce(category.id, category.detail, damLine, saleLines)}</p>
                  ) : null}
                  <span className="cg-grade-bar" aria-hidden="true">
                    <span className="cg-grade-bar-fill" style={{ width: `${category.bar}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {grades.ageAndRunway ? (
            <div
              className={`cg-age-runway is-${grades.ageAndRunway.points > 0 ? "up" : grades.ageAndRunway.points < 0 ? "down" : "flat"}`}
              aria-label={`Age and runway ${formatAgeRunwayPoints(grades.ageAndRunway.points)}`}
            >
              <p className="ss-kicker">Score breakdown</p>
              <div className="cg-grade-head">
                <span className="cg-grade-label">Age & runway</span>
                <span className="cg-age-runway-pts">{formatAgeRunwayPoints(grades.ageAndRunway.points)}</span>
              </div>
              {grades.ageAndRunway.summary ? <p className="cg-grade-detail">{grades.ageAndRunway.summary}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {grades.missingLine ? <p className="cg-grade-missing">{grades.missingLine}</p> : null}
    </section>
  );
}

export function claimGameHasGrades(entry: ClaimEntry): boolean {
  return claimGameGradeView(entry) != null;
}
