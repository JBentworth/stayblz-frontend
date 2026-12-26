import { useState } from "react";
import { formatStayblzSexTrack, pointsLabel, sameFactorText, type StayblzScoreView } from "./stayblzScore";
import "./stayblz-score.css";

function sameClaimText(left: string, right: string): boolean {
  const a = left.replace(/\s+/g, " ").trim().toLowerCase();
  const b = right.replace(/\s+/g, " ").trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

export default function StayblzScoreCard({
  view,
  horseName,
  compact = false,
  expandable = false,
  hideClaimingBasis = false,
  shownClaimLabel = "",
}: {
  view: StayblzScoreView;
  horseName: string;
  compact?: boolean;
  expandable?: boolean;
  hideClaimingBasis?: boolean;
  shownClaimLabel?: string;
}) {
  const [open, setOpen] = useState(!expandable);
  const score = view.score != null ? Math.round(view.score) : null;
  const basis = view.claimingTagBasis.trim();
  const hideBasis = hideClaimingBasis && Boolean(basis) && (!shownClaimLabel.trim() || sameClaimText(basis, shownClaimLabel));
  return (
    <section className={`ss-card${compact ? " is-compact" : ""} is-tier-${view.tier}`} aria-label={`Stayblz Score for ${horseName}`}>
      <div className="ss-head">
        <p className="ss-kicker">Stayblz Score</p>
        <div className="ss-meter-row">
          {score != null ? <span className="ss-score">{score} / 100</span> : null}
          <span className="ss-tier">{view.label}</span>
          <span className="ss-segs" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((step) => (
              <span key={step} className={`ss-seg${step <= view.tier ? " is-on" : ""}`} />
            ))}
          </span>
        </div>
        {view.confidenceLine ? (
          <p className="ss-confidence">
            <span className="ss-confidence-badge">Data Confidence{view.confidence ? ` · ${view.confidence}` : ""}</span>
            {view.factorsOnFile != null && view.factorsTotal != null ? (
              <span className="ss-confidence-count">{view.factorsOnFile} of {view.factorsTotal} factors on file</span>
            ) : null}
          </p>
        ) : null}
        {view.poolRank ? <p className="ss-pool">{view.poolRank}</p> : null}
        {basis && !hideBasis ? <p className="ss-basis">{view.claimingTagBasis}</p> : null}
        {view.sexTrackLabel ? <p className="ss-track">{formatStayblzSexTrack(view.sexTrackLabel) || view.sexTrackLabel}</p> : null}
      </div>
      {view.factors.length ? (
        <div className="ss-factors">
          {expandable ? (
            <button type="button" className="ss-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? "Hide factor breakdown" : "Show factor breakdown"}
            </button>
          ) : (
            <p className="ss-kicker">{view.mode === "seven" ? "7-factor breakdown" : "Factor breakdown"}</p>
          )}
          {open ? (
            <>
              <ol className="ss-factor-bar" aria-hidden="true">
                {view.factors.map((factor) => (
                  <li key={factor.id} className={`is-${factor.tone}`} title={`${factor.label}: ${factor.value}`} />
                ))}
              </ol>
              <ul className="ss-factor-grid">
                {view.factors.map((factor) => {
                  const points = pointsLabel(factor);
                  const note = factor.note.trim();
                  const showNote = Boolean(factor.onFile && note && !sameFactorText(factor.value, note) && !sameFactorText(factor.value, factor.note));
                  return (
                    <li key={factor.id} className={`ss-factor is-${factor.tone}`}>
                      <div className="ss-factor-head">
                        <span className="ss-factor-label">{factor.label}</span>
                        {points ? <span className="ss-factor-points">{points}</span> : null}
                      </div>
                      <span className="ss-factor-value">{factor.value}</span>
                      {showNote ? <span className="ss-factor-note">{factor.note}</span> : null}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
