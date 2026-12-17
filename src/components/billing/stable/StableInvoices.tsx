import { useState } from "react";
import { Link } from "react-router-dom";
import { useConfirm } from "../../ui/Confirm";
import { dateText, invoiceStatusLabel, money } from "../billingApi";
import { useLoad } from "../useLoad";
import ImportSheet from "./ImportSheet";
import { useStableBilling } from "./stableBillingApi";

const FILTERS = [
  { id: "", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "open", label: "Due" },
  { id: "overdue", label: "Overdue" },
  { id: "paid", label: "Paid" },
  { id: "void", label: "Cancelled" },
  { id: "imported", label: "Imported" },
];

export default function StableInvoices() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [filter, setFilter] = useState("");
  const [importing, setImporting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const source = filter === "imported" ? "imported" : "";
  const status = filter === "imported" ? "" : filter;
  const list = useLoad(() => billing.invoices(status, "", source).then((r) => r.invoices), [billing, status, source]);
  return (
    <section className="bl-card gx-glass bl-invoices" aria-labelledby="sb-inv-h">
      <div className="bl-card-head">
        <h2 id="sb-inv-h">Invoices</h2>
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" onClick={() => void billing.exportCsv("invoices")}>
            Export (CSV)
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setImporting(true)}>
            Import invoices
          </button>
          <Link className="btn btn-primary" to="/workspace/billing/invoices/new">
            New invoice
          </Link>
        </div>
      </div>
      <div className="bl-chips" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setPicked([]); }}>
            {f.label}
          </button>
        ))}
      </div>
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
      {picked.length > 0 && (
        <div className="bl-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              const ok = await confirm({ title: `Send ${picked.length} ${picked.length === 1 ? "invoice" : "invoices"}?`, message: "Each one gets a pay link, and a client who uses Stayblz is told. Autopay stays off.", confirmLabel: "Send" });
              if (!ok) return;
              try {
                const body = await billing.releaseImported({ ids: picked, mode: "send" });
                setNotice(`${body.updated} sent.`);
                setPicked([]);
                void list.reload();
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Those invoices couldn't be sent.");
              }
            }}
          >
            Send selected
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={async () => {
              const ok = await confirm({ title: `Turn reminders on for ${picked.length}?`, message: "A client with autopay can be charged on the due date. Others are only marked, and are not emailed.", confirmLabel: "Enable reminders" });
              if (!ok) return;
              try {
                const body = await billing.releaseImported({ ids: picked, mode: "reminders" });
                setNotice(`Reminders on for ${body.updated}.`);
                setPicked([]);
                void list.reload();
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Reminders couldn't be turned on.");
              }
            }}
          >
            Enable reminders
          </button>
        </div>
      )}
      {list.error && (
        <p className="bl-error" role="alert">
          {list.error}{" "}
          <button type="button" className="bl-link" onClick={() => void list.reload()}>
            Try again
          </button>
        </p>
      )}
      {!list.data ? (
        !list.error && <p className="bl-muted" role="status">Loading invoices…</p>
      ) : list.data.length === 0 ? (
        <div className="bl-empty">
          <strong>{filter === "imported" ? "No imported invoices" : filter ? "No invoices in this view" : "No invoices yet"}</strong>
          {filter === "imported" ? "Import a file from another system, and the bills stay here until you send them." : <>Add charges and use <Link to="/workspace/billing/charges">Bill owners</Link>, or make a <Link to="/workspace/billing/invoices/new">new invoice</Link>.</>}
        </div>
      ) : (
        <div className="bl-table-wrap">
          <table className="bl-table">
            <caption className="sr-only">Invoices</caption>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Client</th>
                <th scope="col">Due</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Select</span></th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((i) => {
                const s = invoiceStatusLabel(i);
                return (
                  <tr key={i.id} className={s.text === "Overdue" ? "is-flag" : undefined}>
                    <td>
                      <Link to={`/workspace/billing/invoices/${i.id}`}>{i.number ?? "Draft"}</Link>
                      <small>{dateText(i.issuedAt ?? i.createdAt)}</small>
                    </td>
                    <td>{i.billTo?.name}</td>
                    <td>{i.status === "open" ? dateText(i.dueOn) : ""}</td>
                    <td className="num">{money(i.total)}</td>
                    <td className="num">{i.status === "open" ? money(i.due) : ""}</td>
                    <td>
                      <span className={`bl-pill is-${s.tone}`}>{s.text}</span>
                      {i.source === "imported" && <small>{i.externalNumber && i.externalNumber !== i.number ? `Original ${i.externalNumber}` : "Imported"}</small>}
                    </td>
                    <td>
                      {i.source === "imported" && i.status === "open" ? (
                        <button
                          type="button"
                          className="btn btn-quiet"
                          aria-pressed={picked.includes(i.id)}
                          onClick={() => setPicked((current) => current.includes(i.id) ? current.filter((id) => id !== i.id) : [...current, i.id])}
                        >
                          {picked.includes(i.id) ? "Selected" : "Select"}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {importing && (
        <ImportSheet
          kind="invoices"
          onClose={() => setImporting(false)}
          onImported={() => void list.reload()}
          preview={async (rows, createClients) => {
            const body = await billing.importInvoices({ rows, createClients });
            return {
              counts: body.counts,
              outstandingCents: body.totals.outstandingCents,
              lines: body.invoices.map((row) => ({
                key: row.key,
                title: row.invoice?.externalNumber || row.externalNumber || "Invoice",
                detail: [row.invoice?.clientName, row.invoice ? money(row.invoice.balanceCents) + " due" : "", row.invoice?.newClient ? "New client" : ""].filter(Boolean).join(" · "),
                status: row.status,
                reason: row.reason,
              })),
            };
          }}
          commit={async (rows, createClients) => {
            const body = await billing.importInvoices({ rows, createClients, commit: true });
            return body.result ?? { added: 0, skipped: 0, failed: 0 };
          }}
        />
      )}
    </section>
  );
}
