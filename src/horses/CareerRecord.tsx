import { useState } from "react";
import { Link } from "react-router-dom";
import { StayblzLoading } from "../components/StartupLoader";
import {
  formatCount,
  formatEarnings,
  formatRecord,
  formatStakesCount,
  sourceChipLabel,
  yearsRacedLabel,
  type CareerView,
} from "./careerSummary";
import "./career-record.css";

function SourceChip({ view }: { view: CareerView }) {
  const [open, setOpen] = useState(false);
  const label = sourceChipLabel(view.source);
  if (!label) return null;
  const cites = view.citations;
  if (view.source === "public_web" || view.source === "licensed") {
    return (
      <span className="hc-cites">
        <button type="button" className="hc-chip hc-chip-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {label}
        </button>
        {open && (
          <span className="hc-cite-pop" role="dialog" aria-label="Public sources">
            {cites.length ? (
              cites.map((cite) => (
                <a key={cite.url} href={cite.url} target="_blank" rel="noreferrer">
                  {cite.title}
                </a>
              ))
            ) : (
              <span className="hc-note">Citation links were not included with this record.</span>
            )}
          </span>
        )}
      </span>
    );
  }
  return <span className="hc-chip">{label}</span>;
}

export function CareerRecordCard({
  view,
  horseId,
  mine,
  onRetry,
}: {
  view: CareerView;
  horseId: string;
  mine: boolean;
  onRetry: () => void;
}) {
  const years = yearsRacedLabel(view.firstYear, view.lastYear);
  const peak =
    view.figures.peakFigure == null
      ? "—"
      : `${view.figures.peakFigure}${view.figures.peakFigureLabel ? ` ${view.figures.peakFigureLabel}` : ""}`;

  return (
    <section className="hc-career gx-glass" aria-labelledby="hc-career-title">
      <div className="hc-career-head">
        <div>
          <p className="hc-kicker">Career record</p>
          <h2 id="hc-career-title">Career record</h2>
          {years ? <p className="hc-sub">Raced {years}</p> : null}
        </div>
        <div className="hc-badges">
          {view.stakesWinner ? <span className="hc-badge is-stakes">Stakes winner</span> : view.stakesPlaced ? <span className="hc-badge is-stakes">Stakes placed</span> : null}
          <SourceChip view={view} />
        </div>
      </div>

      {view.kind === "pending" ? <StayblzLoading label="Looking up race record…" /> : null}

      {view.kind === "not_found" ? (
        <div className="hc-empty" role="status">
          <p>Race record not found</p>
          <div className="hc-actions">
            {mine ? (
              <Link className="cm-btn cm-btn-primary" to={`/account/horses?edit=${horseId}&tab=records`}>
                Add race record
              </Link>
            ) : null}
            <a className="cm-btn" href="#sale-catalog">
              Find catalog page
            </a>
            <button type="button" className="cm-btn" onClick={onRetry}>
              Try again
            </button>
          </div>
        </div>
      ) : null}

      {view.kind === "error" ? (
        <div className="hc-empty" role="alert">
          <p>{view.statusReason || "The race record could not be loaded."}</p>
          <div className="hc-actions">
            <button type="button" className="cm-btn cm-btn-primary" onClick={onRetry}>
              Try again
            </button>
          </div>
        </div>
      ) : null}

      {view.kind === "unknown" ? (
        <p className="hc-note" role="status">
          Not loaded yet
        </p>
      ) : null}

      {view.kind === "unraced" ? <p className="hc-note">Unraced</p> : null}

      {view.kind === "found" || view.kind === "partial" || view.kind === "unraced" ? (
        <dl className="hc-stats">
          <div>
            <dt>Starts</dt>
            <dd>{view.kind === "unraced" ? "Unraced" : formatCount(view.figures.starts)}</dd>
          </div>
          <div>
            <dt>W-2nd-3rd</dt>
            <dd>{formatRecord(view.figures.wins, view.figures.seconds, view.figures.thirds)}</dd>
          </div>
          <div>
            <dt>Earnings</dt>
            <dd>{formatEarnings(view.figures.earningsCents)}</dd>
          </div>
          <div className="is-wide">
            <dt>Peak figure</dt>
            <dd>{peak}</dd>
          </div>
        </dl>
      ) : null}

      {view.kind === "partial" && view.statusReason ? <p className="hc-note">{view.statusReason}</p> : null}
    </section>
  );
}

export function CareerByYear({ view }: { view: CareerView }) {
  if (!view.seasons.length) return null;
  const seasonTotals = view.seasons.reduce(
    (sum, row) => ({
      starts: (sum.starts ?? 0) + (row.starts ?? 0),
      wins: (sum.wins ?? 0) + (row.wins ?? 0),
      seconds: (sum.seconds ?? 0) + (row.seconds ?? 0),
      thirds: (sum.thirds ?? 0) + (row.thirds ?? 0),
      stakesWins: (sum.stakesWins ?? 0) + (row.stakesWins ?? 0),
      stakesSeconds: (sum.stakesSeconds ?? 0) + (row.stakesSeconds ?? 0),
      stakesThirds: (sum.stakesThirds ?? 0) + (row.stakesThirds ?? 0),
      earningsCents: (sum.earningsCents ?? 0) + (row.earningsCents ?? 0),
    }),
    {
      starts: 0,
      wins: 0,
      seconds: 0,
      thirds: 0,
      stakesWins: 0,
      stakesSeconds: 0,
      stakesThirds: 0,
      earningsCents: 0,
    },
  );
  const totals = {
    starts: view.figures.starts ?? seasonTotals.starts,
    wins: view.figures.wins ?? seasonTotals.wins,
    seconds: view.figures.seconds ?? seasonTotals.seconds,
    thirds: view.figures.thirds ?? seasonTotals.thirds,
    stakesWins: seasonTotals.stakesWins,
    stakesSeconds: seasonTotals.stakesSeconds,
    stakesThirds: seasonTotals.stakesThirds,
    earningsCents: view.figures.earningsCents ?? seasonTotals.earningsCents,
  };

  return (
    <section className="hc-block cm-card gx-glass" aria-labelledby="hc-seasons-title">
      <div className="hc-block-head">
        <h2 id="hc-seasons-title">Career by year</h2>
      </div>
      <div className="hc-table-wrap">
        <table className="hc-table">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Age</th>
              <th scope="col">Starts</th>
              <th scope="col">1st</th>
              <th scope="col">2nd</th>
              <th scope="col">3rd</th>
              <th scope="col">Earnings</th>
              <th scope="col">Peak</th>
            </tr>
          </thead>
          <tbody>
            {view.seasons.map((row, index) => (
              <tr key={`${row.year ?? "y"}-${index}`}>
                <th scope="row">{row.year ?? "—"}</th>
                <td>{formatCount(row.age)}</td>
                <td>{formatCount(row.starts)}</td>
                <td>{formatStakesCount(row.wins, row.stakesWins)}</td>
                <td>{formatStakesCount(row.seconds, row.stakesSeconds)}</td>
                <td>{formatStakesCount(row.thirds, row.stakesThirds)}</td>
                <td>{formatEarnings(row.earningsCents)}</td>
                <td>{formatCount(row.peakFigure)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Career</th>
              <td>—</td>
              <td>{formatCount(totals.starts)}</td>
              <td>{formatStakesCount(totals.wins, totals.stakesWins)}</td>
              <td>{formatStakesCount(totals.seconds, totals.stakesSeconds)}</td>
              <td>{formatStakesCount(totals.thirds, totals.stakesThirds)}</td>
              <td>{formatEarnings(totals.earningsCents)}</td>
              <td>{formatCount(view.figures.peakFigure)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="hc-season-stack">
        {view.seasons.map((row, index) => (
          <div className="hc-season-row" key={`stack-${row.year ?? index}`}>
            <strong>
              {row.year ?? "Year not listed"}
              {row.age != null ? ` · age ${row.age}` : ""}
            </strong>
            <span>
              {formatCount(row.starts)} starts · {formatStakesCount(row.wins, row.stakesWins)}-
              {formatStakesCount(row.seconds, row.stakesSeconds)}-{formatStakesCount(row.thirds, row.stakesThirds)}
            </span>
            <span>
              {formatEarnings(row.earningsCents)}
              {row.peakFigure != null ? ` · peak ${row.peakFigure}` : ""}
            </span>
          </div>
        ))}
        <div className="hc-season-row">
          <strong>Career total</strong>
          <span>
            {formatCount(totals.starts)} starts · {formatStakesCount(totals.wins, totals.stakesWins)}-
            {formatStakesCount(totals.seconds, totals.stakesSeconds)}-{formatStakesCount(totals.thirds, totals.stakesThirds)}
          </span>
          <span>{formatEarnings(totals.earningsCents)}</span>
        </div>
      </div>
    </section>
  );
}

export function StakesAndHighlights({ view }: { view: CareerView }) {
  if (!view.stakes.length && !view.highlights.length) return null;
  return (
    <section className="hc-block cm-card gx-glass" aria-labelledby="hc-stakes-title">
      {view.stakes.length ? (
        <>
          <div className="hc-block-head">
            <h2 id="hc-stakes-title">Stakes results</h2>
          </div>
          <ul className="hc-list">
            {view.stakes.map((row, index) => (
              <li key={`${row.race}-${index}`}>
                <strong>
                  {row.race}
                  {row.grade ? ` (${row.grade})` : ""}
                </strong>
                <p className="hc-note">
                  {[row.track, row.date, row.finish != null ? `Finished ${row.finish}` : ""].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {view.highlights.length ? (
        <>
          <div className="hc-block-head">
            <h2>Highlights</h2>
          </div>
          <ul className="hc-highlights">
            {view.highlights.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export function SalesHistory({ view }: { view: CareerView }) {
  if (!view.sales.length) return null;
  return (
    <section className="hc-block cm-card gx-glass" aria-labelledby="hc-sales-title">
      <div className="hc-block-head">
        <h2 id="hc-sales-title">Sales history</h2>
      </div>
      <ul className="hc-list">
        {view.sales.map((row, index) => {
          const body = (
            <>
              <strong>
                {row.sale}
                {row.year ? ` · ${row.year}` : ""}
                {row.hip ? ` · Hip ${row.hip}` : ""}
              </strong>
              <p className="hc-note">
                {[formatEarnings(row.priceCents), row.consignor ? `Consignor ${row.consignor}` : "", row.buyer ? `Buyer ${row.buyer}` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </>
          );
          return (
            <li className="hc-sale" key={`${row.sale}-${row.hip}-${index}`}>
              {row.url ? (
                <a href={row.url} target="_blank" rel="noreferrer">
                  {body}
                </a>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CatalogViewCard({ view }: { view: CareerView }) {
  if (!view.catalog) return null;
  const bits = [
    view.catalog.sale,
    view.catalog.hip ? `Hip ${view.catalog.hip}` : "",
    view.catalog.book ? `Book ${view.catalog.book}` : "",
    view.catalog.session ? `Session ${view.catalog.session}` : "",
  ].filter(Boolean);
  return (
    <section className="hc-catalog-card cm-card gx-glass" id="sale-catalog" aria-labelledby="hc-catalog-title">
      <p className="hc-kicker">Sale catalog</p>
      <h2 id="hc-catalog-title">View catalog page</h2>
      {bits.length ? <p className="hc-sub">{bits.join(" · ")}</p> : null}
      {view.catalog.url ? (
        <a className="cm-btn cm-btn-primary" href={view.catalog.url} target="_blank" rel="noreferrer">
          View catalog page
        </a>
      ) : (
        <p className="hc-note">The catalog page link is not on file yet.</p>
      )}
    </section>
  );
}
