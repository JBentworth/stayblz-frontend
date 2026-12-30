import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { auctionApi } from "./api";
import { breedLabel, catalogBreed, historyForBreed, newestFirst, showDate, textOf } from "./format";
import { BreedBadge, ExampleNote, ResultBadge } from "./parts";
import type { SalesHistoryRow } from "./types";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { catalogBuiltPath } from "./CatalogEntry";
import "./auction.css";

/**
 * Auction history on a horse or stallion page. Hidden when there is nothing to show.
 * Sample rows, when the preview flag is on, are labeled and are not this horse's sales.
 * A row is shown only when its sale breed is this horse's breed.
 */
export default function AuctionHistory({ subject, id, breed }: { subject: "horse" | "stallion"; id: string; breed: string }) {
  const [state, setState] = useState<{ rows: SalesHistoryRow[]; example: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    auctionApi
      .history(subject, id, breed, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ rows: historyForBreed(newestFirst(result.rows), breed), example: result.example });
      })
      .catch((error) => {
        if (!controller.signal.aborted && (error as { name?: string }).name !== "AbortError") setState({ rows: [], example: false });
      });
    return () => controller.abort();
  }, [subject, id, breed]);

  if (!state || state.rows.length === 0) return null;

  return (
    <section className="auc-history gx-glass" aria-labelledby="auc-history-title">
      <div className="auc-card-head">
        <h2 id="auc-history-title">Auction history</h2>
        <p>Newest sale first. Each row opens the Stayblz catalog page for that hip.</p>
      </div>
      {state.example && (
        <ExampleNote>
          Example auction history. The sale service returned no records for this {subject}, so these sample rows show the section. They are not this {subject}'s sales.
        </ExampleNote>
      )}
      <div className="auc-table-wrap">
        <table className="auc-table">
          <caption className="auc-sr">Auction history, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Sale</th>
              <th scope="col">Breed</th>
              <th scope="col">Hip</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => (
              <HistoryRow key={row.id} row={row} subject={subject} horseId={id} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HistoryRow({ row, subject, horseId }: { row: SalesHistoryRow; subject: "horse" | "stallion"; horseId: string }) {
  const loc = useLocation();
  const catalogOn = catalogScreensOn(useFeatures());
  const sale = textOf(row.sale?.name) || "Sale";
  const house = textOf(row.sale?.house);
  const hip = textOf(row.hip) || "—";
  const breed = catalogBreed(row.sale?.breed);
  const when = showDate(row.sale_date) || (row.sale?.year ? String(row.sale.year) : "Date not recorded");
  const label = `${sale}${house ? `, ${house}` : ""}, hip ${hip}`;
  const inner = (
    <>
      <span className="auc-sale-name">{sale}</span>
      {house ? <small>{house}</small> : null}
    </>
  );
  return (
    <tr>
      <td>{when}</td>
      <td>
        {row.hip_id ? (
          <Link to={`/auction/hips/${encodeURIComponent(row.hip_id)}`}>{inner}</Link>
        ) : row.source_url ? (
          <a href={row.source_url} target="_blank" rel="noreferrer">{inner}</a>
        ) : (
          inner
        )}
      </td>
      <td>{breed ? <BreedBadge breed={breed} /> : breedLabel(null)}</td>
      <td>
        {catalogOn && row.catalog && row.horse_name ? <Link to={catalogBuiltPath({ name: row.horse_name, sire: row.sire || undefined, dam: row.dam || undefined, horseId: subject === "horse" ? horseId : undefined }, loc.pathname + loc.search)} aria-label={label}>Hip {hip}</Link> : row.hip_id ? <Link to={`/auction/hips/${encodeURIComponent(row.hip_id)}`} aria-label={label}>Hip {hip}</Link> : `Hip ${hip}`}
      </td>
      <td>
        <ResultBadge status={row.status} price={row.price} currency={row.currency} buyer={row.buyer} />
        {textOf(row.consignor) ? <small className="auc-consign">Consignor {textOf(row.consignor)}</small> : null}
      </td>
    </tr>
  );
}
