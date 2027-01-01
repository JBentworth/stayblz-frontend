import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useStableBilling, type HorseStatement as Statement } from "../components/billing/stable/stableBillingApi";
import { displayHorseName } from "../nominations/horseName";

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Per-horse owner statement with photo, receipts, races, and partner shares. */
export default function HorseStatement() {
  const { horseId = "" } = useParams();
  const billing = useStableBilling();
  const [horses, setHorses] = useState<{ id: string; name: string }[]>([]);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    billing.horses().then((data) => setHorses(data.horses.map((horse) => ({ id: horse.id, name: horse.name })))).catch(() => setHorses([]));
  }, [billing]);

  useEffect(() => {
    if (!horseId) return;
    billing.statement(horseId).then(setStatement).catch((caught) => setError(caught instanceof Error ? caught.message : "The statement couldn't load."));
  }, [billing, horseId]);

  if (!horseId) {
    return (
      <section className="bl-card gx-glass owner-statement">
        <h2>Owner statements</h2>
        {horses.length === 0 ? (
          <p className="bl-muted">
            No horses in this stable yet. <Link to="/inventory?new=1">Add a horse in Inventory</Link> to open a statement.
          </p>
        ) : (
          <ul className="bl-list">
            {horses.map((horse) => (
              <li key={horse.id}>
                <Link to={`/workspace/billing/statements/${horse.id}`}>{displayHorseName(horse.name)}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (error) return <p className="bl-error" role="alert">{error}</p>;
  if (!statement) return <p role="status">Loading statement…</p>;

  return (
    <article className="bl-card gx-glass owner-statement">
      <h2>{statement.horse.name}</h2>
      {statement.horse.photoUrl ? <img src={statement.horse.photoUrl} alt={`${statement.horse.name} photo`} width={160} height={120} /> : <p className="bl-muted">No photo on file.</p>}
      <h3>Partners</h3>
      <ul className="bl-list">
        {statement.partners.map((partner) => (
          <li key={partner.clientId}>{partner.name}: {partner.shareBps / 100}%</li>
        ))}
      </ul>
      <h3>Charges and receipts</h3>
      <ul className="bl-list">
        {statement.charges.map((charge) => (
          <li key={charge.id}>
            {charge.description}: {money(charge.amountCents)} · owner share {money(charge.ownerCents)}
            {charge.receiptName ? ` · receipt ${charge.receiptName}` : ""}
          </li>
        ))}
      </ul>
      <h3>Race entries</h3>
      <ul className="bl-list">{statement.entries.length ? statement.entries.map((entry) => <li key={`${entry.raceDate}-${entry.raceNumber}`}>{entry.raceDate} {entry.track}</li>) : <li>No entries on file.</li>}</ul>
      <h3>Results</h3>
      <ul className="bl-list">{statement.results.length ? statement.results.map((result) => <li key={`${result.raceDate}-${result.track}`}>{result.raceDate} {result.track} {result.finish}</li>) : <li>No results on file.</li>}</ul>
      <h3>Purse nets</h3>
      <ul className="bl-list">
        {statement.purses?.length
          ? statement.purses.map((row) => (
              <li key={row.id}>
                {row.raceDate} {row.track}: net {money(row.netCents)}
                {row.credited ? " · credited to the bill" : row.creditBill ? " · credit waiting" : ""}
              </li>
            ))
          : <li>No purse starts on file.</li>}
      </ul>
      <h3>Race recaps</h3>
      <ul className="bl-list">
        {statement.recaps?.length
          ? statement.recaps.map((row) => (
              <li key={row.id}>
                {row.raceDate} {row.track}: {row.finish}
                {row.notes ? ` · ${row.notes}` : ""}
                {row.photoName ? ` · photo ${row.photoName}` : ""}
                {row.billed ? " · start costs billed" : ""}
              </li>
            ))
          : <li>No race recaps on file.</li>}
      </ul>
    </article>
  );
}
