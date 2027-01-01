import { useState } from "react";
import { money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useStableBilling } from "./stableBillingApi";

const today = () => new Date().toISOString().slice(0, 10);
const yearAgo = () => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date.toISOString().slice(0, 10);
};

/** Horse and owner profit from sent invoices, plus tagged bank expenses when the barn has them. */
export default function HorsePnl() {
  const billing = useStableBilling();
  const [from, setFrom] = useState(yearAgo);
  const [to, setTo] = useState(today);
  const report = useLoad(() => billing.horsePnl(from, to), [billing, from, to]);
  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-pnl-h">
      <h2 id="sb-pnl-h">Horse and owner profit</h2>
      <p className="bl-muted">Income is billed work on sent invoices. Expenses are bank charges tagged to a horse, when the barn has linked a bank.</p>
      <label className="bl-field">
        From
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label className="bl-field">
        To
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      {report.error ? <p className="bl-error" role="alert">{report.error}</p> : null}
      {!report.data && !report.error ? <p className="bl-muted" role="status">Loading profit…</p> : null}
      {report.data ? (
        <>
          <p>Income {money(report.data.incomeCents)} · Expenses {money(report.data.expenseCents)} · Net {money(report.data.netCents)}</p>
          <h3>By horse</h3>
          {report.data.horses.length === 0 ? <p className="bl-muted">No billed horse work in this range.</p> : (
            <ul className="bl-list">
              {report.data.horses.map((row) => (
                <li key={row.id}>
                  <span className="bl-list-main"><strong>{row.name}</strong><small>Income {money(row.incomeCents)} · Expenses {money(row.expenseCents)}</small></span>
                  <span>{money(row.netCents)}</span>
                </li>
              ))}
            </ul>
          )}
          <h3>By owner</h3>
          {report.data.owners.length === 0 ? <p className="bl-muted">No billed owner work in this range.</p> : (
            <ul className="bl-list">
              {report.data.owners.map((row) => (
                <li key={row.id}>
                  <span className="bl-list-main"><strong>{row.name}</strong><small>Income {money(row.incomeCents)}</small></span>
                  <span>{money(row.netCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}
