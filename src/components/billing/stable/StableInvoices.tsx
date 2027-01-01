import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { dateText, invoiceStatusLabel, money, type Invoice } from "../billingApi";
import { useFeatures } from "../../../features/flags";
import { useStableBilling } from "./stableBillingApi";
import Collections from "./Collections";
import AiLaunch from "../../../ai/AiLaunch";
import QuickbooksImportLink from "./QuickbooksImportLink";
import {
  INVOICE_FILTERS,
  INVOICE_SORTS,
  duplicateDraftIds,
  emptyInvoiceCopy,
  invoiceTitle,
  matchesInvoiceSearch,
  parseInvoiceFilter,
  parseInvoiceSort,
  sortInvoices,
  type InvoiceFilterId,
  type InvoiceSortId,
} from "./invoiceList";

/** The invoice list omits line items. Duplicate checks need those lines, so drafts load them without changing the invoice. */
async function fillDraftLines(rows: Invoice[], loadInvoice: (id: string) => Promise<Invoice>) {
  const missing = rows.filter((row) => row.status === "draft" && !row.lines?.length);
  if (!missing.length) return rows;
  const loaded = await Promise.all(
    missing.map(async (row) => {
      try {
        const detail = await loadInvoice(row.id);
        return detail?.lines?.length
          ? {
              ...row,
              lines: detail.lines,
              periodStart: detail.periodStart ?? row.periodStart,
              periodEnd: detail.periodEnd ?? row.periodEnd,
              issuedAt: detail.issuedAt ?? row.issuedAt,
              number: detail.number ?? row.number,
            }
          : row;
      } catch {
        return row;
      }
    }),
  );
  const byId = new Map(loaded.map((row) => [row.id, row]));
  return rows.map((row) => byId.get(row.id) ?? row);
}

export default function StableInvoices() {
  const billing = useStableBilling();
  const flags = useFeatures();
  const [params, setParams] = useSearchParams();
  const collections = flags.aiCollections && params.get("collections") === "1";
  const filter = parseInvoiceFilter(params.get("status"));
  const query = params.get("q") ?? "";
  const sort = parseInvoiceSort(params.get("sort"), filter);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<InvoiceFilterId | "all", number>>>({});
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);

  const setListParams = (next: { status?: InvoiceFilterId; q?: string; sort?: InvoiceSortId; collections?: boolean }) => {
    const copy = new URLSearchParams(params);
    const status = next.status ?? filter;
    const q = next.q ?? query;
    const nextSort = next.sort ?? sort;
    const showCollections = next.collections ?? collections;
    if (status) copy.set("status", status);
    else copy.delete("status");
    if (q.trim()) copy.set("q", q);
    else copy.delete("q");
    if (nextSort && nextSort !== parseInvoiceSort(null, status)) copy.set("sort", nextSort);
    else copy.delete("sort");
    if (showCollections) copy.set("collections", "1");
    else copy.delete("collections");
    setParams(copy, { replace: true });
  };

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
        const withLines = await fillDraftLines(page.invoices, async (id) => (await billing.invoice(id)).invoice);
        if (mine !== generation.current) return;
        setInvoices((old) => (before ? [...(old ?? []), ...withLines] : withLines));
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

  useEffect(() => {
    let gone = false;
    Promise.all([
      billing.overview().then((body) => body.invoices),
      billing.invoices().then((page) => page),
      billing.invoices("paid").then((page) => page),
      billing.invoices("void").then((page) => page),
    ])
      .then(([summary, all, paid, cancelled]) => {
        if (gone) return;
        setCounts({
          "": all.hasMore ? all.invoices.length : all.invoices.length,
          draft: summary?.drafts ?? all.invoices.filter((row) => row.status === "draft").length,
          open: summary?.open ?? all.invoices.filter((row) => row.status === "open").length,
          overdue: summary?.overdue ?? 0,
          paid: paid.hasMore ? paid.invoices.length : paid.invoices.length,
          void: cancelled.hasMore ? cancelled.invoices.length : cancelled.invoices.length,
        });
      })
      .catch(() => {
        if (!gone) setCounts({});
      });
    return () => {
      gone = true;
    };
  }, [billing]);

  const visible = useMemo(() => {
    const rows = (invoices ?? []).filter((row) => matchesInvoiceSearch(row, query));
    return sortInvoices(rows, sort);
  }, [invoices, query, sort]);
  const duplicates = useMemo(() => duplicateDraftIds(invoices ?? []), [invoices]);
  const empty = emptyInvoiceCopy(filter, query);

  return (
    <section className="bl-card gx-glass" aria-labelledby="sb-inv-h">
      <div className="bl-inv-tools">
        <label className="bl-field">
          <span className="sr-only">Search invoices</span>
          <input
            type="search"
            value={query}
            placeholder="Search client or invoice number"
            onChange={(event) => setListParams({ q: event.target.value })}
          />
        </label>
        <label className="bl-field">
          <span className="sr-only">Sort invoices</span>
          <select value={sort} onChange={(event) => setListParams({ sort: event.target.value as InvoiceSortId })}>
            {INVOICE_SORTS.map((choice) => (
              <option key={choice.id} value={choice.id}>{choice.label}</option>
            ))}
          </select>
        </label>
        <Link className="btn btn-primary" to="/workspace/billing/invoices/new">
          New invoice
        </Link>
      </div>
      <div className="bl-chips" role="group" aria-label="Show">
        {INVOICE_FILTERS.map((f) => {
          const count = counts[f.id];
          return (
            <button
              key={f.id || "all"}
              type="button"
              aria-pressed={!collections && filter === f.id}
              onClick={() => setListParams({ status: f.id, collections: false })}
            >
              {f.label}{typeof count === "number" ? ` (${count})` : ""}
            </button>
          );
        })}
        {flags.aiCollections && (
          <button type="button" aria-pressed={collections} onClick={() => setListParams({ collections: true })}>
            Collections
          </button>
        )}
      </div>
      <h2 id="sb-inv-h" className="sr-only">Invoices</h2>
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
      {!collections && invoices && visible.length === 0 && (
        <div className="bl-empty">
          <strong>{empty.title}</strong>
          {empty.detail}{" "}
          {!filter && !query.trim() ? (
            <Link className="btn btn-primary" to="/workspace/billing/invoices/new">New invoice</Link>
          ) : (
            <button type="button" className="bl-link" onClick={() => setListParams({ status: "", q: "", collections: false })}>
              Show all invoices
            </button>
          )}
          {!filter && !query.trim() ? (
            <div className="bl-actions">
              <QuickbooksImportLink />
            </div>
          ) : null}
        </div>
      )}
      {!collections && visible.length > 0 && (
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
              {visible.map((i) => {
                const s = invoiceStatusLabel(i);
                const duplicate = duplicates.has(i.id);
                const due = i.status === "open" ? dateText(i.dueOn) : i.status === "draft" ? "Not sent" : "";
                const balance = i.status === "open" ? money(i.due) : i.status === "draft" ? money(i.total) : "";
                return (
                  <tr key={i.id} className={s.text === "Overdue" ? "is-flag" : duplicate ? "is-dup" : undefined}>
                    <td data-label="Invoice">
                      <Link to={`/workspace/billing/invoices/${i.id}`}>{invoiceTitle(i)}</Link>
                      <small>
                        {i.status === "draft" ? "Not sent · " : ""}
                        {dateText(i.issuedAt ?? i.createdAt)}
                      </small>
                      {duplicate ? <small className="bl-dup">Looks like a duplicate draft</small> : null}
                    </td>
                    <td data-label="Client">{i.billTo?.name || "Client"}</td>
                    <td data-label="Due" className={due ? undefined : "is-empty"}>{due}</td>
                    <td className="num" data-label="Total">{money(i.total)}</td>
                    <td className={balance ? "num" : "num is-empty"} data-label="Balance">{balance}</td>
                    <td data-label="Status">
                      <span className={`bl-pill is-${s.tone}`}>{i.status === "draft" ? "Not sent" : s.text}</span>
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
      {!collections && query.trim() && more ? (
        <p className="bl-muted">Search looks through invoices loaded so far. Show older invoices to search more.</p>
      ) : null}
      <div className="bl-actions">
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("invoices")}>
          Export (CSV)
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => void billing.exportXlsx("invoices")}>
          Excel
        </button>
        <AiLaunch tool="note-to-invoice" label="Draft from a note" prefill={{ source: "barn-office" }} />
      </div>
      {flags.barnAssistant ? (
        <div className="anna-help">
          <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
            Ask Anna
          </button>
        </div>
      ) : null}
    </section>
  );
}
