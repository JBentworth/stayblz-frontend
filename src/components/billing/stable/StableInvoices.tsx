import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { dateText, invoiceStatusLabel, money, type Invoice } from "../billingApi";
import { useFeatures } from "../../../features/flags";
import { useStableBilling } from "./stableBillingApi";
import Collections from "./Collections";
import AiLaunch from "../../../ai/AiLaunch";
import QuickbooksImportLink from "./QuickbooksImportLink";

const FILTERS = [
  { id: "", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "open", label: "Due" },
  { id: "overdue", label: "Overdue" },
  { id: "paid", label: "Paid" },
  { id: "void", label: "Cancelled" },
];

export default function StableInvoices() {
  const billing = useStableBilling();
  const flags = useFeatures();
  const [filter, setFilter] = useState("");
  const [collections, setCollections] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);

  const load = useCallback(
    async (before?: string) => {
      const mine = ++generation.current;
      if (!before) {
        setInvoices(null);
        setError("");
        setMore(false);
        setNextBefore(null);
      } else setLoadingMore(true);
      try {
        const page = await billing.invoices(filter, "", before ?? "");
        if (mine !== generation.current) return;
        setInvoices((old) => (before ? [...(old ?? []), ...page.invoices] : page.invoices));
        const cursor = page.nextBefore ?? page.invoices[page.invoices.length - 1]?.createdAt ?? null;
        const hasMore = page.hasMore ?? page.invoices.length === 100;
        setMore(hasMore && !!cursor);
        setNextBefore(hasMore ? cursor : null);
        setError("");
      } catch (e) {
        if (mine === generation.current) setError(e instanceof Error ? e.message : "Invoices couldn't be loaded.");
      } finally {
        if (mine === generation.current) setLoadingMore(false);
      }
    },
    [billing, filter],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-inv-h">
      <div className="bl-card-head">
        <h2 id="sb-inv-h">Invoices</h2>
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("invoices")}>
            Export (CSV)
          </button>
          <AiLaunch tool="note-to-invoice" label="Draft from a note" prefill={{ source: "barn-office" }} />
          <Link className="btn btn-primary" to="/workspace/billing/invoices/new">
            New invoice
          </Link>
        </div>
      </div>
      <div className="bl-chips" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={!collections && filter === f.id} onClick={() => { setCollections(false); setFilter(f.id); }}>
            {f.label}
          </button>
        ))}
        {flags.aiCollections && (
          <button type="button" aria-pressed={collections} onClick={() => setCollections(true)}>
            Collections
          </button>
        )}
      </div>
      {collections && flags.aiCollections ? <Collections /> : null}
      {!collections && error && (
        <p className="bl-error" role="alert">
          {error}{" "}
          <button type="button" className="bl-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {!collections && !invoices && !error && <p className="bl-muted" role="status">Loading invoices…</p>}
      {!collections && invoices && invoices.length === 0 && (
        <div className="bl-empty">
          <strong>{filter ? "No invoices here" : "No invoices yet"}</strong>
          Make a <Link to="/workspace/billing/invoices/new">new invoice</Link>, or add charges first.
          {!filter ? (
            <div className="bl-actions">
              <QuickbooksImportLink />
            </div>
          ) : null}
        </div>
      )}
      {!collections && invoices && invoices.length > 0 && (
        <div className="bl-table-wrap bl-invoices-wrap">
          <table className="bl-table bl-invoices">
            <caption className="sr-only">Invoices</caption>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Client</th>
                <th scope="col">Due</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => {
                const s = invoiceStatusLabel(i);
                const due = i.status === "open" ? dateText(i.dueOn) : "";
                const balance = i.status === "open" ? money(i.due) : "";
                return (
                  <tr key={i.id} className={s.text === "Overdue" ? "is-flag" : undefined}>
                    <td>
                      <Link to={`/workspace/billing/invoices/${i.id}`}>{i.number ?? "Draft"}</Link>
                      <small>{dateText(i.issuedAt ?? i.createdAt)}</small>
                    </td>
                    <td data-label="Client">{i.billTo?.name}</td>
                    <td data-label="Due" className={due ? undefined : "is-empty"}>{due}</td>
                    <td className="num" data-label="Total">{money(i.total)}</td>
                    <td className={balance ? "num" : "num is-empty"} data-label="Balance">{balance}</td>
                    <td data-label="Status">
                      <span className={`bl-pill is-${s.tone}`}>{s.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!collections && more && (
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" disabled={loadingMore} onClick={() => void load(nextBefore ?? undefined)}>
            {loadingMore ? "Loading…" : "Show older invoices"}
          </button>
        </div>
      )}
    </section>
  );
}
