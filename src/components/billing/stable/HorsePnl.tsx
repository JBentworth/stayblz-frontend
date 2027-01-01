import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useStableBilling } from "./stableBillingApi";

const today = () => new Date().toISOString().slice(0, 10);
const yearAgo = () => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date.toISOString().slice(0, 10);
};

const KIND = { billed: "Billed", purse: "Purse", expense: "Expense" } as const;

/** Horse and owner P&L from billed work, purse earnings, and pass-through costs. */
export default function HorsePnl() {
  const billing = useStableBilling();
  const { horseId = "", ownerId = "" } = useParams();
  const [from, setFrom] = useState(yearAgo);
  const [to, setTo] = useState(today);
  const report = useLoad(() => billing.horsePnl(from, to), [billing, from, to]);
  const horse = report.data?.horses.find((row) => row.id === horseId);
  const owner = report.data?.owners.find((row) => row.id === ownerId);
  const lines = (report.data?.lines ?? []).filter((line) => {
    if (horseId) return (line.horseId || "none") === horseId && !(line.kind === "purse" && line.ownerId);
    if (ownerId) return line.ownerId === ownerId;
    return true;
  });

  if (horseId || ownerId) {
    const title = horse?.name || owner?.name || (horseId === "none" ? "Barn-wide / not tied to a horse" : horseId ? "Horse" : "Owner");
    const shown = lines;
    return (
      <section className="bl-card gx-glass" aria-labelledby="sb-pnl-detail-h">
        <p><Link to="/workspace/billing/pnl">Horse profit</Link></p>
        <h2 id="sb-pnl-detail-h">{title}</h2>
        {owner ? (
          <p>Paid {money(owner.paidCents)} · Earned {money(owner.earnedCents)} · Paid for itself {money(owner.paidForItselfCents)}</p>
        ) : horse ? (
          <p>Billed {money(horse.billedCents)} · Purse {money(horse.purseCents)} · Expenses {money(horse.expenseCents)} · Net {money(horse.netCents)}</p>
        ) : null}
        {report.error ? <p className="bl-error" role="alert">{report.error}</p> : null}
        {!report.data && !report.error ? <p className="bl-muted" role="status">Loading lines…</p> : null}
        {report.data && shown.length === 0 ? <p className="bl-muted">No lines in this range.</p> : null}
        {shown.length ? (
          <ul className="bl-list">
            {shown.map((line, index) => (
              <li key={`${line.on}-${line.kind}-${index}`}>
                <span className="bl-list-main">
                  <strong>{line.description}</strong>
                  <small>{line.on} · {KIND[line.kind]} · {line.horseName}{line.ownerName ? ` · ${line.ownerName}` : ""}</small>
                </span>
                <span>{money(line.amountCents)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    );
  }

  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-pnl-h">
      <h2 id="sb-pnl-h">Horse and owner profit</h2>
      <p className="bl-muted">Billed work and purse earnings are income. Vet, farrier, shipping, entry, and jockey costs are expenses. An owner paid for itself when purse earnings cover what that owner was billed.</p>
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
          <p className="bl-muted">Billed {money(report.data.billedCents)} · Purse {money(report.data.purseCents)}</p>
          <h3>By horse</h3>
          {report.data.horses.length === 0 ? <p className="bl-muted">No horse profit in this range.</p> : (
            <ul className="bl-list">
              {report.data.horses.map((row) => (
                <li key={row.id}>
                  <span className="bl-list-main">
                    <Link to={`/workspace/billing/pnl/horses/${row.id}`}><strong>{row.name}</strong></Link>
                    <small>Billed {money(row.billedCents)} · Purse {money(row.purseCents)} · Expenses {money(row.expenseCents)}</small>
                  </span>
                  <span>{money(row.netCents)}</span>
                </li>
              ))}
            </ul>
          )}
          <h3>By owner</h3>
          {report.data.owners.length === 0 ? <p className="bl-muted">No owner profit in this range.</p> : (
            <ul className="bl-list">
              {report.data.owners.map((row) => (
                <li key={row.id}>
                  <span className="bl-list-main">
                    <Link to={`/workspace/billing/pnl/owners/${row.id}`}><strong>{row.name}</strong></Link>
                    <small>Paid {money(row.paidCents)} · Earned {money(row.earnedCents)} · Paid for itself {money(row.paidForItselfCents)}</small>
                  </span>
                  <span>{money(row.paidForItselfCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}
