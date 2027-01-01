import { useState } from "react";
import { Link } from "react-router-dom";
import { dateText, money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useStableBilling, type AgingReportData } from "./stableBillingApi";

const BUCKETS = [
  { id: "current", label: "Current" },
  { id: "d1_30", label: "1–30" },
  { id: "d31_60", label: "31–60" },
  { id: "d61_90", label: "61–90" },
  { id: "d90", label: "90+" },
] as const;

function daysLabel(days: number) {
  if (days <= 0) return "Current";
  return days === 1 ? "1 day late" : `${days} days late`;
}

export default function AgingReport() {
  const billing = useStableBilling();
  const report = useLoad(() => billing.aging(), [billing]);
  const [openId, setOpenId] = useState("");
  const [excelError, setExcelError] = useState("");
  const data = report.data;

  if (report.error) {
    return (
      <section className="bl-card gx-glass" aria-labelledby="sb-aging-h">
        <h2 id="sb-aging-h">Aging</h2>
        <p className="bl-error" role="alert">{report.error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void report.reload()}>Try again</button>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="bl-card gx-glass" aria-labelledby="sb-aging-h">
        <h2 id="sb-aging-h">Aging</h2>
        <p className="bl-muted" role="status">Loading who still owes…</p>
      </section>
    );
  }

  return (
    <div className="ag-wrap">
      <section className="bl-card gx-glass" aria-labelledby="sb-aging-h">
        <div className="ag-head">
          <div>
            <h2 id="sb-aging-h">Who owes you</h2>
            <p className="bl-muted">As of {dateText(data.asOf)} · {data.clientCount} {data.clientCount === 1 ? "client" : "clients"} · {data.invoiceCount} open {data.invoiceCount === 1 ? "invoice" : "invoices"}</p>
          </div>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() =>
              void billing.exportXlsx("aging").then(() => setExcelError("")).catch((caught) => setExcelError(caught instanceof Error ? caught.message : "The Excel file couldn't be made."))
            }
          >
            Excel
          </button>
        </div>
        {excelError ? <p className="bl-error" role="alert">{excelError}</p> : null}
        <p className="ag-owed">{money(data.outstandingCents)}</p>
        <div className="ag-buckets" role="list" aria-label="Aging buckets">
          {BUCKETS.map((bucket) => (
            <div key={bucket.id} className={`ag-bucket${bucket.id === "d90" && data.buckets[bucket.id] > 0 ? " is-late" : ""}`} role="listitem">
              <span>{bucket.label}</span>
              <strong>{money(data.buckets[bucket.id])}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="bl-card gx-glass" aria-labelledby="sb-aging-clients">
        <h2 id="sb-aging-clients">Clients</h2>
        {data.clients.length === 0 ? (
          <p className="bl-muted">Nothing open. Every sent invoice is paid.</p>
        ) : (
          <ul className="ag-clients">
            {data.clients.map((client) => {
              const open = openId === client.clientId;
              return (
                <li key={client.clientId}>
                  <button
                    type="button"
                    className="ag-client"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? "" : client.clientId)}
                  >
                    <span className="ag-client-main">
                      <strong>{client.clientName}</strong>
                      <small>{daysLabel(client.oldestDays)} · {client.invoiceCount} {client.invoiceCount === 1 ? "invoice" : "invoices"}</small>
                    </span>
                    <span className="ag-client-amt">{money(client.outstandingCents)}</span>
                  </button>
                  {open ? <InvoiceDetail client={client} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function InvoiceDetail({ client }: { client: AgingReportData["clients"][number] }) {
  return (
    <ul className="ag-invoices">
      {client.invoices.map((invoice) => (
        <li key={invoice.id}>
          <Link to={`/workspace/billing/invoices/${invoice.id}`}>
            <strong>{invoice.number || "Invoice"}</strong>
            <small>{invoice.dueOn ? `Due ${dateText(invoice.dueOn)}` : "Due on receipt"} · {invoice.bucketLabel} · {daysLabel(invoice.daysOverdue)}</small>
          </Link>
          <span>{money(invoice.balanceCents)}</span>
        </li>
      ))}
    </ul>
  );
}
