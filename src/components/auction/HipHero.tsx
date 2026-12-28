import StayblzAiIcon from "../../ai/StayblzAiIcon";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { displayFact, resultPhrase, sexLabel, textOf } from "./format";
import type { SaleHip } from "./types";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

function hipBadge(hip: SaleHip): string {
  const number = textOf(hip.hip);
  return number ? `HIP ${number}` : "HIP";
}

export function HipHero({
  hip,
  horseName,
  coveringSire,
  starred,
  analyzing,
  showAnalyze,
  originalUrl,
  onStar,
  onAnalyze,
}: {
  hip: SaleHip;
  horseName: string;
  coveringSire: string;
  starred: boolean;
  analyzing: boolean;
  showAnalyze: boolean;
  originalUrl: string;
  onStar: () => void;
  onAnalyze: () => void;
}) {
  const pills = [
    hip.foaling_year ? String(hip.foaling_year) : "",
    displayFact(hip.color),
    sexLabel(hip.sex),
    displayFact(hip.consignor),
    coveringSire ? `Covering sire ${displayFact(coveringSire)}` : "",
    resultPhrase(hip.status, hip.price, hip.currency, hip.buyer),
  ].filter(Boolean);
  const facts = [
    { label: "Sire", value: textOf(hip.sire) },
    { label: "Dam", value: textOf(hip.dam) },
    { label: "Broodmare Sire", value: textOf(hip.damsire) },
    { label: "Consignor", value: displayFact(hip.consignor) },
  ];

  return (
    <section className="lc-hip-hero gx-glass" aria-label="Hip details">
      <div className="lc-hip-hero-top">
        <div className="lc-hip-hero-copy">
          <p className="lc-hip-badge">{hipBadge(hip)}</p>
          <h2 id="lc-hip-title">{horseName}</h2>
          <HorsePedigreeLine horse={hip} wrap />
          {pills.length ? (
            <ul className="lc-hip-pills">
              {pills.map((pill) => (
                <li key={pill}>{pill}</li>
              ))}
            </ul>
          ) : (
            <p className="lc-hip-hero-empty">Age and sex are not on file.</p>
          )}
        </div>
        <div className="lc-hip-hero-actions">
          {showAnalyze ? (
            <button type="button" className="lc-hip-analyze" onClick={onAnalyze} disabled={analyzing}>
              <StayblzAiIcon size={28} />
              {analyzing ? "Analyzing…" : "Analyze Hip with AI"}
            </button>
          ) : null}
          {analyzing ? <StayblzBriefLoader compact compactLabel="Reading the catalog page…" /> : null}
          <button type="button" className="lc-hip-star" aria-pressed={starred} onClick={onStar}>
            <span className="lc-hip-star-icon" aria-hidden="true">{starred ? "★" : "☆"}</span>
            {starred ? "Starred" : "Star"}
          </button>
          {originalUrl ? (
            <a className="lc-hip-pdf" href={originalUrl} target="_blank" rel="noopener noreferrer">
              Original PDF
            </a>
          ) : null}
        </div>
      </div>
      <dl className="lc-hip-pedigree">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value || "Not on file"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
